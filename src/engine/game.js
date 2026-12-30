import { rollCheck, rollMove } from '../rules/check.js'
import { createAlly } from '../rules/allies.js'
import { STATS, maxHpFor } from '../rules/character.js'
import { rollDie } from '../rules/dice.js'
import { JOBS } from '../rules/jobs.js'
import { START_SKILLS } from '../rules/skills.js'
import { restAlly } from './ally.js'
import { changeTarget, combatActions, combatTurn, startCombat } from './combat.js'
import { dungeonAct, dungeonActions, enterFloor, fleeDungeonFight, settleDungeonFight, winDungeonFight } from './dungeon.js'
import { applyEffects } from './effects.js'
import { castFortune, settleFortune } from './fate.js'
import { fulfill } from './moves.js'
import { gainXp, rewardActions, takeReward } from './rewards.js'
import { MAX_FATE_POINTS, MAX_FOOD, addLog, checkHint, gainFate, heal, perkPower, playerCheck, playerMove, statOf, weaken } from './state.js'

/**
 * 게임 진행. 내보내는 함수는 받은 state를 바꾸지 않고 새 state를 돌려준다.
 * state는 그대로 JSON으로 저장되므로 함수나 클래스 인스턴스를 넣지 않는다.
 */
export const STATE_VERSION = 17
/** 직접 행동을 이만큼 해야 운명의 주사위를 한 번 쓸 수 있다. */
export const FATE_COST = 3
export { MAX_FATE_POINTS }

/** gift는 randomGift가 돌려준 선물, ally는 { name, job }인 동료. 없으면 생략한다. */
export function newGame(scenario, character, gift, rng = Math.random, ally = null) {
  const state = {
    version: STATE_VERSION,
    scenarioId: scenario.id,
    sceneId: null,
    character: structuredClone(character),
    flags: [],
    level: 1,
    xp: 0,
    rewards: [],
    skills: [...(JOBS[character.job]?.start ?? START_SKILLS)],
    mastery: {},
    relics: [],
    affixes: {},
    gear: {},
    forge: {},
    fatePoints: 0,
    fateCharge: 0,
    curse: null,
    debilities: [],
    forward: 0,
    lastBreath: null,
    gift: gift ? { name: gift.name, text: gift.text, bad: !!gift.bad, stats: { ...gift.stats } } : null,
    sanity: 0,
    food: MAX_FOOD,
    combat: null,
    ally: ally && createAlly(ally),
    pet: character.job === 'tamer' ? { name: '강아지 뭉치', bonus: 0 } : null,
    cooldowns: {},
    dungeon: null,
    story: null,
    ended: false,
    log: [],
  }
  if (gift) applyGift(state, gift)
  enterScene(scenario, state, scenario.start, rng)
  if (gift) addLog(state, gift.bad ? 'gift bad' : 'gift', `주사위의 ${gift.bad ? '심술' : '선물'}: ${gift.name} (${gift.text})`)
  return state
}

function applyGift(state, gift) {
  const { character } = state
  for (const [key, amount] of Object.entries(gift.stats ?? {})) raiseStat(character, key, amount)
  character.maxHp += gift.maxHp ?? 0
  character.hp = character.maxHp
  state.fatePoints += gift.fatePoints ?? 0
  if (gift.fateReady) state.fateCharge = FATE_COST
  if (gift.curse) state.curse = { ...gift.curse }
}

/** 능력치를 바꾸고, 힘에 따라 달라지는 최대 체력도 맞춘다. */
function raiseStat(character, key, amount) {
  const before = maxHpFor(character.stats)
  character.stats[key] += amount
  const change = maxHpFor(character.stats) - before
  character.maxHp += change
  character.hp += change
}

/** 지금 고를 수 있는 행동 목록. 화면은 이 목록만 그리고, 고른 id를 act에 넘긴다. */
export function getActions(scenario, state) {
  if (state.ended) return []
  if (state.lastBreath === 'bargain') return [
    { id: 'bargain:accept', label: `거래한다 (최대 체력 -${BARGAIN_COST}, 쇠약 하나)` },
    { id: 'bargain:refuse', label: '거절하고 눈을 감는다' },
  ]
  const scene = scenario.scenes[state.sceneId]
  if (state.combat) return combatActions(scenario, state, fleeOf(scene, state.combat))
  if (state.rewards.length) return rewardActions(scenario, state)
  if (state.dungeon) return dungeonActions(scenario, state)
  return scene.choices.flatMap((choice, index) => {
    if (!meets(choice.requires, state)) return []
    const check = choice.check ? checkHint(choice.check.stat, choice.check.dc) : ''
    return [{ id: `choice:${index}`, label: choice.label + check }]
  })
}

