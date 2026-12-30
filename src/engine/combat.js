import { josa } from '../josa.js'
import { rollCheck } from '../rules/check.js'
import { clash, clashOdds, flipCoins, powerOf } from '../rules/clash.js'
import { ALLIES } from '../rules/allies.js'
import { describeAttack, matchup, scaled } from '../rules/elements.js'
import { SLOTS, blockRate } from '../rules/gear.js'
import { rollDie } from '../rules/dice.js'
import { JOBS } from '../rules/jobs.js'
import { GRUDGE, RACES } from '../rules/races.js'
import { SKILLS, clampSanity, damageDie, followUps, headsChance, levelPower, masteryOf, practice } from '../rules/skills.js'
import { allyTurn, healAlly, hurtAlly, isAllyUp, petTurn } from './ally.js'
import { hitParts, wornGear } from './gear.js'
import { fulfill, moveHint, rollStat } from './moves.js'
import { addLog, changeSanity, checkHint, headsBonus, heal, healActions, hurt, logCheck, perkPower as power, playerCheck, removeItem, statOf, takePenalty, useItem } from './state.js'

/** 턴의 결과에 따른 정신력 변화. 합에서 이긴 쪽은 오르고 진 쪽은 내려간다. */
const SANITY = { win: 10, lose: -12, potion: 15, failedFlee: -5 }

const percent = ratio => `${Math.round(ratio * 100)}%`

export const describeSkill = ({ attack, base, coin, coins, fear, poison, drain, guard, mend, calm, terrify, cost, aim, area }) => [
  attack && describeAttack(attack), `${coins}연타`, `기본 ${base}`, `코인 +${coin}`,
  area && '광역', aim && !area && `노림: ${aim.map(part => SLOTS[part]).join('·')}`,
  fear && `정신력 -${fear}`,
  poison && `독 ${poison}`,
  drain && `흡혈 ${percent(drain)}`,
  guard && `져도 피해 -${percent(guard)}`,
  mend && `이기면 나와 동료 체력 +${mend}`,
  calm && `이기면 정신력 +${calm}`,
  terrify && `적 정신력 -${terrify}`,
  cost && `쓰면 정신력 -${cost}`,
].filter(Boolean).join(' · ')

/**
 * state.combat은 지금 마주 보는 적이고, 함께 온 적은 combat.others에서 기다린다.
 * left는 도망쳤다 다시 만났을 때 남아 있는 체력이다.
 */
export function startCombat(state, enemy, rng, mates = []) {
  const [front, ...others] = [enemy, ...mates].map(({ left, ...unit }) => {
    const ready = { ...structuredClone(unit), hp: left ?? unit.hp, maxHp: unit.hp, sanity: -power(state, 'drowsy'), poison: power(state, 'startPoison'), next: 0 }
    pickNext(ready, rng)
    return ready
  })
  state.combat = { ...front, others }
  addLog(state, 'system', `전투 시작: ${[front, ...others].map(unit => `${unit.name} (체력 ${unit.hp})`).join(', ')}`)
}

/** 마주 볼 적을 바꾼다. 턴을 쓰지 않는다. */
export function changeTarget(state, index) {
  const { others, ...front } = state.combat
  state.combat = { ...others[index], others: others.with(index, front) }
  addLog(state, 'system', `이제 ${josa(state.combat.name, '을', '를')} 마주 본다.`)
}

/** 쓰러진 적을 치우고 다음 적을 앞으로 부른다. 쓰러진 적의 경험치는 남은 적에게 얹어 마지막에 함께 받는다. */
function clearFallen(state) {
  const { others, ...front } = state.combat
  const units = [front, ...others]
  const alive = units.filter(unit => unit.hp > 0)
  if (!alive.length || alive.length === units.length) return
  for (const unit of units.filter(unit => unit.hp === 0)) {
    alive[0].xp += unit.xp
    addLog(state, 'text', `${josa(unit.name, '을', '를')} 쓰러뜨렸다! 남은 적 ${alive.length}마리`)
  }
  state.combat = { ...alive[0], others: alive.slice(1) }
}

/** 적이 다음에 쓸 스킬. 플레이어가 보고 고를 수 있게 미리 정해 둔다. */
function pickNext(enemy, rng) {
  if (enemy.skills.length > 1) enemy.next = Math.floor(rng() * enemy.skills.length)
}

