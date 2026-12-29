import { STATS } from '../rules/character.js'
import { rollDice } from '../rules/dice.js'

/** 이야기와 던전이 함께 쓰는 상태 변경 함수. 모두 받은 state를 직접 바꾸므로 engine 안에서만 쓴다. */

export const checkHint = (stat, dc) => ` [${STATS[stat]} 판정: ${dc} 이상 성공]`

/** roll은 판정 기록에만 붙는다. 화면이 주사위를 따로 그리는 데 쓴다. */
export function addLog(state, type, text, roll) {
  state.log.push(roll ? { type, text, roll } : { type, text })
}

/** mine은 플레이어가 굴린 주사위라는 표시. 화면이 크게 보여 준다. */
export function logCheck(state, label, { roll, modifier, total, dc, success, critical }, mine = false) {
  const verdict = success ? '성공' : '실패'
  const sign = modifier < 0 ? '-' : '+'
  addLog(state, 'roll', `${label}: d20(${roll}) ${sign} ${Math.abs(modifier)} = ${total} / 목표 ${dc} → ${verdict}`, { die: roll, success, critical, mine })
}

/** 플레이어의 판정. 실패했을 때 운명점이 있으면 1점을 써서 한 번만 다시 굴린다. 다시 굴려도 저주는 1번만 줄어든다. */
export function playerCheck(state, label, roll) {
  const penalty = state.curse?.penalty ?? 0
  if (state.curse && --state.curse.checks === 0) state.curse = null
  const check = roll(penalty)
  logCheck(state, label, check, true)
  if (check.success || !state.fatePoints) return check
  state.fatePoints--
  addLog(state, 'system', `운명점을 써서 다시 굴린다 (남은 운명점 ${state.fatePoints})`)
  const retry = roll(penalty)
  logCheck(state, label, retry, true)
  return retry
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

export function removeItem(state, itemId) {
  const index = state.character.items.indexOf(itemId)
  if (index >= 0) state.character.items.splice(index, 1)
}

export function startCombat(state, enemy) {
  state.combat = { ...enemy, maxHp: enemy.hp }
  addLog(state, 'system', `전투 시작: ${enemy.name} (체력 ${enemy.hp})`)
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
  heal(state, rollDice(scenario.items[itemId].heal, rng))
}