/** 도주 목표치. 정해진 전투 장면은 장면에, 던전의 몬스터는 몬스터에 적혀 있다. 없으면 도망칠 수 없다. */
function fleeOf(scene, enemy) {
  if (scene.combat) return scene.combat.flee
  return enemy.flee && { dc: enemy.flee }
}

/** 플레이어가 직접 고른 행동. 운명의 주사위를 쓸 턴이 1 쌓인다. */
export function act(scenario, previous, actionId, rng = Math.random) {
  const state = perform(scenario, previous, actionId, rng)
  if (!actionId.startsWith('target:') && !isIdle(previous, state)) state.fateCharge = Math.min(FATE_COST, state.fateCharge + 1)
  return state
}

/** 던전에서 새 칸을 밟지도 싸우지도 않은 행동. 제자리를 오가며 턴을 모으지 못하게 한다. */
function isIdle(previous, state) {
  if (!previous.dungeon || previous.combat) return false
  const { floor, visited } = previous.dungeon
  return state.dungeon?.floor === floor && state.dungeon.visited.length === visited.length
}

function perform(scenario, previous, actionId, rng) {
  const action = getActions(scenario, previous).find(a => a.id === actionId)
  if (!action || action.disabled) throw new Error(`지금 할 수 없는 행동: ${actionId}`)
  const state = structuredClone(previous)
  addLog(state, 'action', action.label.replace(/ 합 승률.*| · 성공 .*(?=\]$)/, ''))

  if (actionId.startsWith('bargain:')) answerBargain(scenario, state, actionId === 'bargain:accept', rng)
  else if (actionId.startsWith('target:')) changeTarget(state, Number(actionId.slice('target:'.length)))
  else if (state.combat) takeCombatTurn(scenario, state, actionId, rng)
  else if (state.rewards.length) takeReward(scenario, state, actionId, raiseStat, rng)
  else if (state.dungeon) {
    dungeonAct(scenario, state, actionId, rng)
    if (state.character.hp === 0) die(scenario, state, rng)
  } else {
    const choice = scenario.scenes[state.sceneId].choices[Number(actionId.split(':')[1])]
    if (choice.check) {
      const { stat, dc, success, failure } = choice.check
      const result = playerCheck(state, `${STATS[stat]} 판정`, penalty => rollCheck(statOf(state, stat) - penalty, dc, rng))
      resolve(scenario, state, result.success ? success : failure, rng)
    } else {
      resolve(scenario, state, choice, rng)
    }
  }
  return state
}

/** 운명의 주사위 상태. 고를 것이 둘 이상인 전투 밖 장면이 아니면 null. */
export function getFate(scenario, state) {
  const sides = state.combat ? 0 : getActions(scenario, state).length
  return sides >= 2 ? { sides, charge: state.fateCharge, ready: state.fateCharge >= FATE_COST } : null
}

/** 모은 턴을 모두 쓰고 선택지 수만큼의 면을 가진 주사위를 굴려, 나온 번호의 행동을 한다. 운명점 1점을 먼저 받고, 던전에서는 길흉(fate.js)이 따라온다. */
export function actByFate(scenario, previous, rng = Math.random) {
  const fate = getFate(scenario, previous)
  if (!fate?.ready) throw new Error('지금은 운명의 주사위를 굴릴 수 없음')
  const { sides } = fate
  const die = rollDie(sides, rng)
  const state = structuredClone(previous)
  state.fateCharge = 0
  addLog(state, 'roll', `운명의 주사위: d${sides}(${die}) → ${die}번 선택`, { kind: 'die', die, fate: true, stage: true })
  gainFate(state, 1)
  const xp = fulfill(state, 'fate')
  if (xp) gainXp(state, xp, rng)
  const { id } = getActions(scenario, state)[die - 1]
  castFortune(state, id, rng)
  const next = perform(scenario, state, id, rng)
  settleFortune(scenario, next, id, rng)
  return next
}