const enemySide = enemy => ({ ...enemy.skills[enemy.next], chance: headsChance(enemy.sanity) })

function playerSide(state, id, penalty) {
  const skill = SKILLS[id]
  return { ...skill, base: skill.base + levelPower(state.level) + masteryOf(state.mastery[id]).power, coin: skill.coin + power(state, 'coin'), sure: power(state, 'sureHeads') > 0, chance: headsChance(state.sanity, headsBonus(state, penalty)) }
}

/** 방어 판정의 결과에 따라 줄어드는 피해와 오르는 정신력. */
const DEFEND = { full: { guard: 0.75, sanity: 10 }, partial: { guard: 0.5, sanity: 5 }, miss: { guard: 0, sanity: 0 } }

/** 협상은 도망칠 수 있는 던전의 적과, 한 전투에 한 번만 할 수 있다. */
const canParley = ({ dungeon, combat }, flee) => dungeon && flee && ![combat, ...combat.others].some(unit => unit.deaf)

/** 가장 배가 덜 차는 음식의 id. 없으면 undefined. */
export const cheapestFood = (scenario, { character }) =>
  character.items.filter(id => scenario.items[id].food).sort((a, b) => scenario.items[a].food - scenario.items[b].food)[0]

/** 적에게 이 공격이 주는 효과. 저항, 직업, 종족 특효를 셈한다. */
const effectOf = (state, attack, unit = state.combat) => matchup(attack, unit, { strong: power(state, 'strong'), slay: power(state, `slay:${unit.race}`) })

/** 광역 기술이 뒤의 적에게 주는 피해의 비율과, 적의 광역 공격이 동료에게 주는 피해의 비율. */
const SPLASH = { enemy: 0.6, ally: 0.5 }

/** 광역 기술이 뒤의 적에게 줄 효과. 고르기 전에 보여 준다. */
const splashHint = (state, { attack, area }) =>
  area && state.combat.others.length ? ` · 뒤: ${state.combat.others.map(unit => {
    const { scale, heals } = effectOf(state, attack, unit)
    return `${unit.name} ${heals ? '치료 ' : ''}×${scale}`
  }).join(', ')}` : ''

export function combatActions(scenario, state, flee) {
  const enemy = enemySide(state.combat)
  const skills = state.skills.map(id => {
    const skill = SKILLS[id]
    const side = playerSide(state, id, state.curse?.penalty)
    const rest = state.cooldowns[id] ?? 0
    const effect = effectOf(state, skill.attack)
    const odds = Math.round(clashOdds(side, enemy) * 100)
    return {
      id: `skill:${id}`,
      label: `${skill.name} [${describeSkill(side)}] ${rest ? `${rest}턴 뒤 사용` : `합 승률 ${odds}%`}${splashHint(state, skill)}`,
      note: effect.note,
      odds,
      effect: effect.heals ? -effect.scale : effect.scale,
      disabled: rest > 0,
    }
  })
  const actions = [...skills, ...healActions(scenario, state)]
  for (const [i, { name, hp, maxHp, race }] of state.combat.others.entries())
    actions.push({ id: `target:${i}`, label: `대상 바꾸기: ${name} (체력 ${hp}/${maxHp}${race ? ` · ${RACES[race].name}` : ''})` })
  actions.push({ id: 'defend', label: `방어한다${moveHint(state, 'might').hint}` })
  const bribe = canParley(state, flee) && cheapestFood(scenario, state)
  if (bribe) actions.push({ id: 'parley', label: `${josa(scenario.items[bribe].name, '을', '를')} 주고 협상한다${moveHint(state, 'wits').hint}` })
  if (flee) actions.push({ id: 'flee', label: `도망친다${checkHint('agility', flee.dc)}` })
  return actions
}

