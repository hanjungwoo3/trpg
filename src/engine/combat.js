import { rollCheck } from '../rules/check.js'
import { clash, clashOdds, flipCoins, powerOf } from '../rules/clash.js'
import { rollDie } from '../rules/dice.js'
import { SKILLS, agilityBonus, clampSanity, damageDie, followUps, headsChance, levelPower } from '../rules/skills.js'
import { addLog, checkHint, healActions, hurt, logCheck, playerCheck, takePenalty, useItem } from './state.js'

/** 턴의 결과에 따른 정신력 변화. 합에서 이긴 쪽은 오르고 진 쪽은 내려간다. */
const SANITY = { win: 10, lose: -12, potion: 15, failedFlee: -5 }

export const describeSkill = ({ base, coin, coins, fear }) =>
  `${coins}연타 · 기본 ${base} · 코인 +${coin}${fear ? ` · 정신력 -${fear}` : ''}`

export function startCombat(state, enemy, rng) {
  state.combat = { ...enemy, maxHp: enemy.hp, sanity: 0, next: 0 }
  pickNext(state.combat, rng)
  addLog(state, 'system', `전투 시작: ${enemy.name} (체력 ${enemy.hp})`)
}

/** 적이 다음에 쓸 스킬. 플레이어가 보고 고를 수 있게 미리 정해 둔다. */
function pickNext(enemy, rng) {
  if (enemy.skills.length > 1) enemy.next = Math.floor(rng() * enemy.skills.length)
}

const enemySide = enemy => ({ ...enemy.skills[enemy.next], chance: headsChance(enemy.sanity) })

function playerSide(state, skill, penalty) {
  return { ...skill, base: skill.base + levelPower(state.level), chance: headsChance(state.sanity, agilityBonus(state.character.stats.agility, penalty)) }
}

export function combatActions(scenario, state, flee) {
  const enemy = enemySide(state.combat)
  const skills = Object.entries(SKILLS).filter(([, skill]) => state.level >= skill.level).map(([id, skill]) => {
    const side = playerSide(state, skill, state.curse?.penalty)
    const rest = state.cooldowns[id] ?? 0
    const odds = Math.round(clashOdds(side, enemy) * 100)
    return {
      id: `skill:${id}`,
      label: `${skill.name} [${describeSkill(side)}] ${rest ? `${rest}턴 뒤 사용` : `합 승률 ${odds}%`}`,
      odds,
      disabled: rest > 0,
    }
  })
  const actions = [...skills, ...healActions(scenario, state)]
  if (flee) actions.push({ id: 'flee', label: `도망친다${checkHint('agility', flee.dc)}` })
  return actions
}

/** 전투 한 턴. 이기면 'won', 도망치면 'fled', 계속되거나 쓰러졌으면 null. */
export function combatTurn(scenario, state, actionId, fleeDc, rng) {
  const { character, combat: enemy } = state
  const equipped = bonus => character.items.reduce((sum, id) => sum + (scenario.items[id][bonus] ?? 0), 0)
  for (const id of Object.keys(state.cooldowns)) if (--state.cooldowns[id] <= 0) delete state.cooldowns[id]

  if (actionId === 'flee') {
    const check = playerCheck(state, '도주', penalty => rollCheck(character.stats.agility - penalty, fleeDc, rng))
    if (check.success) return 'fled'
    changeSanity(state, SANITY.failedFlee)
    enemyStrike(state, enemySide(enemy).coins, equipped('armor'), rng)
  } else if (actionId.startsWith('use:')) {
    useItem(scenario, state, actionId, rng)
    changeSanity(state, SANITY.potion)
    enemyStrike(state, enemySide(enemy).coins, equipped('armor'), rng)
  } else {
    const id = actionId.slice('skill:'.length)
    if (SKILLS[id].cooldown) state.cooldowns[id] = SKILLS[id].cooldown
    const me = playerSide(state, SKILLS[id], takePenalty(state))
    const { won, left } = fight(state, me, rng)
    if (won) playerStrike(state, me, left, equipped('weapon'), rng)
    else enemyStrike(state, left, equipped('armor'), rng)
    changeSanity(state, won ? SANITY.win : SANITY.lose)
    enemy.sanity = clampSanity(enemy.sanity + (won ? SANITY.lose : SANITY.win))
  }
  if (enemy.hp === 0) return 'won'
  pickNext(enemy, rng)
  return null
}

