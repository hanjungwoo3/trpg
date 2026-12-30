import { STATS } from '../rules/character.js'
import { JOBS } from '../rules/jobs.js'
import { affixPower } from '../rules/fortune.js'
import { relicPower } from '../rules/relics.js'
import { rollDice } from '../rules/dice.js'
import { agilityBonus, clampSanity } from '../rules/skills.js'

export const MAX_FATE_POINTS = 3

/** 배부름(state.food)은 100에서 시작해 한 걸음마다 1씩 준다. HUNGRY 이하면 배가 고프다. */
export const MAX_FOOD = 100
export const HUNGRY = 30
/** 유물(덧붙은 속성까지)과 직업의 특기를 더한 효과. */
export const perkPower = (state, key) => relicPower(state.relics, key) + affixPower(state.affixes, key) + (JOBS[state.character.job]?.effect[key] ?? 0)

/** 쇠약: 능력치마다 하나씩 걸리고, 야영하면 낫는다. */
export const DEBILITIES = { might: '기운 빠짐', agility: '손 떨림', wits: '멍함' }

/** 쇠약까지 셈한 능력치. 쇠약이면 1 낮다. 최대 체력은 바뀌지 않는다. */
export const statOf = (state, key) => Math.max(0, state.character.stats[key] - (state.debilities?.includes(key) ? 1 : 0))

export function weaken(state, key) {
  if (state.debilities.includes(key)) return
  state.debilities.push(key)
  addLog(state, 'gift bad', `쇠약: ${DEBILITIES[key]} (야영할 때까지 ${STATS[key]} -1)`)
}

export const isHungry = state => state.food <= HUNGRY

/** 정신력 말고 코인 앞면 확률을 바꾸는 것: 민첩, 직업, 저주, 배고픔(벌점 1). */
export const headsBonus = (state, curse = state.curse?.penalty ?? 0) =>
  agilityBonus(statOf(state, 'agility'), curse + (isHungry(state) ? 1 : 0)) + perkPower(state, 'heads')

/** 이야기와 던전이 함께 쓰는 상태 변경 함수. 모두 받은 state를 직접 바꾸므로 engine 안에서만 쓴다. */

export const checkHint = (stat, dc) => ` [${STATS[stat]} 판정: ${dc} 이상 성공]`

/** roll은 판정 기록에만 붙는다. 화면이 주사위를 따로 그리는 데 쓴다. */
export function addLog(state, type, text, roll) {
  state.log.push(roll ? { type, text, roll } : { type, text })
}

/** stage는 화면 가운데에 크게 보여 줄 기록이라는 표시. */
export function logCheck(state, label, { roll, modifier, total, dc, success, critical }, stage = false) {
  const verdict = success ? '성공' : '실패'
  const sign = modifier < 0 ? '-' : '+'
  addLog(state, 'roll', `${label}: d20(${roll}) ${sign} ${Math.abs(modifier)} = ${total} / 목표 ${dc} → ${verdict}`, { kind: 'die', die: roll, success, critical, stage })
}

/** 저주의 벌점을 돌려주고 남은 횟수를 하나 줄인다. */
export function takePenalty(state) {
  const penalty = state.curse?.penalty ?? 0
  if (state.curse && --state.curse.checks === 0) state.curse = null
  return penalty
}

/** 플레이어의 판정. 실패했을 때 운명점이 있으면 1점을 써서 한 번만 다시 굴린다. 다시 굴려도 저주는 1번만 줄어든다. */
export function playerCheck(state, label, roll) {
  const penalty = takePenalty(state)
  const check = roll(penalty)
  logCheck(state, label, check, true)
  if (check.success || !state.fatePoints) return check
  state.fatePoints--
  addLog(state, 'system', `운명점을 써서 다시 굴린다 (남은 운명점 ${state.fatePoints})`)
  const retry = roll(penalty)
  logCheck(state, label, retry, true)
  return retry
}

const TIERS = { full: '완전한 성공', partial: '성공, 하지만 대가가 있다', miss: '실패' }