/** 전투 한 턴. 이기면 'won', 도망치면 'fled', 계속되거나 쓰러졌으면 null. 협상이 되면 'befriended'(경험치 있음)나 'bribed'(없음). */
export function combatTurn(scenario, state, actionId, fleeDc, rng) {
  const { character, combat: enemy } = state
  const weapon = character.items.reduce((sum, id) => sum + (scenario.items[id].weapon ?? 0), power(state, 'weapon'))
  for (const id of Object.keys(state.cooldowns)) if (--state.cooldowns[id] <= 0) delete state.cooldowns[id]

  if (actionId === 'flee') {
    const check = playerCheck(state, '도주', penalty => rollCheck(statOf(state, 'agility') - penalty, fleeDc, rng))
    if (check.success) return 'fled'
    changeSanity(state, SANITY.failedFlee)
    enemyStrike(scenario, state, enemySide(enemy).coins, rng)
  } else if (actionId === 'defend') {
    const { tier } = rollStat(state, '방어', 'might', rng)
    enemyStrike(scenario, state, enemySide(enemy).coins, rng, DEFEND[tier].guard)
    if (character.hp === 0) return null
    changeSanity(state, DEFEND[tier].sanity)
    if (tier === 'full') {
      addLog(state, 'text', '막아 낸 힘을 그대로 되돌려준다!')
      wound(state, state.level + statOf(state, 'might'))
    }
    if (tier !== 'miss') enemy.xp += fulfill(state, 'defend')
  } else if (actionId === 'parley') {
    removeItem(state, cheapestFood(scenario, state))
    const { tier } = rollStat(state, '협상', 'wits', rng)
    if (tier !== 'miss') return tier === 'full' ? 'befriended' : 'bribed'
    addLog(state, 'text', `${josa(enemy.name, '은', '는')} 음식만 꿀꺽 삼키고 덤벼든다!`)
    for (const unit of [enemy, ...enemy.others]) unit.deaf = true
    enemyStrike(scenario, state, enemySide(enemy).coins, rng)
  } else if (actionId.startsWith('use:')) {
    useItem(scenario, state, actionId, rng)
    changeSanity(state, SANITY.potion)
    enemyStrike(scenario, state, enemySide(enemy).coins, rng)
  } else {
    const id = actionId.slice('skill:'.length)
    const rest = SKILLS[id].cooldown - power(state, 'cooldown')
    if (rest > 0) state.cooldowns[id] = rest
    const me = playerSide(state, id, takePenalty(state))
    const { won, left } = fight(state, me, rng)
    train(state, id, won)
    if (won) {
      playerStrike(state, me, left, weapon, rng)
      if (me.mend) {
        heal(state, me.mend)
        healAlly(state, me.mend)
      }
    }
    else enemyStrike(scenario, state, left, rng, me.guard)
    const mood = won ? SANITY.win + power(state, 'sanityWin') + (me.calm ?? 0) : Math.min(0, SANITY.lose + power(state, 'sanityLose'))
    changeSanity(state, mood - (me.cost ?? 0))
    enemy.sanity = clampSanity(enemy.sanity + (won ? SANITY.lose - (me.terrify ?? 0) : SANITY.win))
  }
  if (character.hp === 0) return null
  allyTurn(state, (unit, damage) => wound(state, damage, unit), rng)
  petTurn(state, (unit, damage) => wound(state, damage, unit), rng)
  if (enemy.hp > 0) assist(scenario, state, rng)
  if (character.hp === 0) return null
  for (const unit of [enemy, ...enemy.others]) sufferPoison(state, unit)
  if ([enemy, ...enemy.others].every(unit => unit.hp === 0)) {
    enemy.xp += enemy.others.reduce((sum, unit) => sum + unit.xp, 0)
    return 'won'
  }
  if (enemy.hp > 0) pickNext(enemy, rng)
  clearFallen(state)
  return null
}