function meets(requires, state) {
  if (!requires) return true
  const { item, flag, notFlag } = requires
  return (
    (!item || state.character.items.includes(item)) &&
    (!flag || state.flags.includes(flag)) &&
    (!notFlag || !state.flags.includes(notFlag))
  )
}

/** 결과(outcome) 적용: 글 출력 → 효과 → 사망 확인 → 다음 장면. */
function resolve(scenario, state, outcome, rng) {
  if (outcome.text) addLog(state, 'text', outcome.text)
  applyEffects(scenario, state, outcome.effects, rng)
  if (state.character.hp <= 0) return die(scenario, state, rng)
  enterScene(scenario, state, outcome.next, rng)
}

function enterScene(scenario, state, sceneId, rng) {
  const scene = scenario.scenes[sceneId]
  state.sceneId = sceneId
  state.combat = null
  state.dungeon = null
  addLog(state, 'text', scene.text)
  if (scene.combat) startCombat(state, scene.combat.enemy, rng)
  if (scene.dungeon) enterFloor(scenario, state, 0, rng)
  if (scene.ending) {
    state.ended = true
    addLog(state, 'ending', `[끝] ${scene.ending}`)
  }
}

/** 죽음과의 거래로 잃는 최대 체력. */
const BARGAIN_COST = 8

/**
 * 쓰러졌을 때. 던전에서는 모험마다 한 번 마지막 숨(능력치 없는 2d6)을 굴린다.
 * 10 이상이면 살아나고, 7~9면 거래를 고르고, 6 이하면 끝이다. 성직자가 함께 있으면 +1.
 */
function die(scenario, state, rng) {
  if (!state.dungeon || state.lastBreath) return perish(scenario, state, rng)
  addLog(state, 'danger', '눈앞이 깜깜해진다. 검은 문 앞에서 누군가 졸린 눈으로 명부를 넘긴다.')
  const prayer = [state.character.job, state.ally?.job].includes('priest') ? 1 : 0
  const { tier } = playerMove(state, '마지막 숨', penalty => rollMove(prayer - penalty, rng))
  state.lastBreath = tier === 'partial' ? 'bargain' : 'used'
  if (tier === 'full') revive(state, '"명부에 이름이 없는데? 돌아가." 당신은 벌떡 일어난다!')
  else if (tier === 'partial') addLog(state, 'text', '"꼭 가고 싶지 않다면, 거래를 하지."')
  else perish(scenario, state, rng)
}

function answerBargain(scenario, state, accepted, rng) {
  state.lastBreath = 'used'
  if (!accepted) return perish(scenario, state, rng)
  state.character.maxHp = Math.max(1, state.character.maxHp - BARGAIN_COST)
  const keys = Object.keys(STATS)
  weaken(state, keys[Math.floor(rng() * keys.length)])
  revive(state, '도장이 쾅 찍혔다. 몸이 조금 가벼워진 채로 눈을 뜬다.')
}

/** 싸우던 중이면 싸움을 잇고, 아니면 몬스터가 있는 칸에서는 온 길로 물러난다. */
function revive(state, text) {
  const { character, dungeon } = state
  addLog(state, 'gift', text)
  heal(state, Math.ceil(character.maxHp * 0.5))
  state.food = Math.max(state.food, 10)
  if (!state.combat && dungeon.contents[dungeon.position]?.monster) dungeon.position = dungeon.previous
}

function perish(scenario, state, rng) {
  enterScene(scenario, state, scenario.deathScene, rng)
}

function takeCombatTurn(scenario, state, actionId, rng) {
  const scene = scenario.scenes[state.sceneId]
  const result = combatTurn(scenario, state, actionId, fleeOf(scene, state.combat)?.dc, rng)
  if (state.character.hp === 0) return die(scenario, state, rng)
  if (result) {
    state.sanity = Math.trunc(state.sanity / 2) // 싸움이 끝나면 마음이 가라앉는다.
    restAlly(state)
  }
  if (result === 'befriended' || result === 'bribed') return settleDungeonFight(state, result === 'befriended', rng)
  if (result === 'won') {
    const honey = perkPower(state, 'victoryHeal')
    if (honey) heal(state, honey)
    const outcome = scene.combat ? scene.combat.win : winDungeonFight(scenario, state, rng)
    if (outcome) resolve(scenario, state, outcome, rng)
  }
  if (result === 'fled') {
    if (scene.combat) resolve(scenario, state, scene.combat.flee, rng)
    else fleeDungeonFight(state)
  }
}