/** 2d6 판정. 실패했을 때 운명점이 있으면 1점을 써서 한 번만 다시 굴린다. */
export function playerMove(state, label, roll) {
  const penalty = takePenalty(state)
  const log = ({ rolls, modifier, total, tier }) =>
    addLog(state, 'roll', `${label}: 2d6(${rolls.join(', ')}) ${modifier < 0 ? '-' : '+'} ${Math.abs(modifier)} = ${total} → ${TIERS[tier]}`,
      { kind: 'move', die: total, rolls, tier, success: tier !== 'miss', stage: true })
  const move = roll(penalty)
  log(move)
  if (move.tier !== 'miss' || !state.fatePoints) return move
  state.fatePoints--
  addLog(state, 'system', `운명점을 써서 다시 굴린다 (남은 운명점 ${state.fatePoints})`)
  const retry = roll(penalty)
  log(retry)
  return retry
}

export function gainFate(state, points) {
  const before = state.fatePoints
  state.fatePoints = Math.min(MAX_FATE_POINTS, before + points)
  if (state.fatePoints > before) addLog(state, 'system', `운명점 +${state.fatePoints - before} (${state.fatePoints}/${MAX_FATE_POINTS})`)
}

export function changeSanity(state, amount) {
  const before = state.sanity
  state.sanity = clampSanity(before + amount)
  const change = state.sanity - before
  if (change) addLog(state, 'system', `정신력 ${change > 0 ? '+' : ''}${change} (${state.sanity})`)
}

export function hurt(state, amount) {
  const { character } = state
  character.hp = Math.max(0, character.hp - amount)
  addLog(state, 'system', `체력 -${amount} (${character.hp}/${character.maxHp})`)
}

export function heal(state, amount) {
  const { character } = state
  character.hp = Math.min(character.maxHp, character.hp + amount)
  addLog(state, 'system', `체력 회복 (${character.hp}/${character.maxHp})`)
}

export function addItem(scenario, state, itemId) {
  state.character.items.push(itemId)
  addLog(state, 'system', `획득: ${scenario.items[itemId].name}`)
}

export function eat(state, amount) {
  state.food = Math.min(MAX_FOOD, state.food + amount)
  addLog(state, 'system', `배부름 +${amount} (${state.food}/${MAX_FOOD})`)
}

/** 한 걸음만큼 배가 꺼진다. 배부름이 0이면 걸을 때마다 체력이 1씩 깎인다. */
export function walkHungry(state) {
  if (state.food === 0) return hurt(state, 1)
  state.food--
  if (state.food === HUNGRY) addLog(state, 'danger', '꼬르륵... 배가 고파 손이 떨린다. (코인 앞면 확률 -5%)')
  if (state.food === 0) addLog(state, 'danger', '배가 너무 고프다! 먹을 때까지 걸을 때마다 체력이 1씩 깎인다.')
}

/** 먹을 만큼 배가 꺼졌을 때만 나오는, 음식을 먹는 행동. 전투 중에는 먹을 수 없다. */
export function foodActions(scenario, state) {
  return Object.entries(scenario.items).flatMap(([itemId, { name, food }]) => {
    const count = state.character.items.filter(i => i === itemId).length
    return food && count && state.food <= MAX_FOOD - food / 2 ? [{ id: `use:${itemId}`, label: `${name} 먹기 (${count}개)` }] : []
  })
}

export function removeItem(state, itemId) {
  const index = state.character.items.indexOf(itemId)
  if (index >= 0) state.character.items.splice(index, 1)
}

/** 회복 아이템을 쓰는 행동 목록. id는 use:아이템 */
export function healActions(scenario, state) {
  return Object.entries(scenario.items).flatMap(([itemId, item]) => {
    const count = state.character.items.filter(i => i === itemId).length
    return item.heal && count ? [{ id: `use:${itemId}`, label: `${item.name} 사용 (${count}개)` }] : []
  })
}

export function useItem(scenario, state, actionId, rng) {
  const itemId = actionId.slice('use:'.length)
  removeItem(state, itemId)
  const { heal: dice, food } = scenario.items[itemId]
  if (dice) heal(state, rollDice(dice, rng))
  if (food) eat(state, food)
}