/** 기술의 숙련도를 올리고, 단계가 오르면 알린다. */
function train(state, id, won) {
  const before = masteryOf(state.mastery[id])
  state.mastery[id] = practice(state.mastery[id], won)
  const { name, power: bonus } = masteryOf(state.mastery[id])
  if (name !== before.name) addLog(state, 'gift', `「${SKILLS[id].name}」 숙련도가 올랐다: ${name} (기본값 +${bonus})`)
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
 * 남은 코인 수만큼 연달아 때리고, 피해의 합(damage)과 배율을 곱하기 전의 합(raw)을 돌려준다.
 * blocks는 한 번마다 맞는 부위와 방어구가 막는 비율(%)이다.
 * heals면 그 합만큼 피해 대신 적을 회복시킨다. note는 상성 설명이다.
 * 한 번의 피해 = 기본값을 원래 코인 수로 나눈 값 + 앞면이면 코인값 + 피해 주사위 + 보너스, 여기에 scale을 곱한다 (최소 1)
 */
function strike(state, skill, coins, { die, bonus, mine, scale = 1, heals = false, note, blocks = [] }, rng) {
  const share = Math.ceil(skill.base / skill.coins)
  const hits = flipCoins(coins, skill, rng).map(heads => ({ heads, damage: share + (heads ? skill.coin : 0) + bonus }))
  let raw = 0
  for (const [i, hit] of hits.entries()) {
    const { part, block = 0 } = blocks[i] ?? {}
    const full = Math.max(1, hit.damage + (die ? rollDie(die, rng) : 0))
    raw += full
    hit.damage = scaled(full, scale * (1 - block / 100))
    if (part) hit.part = SLOTS[part]
    if (block) hit.block = block
  }
  const damage = hits.reduce((sum, hit) => sum + hit.damage, 0)
  const each = [die && `d${die}`, bonus !== 0 && `${mine ? '무기' : '방어'} ${bonus > 0 ? '+' : ''}${bonus}`, scale !== 1 && `피해 ×${scale}`].filter(Boolean)
  addLog(state, 'roll', `${skill.name} ${coins}연타: ${hits.map(hit => faces([hit.heads]) + hit.damage + (hit.part || hit.block ? `(${[hit.part, hit.block && `방어구 -${hit.block}%`].filter(Boolean).join(' ')})` : '')).join(' ')} → ${heals ? '적 회복' : '피해'} ${damage}${note ? ` · ${note}` : ''}${each.length ? ` (한 번마다 ${each.join(', ')})` : ''}`,
    { kind: 'strike', stage: true, success: mine && !heals, name: skill.name, hits, damage, heals, note })
  return { damage, raw }
}

function wound(state, damage, enemy = state.combat) {
  enemy.hp = Math.max(0, enemy.hp - damage)
  addLog(state, 'system', `${enemy.name}에게 피해 ${damage} (${enemy.hp}/${enemy.maxHp})`)
}

/** 저항이 100%를 넘는 공격은 적의 체력을 채운다. */
function mend(state, amount, enemy = state.combat) {
  enemy.hp = Math.min(enemy.maxHp, enemy.hp + amount)
  addLog(state, 'system', `앗! ${josa(enemy.name, '이', '가')} 기운을 차렸다 (${enemy.hp}/${enemy.maxHp})`)
}

function playerStrike(state, me, coins, weapon, rng) {
  const { combat: enemy } = state
  const die = damageDie(statOf(state, 'might'))
  const effect = effectOf(state, me.attack)
  const mood = state.sanity < 0 ? 1 + power(state, 'shakenDamage') : 1
  const before = enemy.hp
  const { damage, raw } = strike(state, me, coins, { ...effect, die, bonus: weapon, mine: true, scale: mood * effect.scale }, rng)
  if (effect.heals) mend(state, damage)
  else wound(state, damage)
  const lands = !effect.heals && effect.scale > 0
  if (me.drain && lands) heal(state, Math.ceil((before - enemy.hp) * me.drain))
  if (lands) envenom(state, me, enemy)
  if (me.area) splash(state, me, raw * mood)
  const weaponEffect = effectOf(state, { [JOBS[state.character.job]?.weapon ?? 'slash']: 100 })
  for (let i = 0; i < followUps(statOf(state, 'wits')) + power(state, 'followUp') && enemy.hp > 0; i++) {
    const check = rollCheck(statOf(state, 'agility'), enemy.defense, rng)
    logCheck(state, '추가 공격', check, true)
    if (check.success) {
      if (weaponEffect.note) addLog(state, 'text', `무기 공격이 ${weaponEffect.note}`)
      wound(state, scaled(rollDie(die, rng) + weapon, weaponEffect.scale))
    }
  }
}

function envenom(state, { poison }, unit) {
  if (!poison || unit.hp === 0) return
  unit.poison += poison
  addLog(state, 'system', `${unit.name}에게 독 ${poison} (모두 ${unit.poison})`)
}

/** 광역 기술이 뒤의 적까지 휩쓴다. 저항은 적마다 따로 셈하므로, 치료되는 적도 있을 수 있다. */
function splash(state, me, raw) {
  const units = state.combat.others.filter(({ hp }) => hp > 0)
  if (units.length) addLog(state, 'text', `「${me.name}」의 여파가 뒤까지 덮친다!`)
  for (const unit of units) {
    const { scale, heals, note } = effectOf(state, me.attack, unit)
    if (note) addLog(state, 'system', `${unit.name}: ${note}`)
    const amount = scaled(raw * SPLASH.enemy, scale)
    if (heals) mend(state, amount, unit)
    else if (amount) {
      wound(state, amount, unit)
      envenom(state, me, unit)
    }
  }
}

/** 독은 턴이 끝날 때마다 그 수치만큼 피해를 주고 1씩 약해진다. */
function sufferPoison(state, enemy) {
  if (!enemy.poison || enemy.hp === 0) return
  addLog(state, 'system', `독이 ${josa(enemy.name, '을', '를')} 괴롭힌다.`)
  wound(state, enemy.poison--, enemy)
}

/** 적의 공격. 부위를 노리면 그 부위의 방어구가, 광역이면 온몸의 방어구가 막고 동료도 함께 맞는다. */
function enemyStrike(scenario, state, coins, rng, guard = 0) {
  const foe = enemySide(state.combat)
  const grudge = power(state, `slay:${RACES[state.combat.race]?.foe}`) > 0 ? GRUDGE : 0
  const worn = wornGear(scenario, state)
  const blocks = hitParts(foe, coins).map(part => ({ part, block: blockRate(worn, foe.attack, part) }))
  const scale = (1 - guard) * (1 + grudge)
  const { damage, raw } = strike(state, foe, coins, { bonus: -power(state, 'armor'), mine: false, scale, blocks, note: foe.area ? '광역 공격!' : '' }, rng)
  const covered = isAllyUp(state) && !foe.area ? Math.min(state.ally.hp, Math.floor(damage * (ALLIES[state.ally.job].shield ?? 0))) : 0
  hurt(state, damage - covered)
  if (covered) {
    addLog(state, 'text', `${josa(state.ally.name, '이', '가')} 앞을 막아서며 대신 맞는다!`)
    hurtAlly(state, covered)
  }
  if (foe.area && isAllyUp(state)) {
    addLog(state, 'text', `${state.ally.name}도 함께 휩쓸린다!`)
    hurtAlly(state, scaled(raw * SPLASH.ally, scale))
  }
  if (foe.fear) changeSanity(state, -foe.fear)
}

/** 앞의 적이 동료를 노릴 확률과, 뒤의 적이 주인공 대신 동료를 때릴 확률. */
const AT_ALLY = { front: 0.3, back: 0.5 }

/** 뒤에 있는 적이 저마다 코인 하나를 던져, 앞면이면 한 대씩 거든다. 동료가 있으면 앞의 적도 가끔 동료를 때린다. */
function assist(scenario, state, rng) {
  const worn = wornGear(scenario, state)
  const damageOf = ({ skills, next }) => Math.ceil(skills[next].base / skills[next].coins) + skills[next].coin
  if (isAllyUp(state) && rng() < AT_ALLY.front) {
    addLog(state, 'text', `${josa(state.combat.name, '이', '가')} ${josa(state.ally.name, '을', '를')} 노린다!`)
    hurtAlly(state, damageOf(state.combat))
  }
  for (const unit of state.combat.others.filter(({ hp }) => hp > 0)) {
    if (state.character.hp === 0) return
    if (!flipCoins(1, { chance: headsChance(unit.sanity) }, rng)[0]) continue
    const provoke = power(state, 'provoke')
    if (provoke && state.combat.hp > 0 && rng() < provoke) {
      addLog(state, 'text', `노래에 홀린 ${josa(unit.name, '이', '가')} 자기편을 때린다!`)
      wound(state, damageOf(unit))
      continue
    }
    addLog(state, 'text', `뒤에서 ${josa(unit.name, '이', '가')} 거든다! 「${unit.skills[unit.next].name}」`)
    const skill = unit.skills[unit.next]
    if (isAllyUp(state) && !skill.area && rng() < AT_ALLY.back) {
      hurtAlly(state, damageOf(unit))
      continue
    }
    const [part] = hitParts(skill, 1)
    if (part) addLog(state, 'system', `${josa(SLOTS[part], '을', '를')} 맞았다.`)
    hurt(state, scaled(Math.max(1, damageOf(unit) - power(state, 'armor')), 1 - blockRate(worn, skill.attack, part) / 100))
    if (skill.area && isAllyUp(state)) hurtAlly(state, scaled(damageOf(unit), SPLASH.ally))
  }
}