function changeSanity(state, amount) {
  const before = state.sanity
  state.sanity = clampSanity(before + amount)
  const change = state.sanity - before
  if (change) addLog(state, 'system', `정신력 ${change > 0 ? '+' : ''}${change} (${state.sanity})`)
}

/** 합을 겨룬다. 졌을 때 운명점이 있으면 1점을 써서 코인 1개로 한 번만 더 버틴다. */
function fight(state, me, rng) {
  const foe = enemySide(state.combat)
  let result = clash(me, foe, rng)
  logClash(state, me, foe, result)
  if (!result.won && state.fatePoints) {
    state.fatePoints--
    addLog(state, 'system', `운명점을 써서 깨진 코인 하나를 되살린다 (남은 운명점 ${state.fatePoints})`)
    foe.coins = result.left
    result = clash({ ...me, coins: 1 }, foe, rng)
    logClash(state, me, foe, result)
  }
  return result
}

const faces = flips => flips.map(heads => (heads ? '●' : '○')).join('')

function logClash(state, me, foe, { won, rounds }) {
  const lines = rounds.map(({ player, enemy, powers, loser }) => {
    const verdict = loser === 'enemy' ? '적 코인 파괴' : loser === 'player' ? '내 코인 파괴' : '무승부'
    return `${faces(player)} ${powers[0]} : ${powers[1]} ${faces(enemy)} → ${verdict}`
  })
  addLog(state, 'roll', [`합: ${me.name} 대 ${foe.name} → ${won ? '승리' : '패배'}`, ...lines].join('\n'), {
    kind: 'clash', stage: true, success: won, names: [me.name, foe.name], bases: [me.base, foe.base], coins: [me.coin, foe.coin], rounds,
  })
}

/**
 * 남은 코인 수만큼 연달아 때리고 피해의 합을 돌려준다.
 * 한 번의 피해 = 기본값을 원래 코인 수로 나눈 값 + 앞면이면 코인값 + 피해 주사위 + 보너스 (최소 1)
 */
function strike(state, skill, coins, { die, bonus, mine }, rng) {
  const share = Math.ceil(skill.base / skill.coins)
  const hits = flipCoins(coins, skill.chance, rng).map(heads => ({ heads, damage: share + (heads ? skill.coin : 0) + bonus }))
  for (const hit of hits) hit.damage = Math.max(1, hit.damage + (die ? rollDie(die, rng) : 0))
  const damage = hits.reduce((sum, hit) => sum + hit.damage, 0)
  const each = [die && `d${die}`, bonus > 0 && `무기 ${bonus}`, bonus < 0 && `방어 ${bonus}`].filter(Boolean)
  addLog(state, 'roll', `${skill.name} ${coins}연타: ${hits.map(hit => faces([hit.heads]) + hit.damage).join(' ')} → 피해 ${damage}${each.length ? ` (한 번마다 ${each.join(', ')})` : ''}`,
    { kind: 'strike', stage: true, success: mine, name: skill.name, hits, damage })
  return damage
}

function wound(state, damage) {
  const { combat: enemy } = state
  enemy.hp = Math.max(0, enemy.hp - damage)
  addLog(state, 'system', `${enemy.name}에게 피해 ${damage} (${enemy.hp}/${enemy.maxHp})`)
}

function playerStrike(state, me, coins, weapon, rng) {
  const { character: { stats }, combat: enemy } = state
  const die = damageDie(stats.might)
  wound(state, strike(state, me, coins, { die, bonus: weapon, mine: true }, rng))
  for (let i = 0; i < followUps(stats.wits) && enemy.hp > 0; i++) {
    const check = rollCheck(stats.agility, enemy.defense, rng)
    logCheck(state, '추가 공격', check, true)
    if (check.success) wound(state, rollDie(die, rng) + weapon)
  }
}

function enemyStrike(state, coins, armor, rng) {
  const foe = enemySide(state.combat)
  hurt(state, strike(state, foe, coins, { bonus: -armor, mine: false }, rng))
  if (foe.fear) changeSanity(state, -foe.fear)
}
