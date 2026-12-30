import { ALIGNMENTS, DEED_XP } from '../rules/alignments.js'
import { STATS } from '../rules/character.js'
import { moveOdds, rollMove } from '../rules/check.js'
import { rollDie } from '../rules/dice.js'
import { hurtAlly, isAllyUp } from './ally.js'
import { addLog, playerMove, statOf } from './state.js'

/** 2d6 판정과, 판정에 끼어드는 것들(다음 판정 보너스, 동료의 도움, 성향). */

/** 능력치 2가 +1이고, 2d6이 무의미해지지 않게 +3에서 멈춘다. forward는 다음 판정 한 번에만 붙는다. */
const moveModifier = (state, stat, penalty = state.curse?.penalty ?? 0) => Math.min(3, statOf(state, stat) - 1) + (state.forward ?? 0) - penalty

/** 2d6 판정이 붙은 행동의 표시와 성공 확률. success는 7 이상이 나올 확률(%). */
export function moveHint(state, stat) {
  const modifier = moveModifier(state, stat)
  const { full, partial, miss } = moveOdds(modifier)
  const percent = ratio => Math.round(ratio * 100)
  return {
    hint: ` [${STATS[stat]} ${modifier < 0 ? '-' : '+'}${Math.abs(modifier)} · 성공 ${percent(full)} · 대가 ${percent(partial)} · 실패 ${percent(miss)}%]`,
    success: percent(1 - miss),
  }
}

export function rollStat(state, label, stat, rng) {
  const move = playerMove(state, label, penalty => rollMove(moveModifier(state, stat, penalty), rng))
  state.forward = 0
  return aid(state, move, rng)
}

/** 1만 모자라면 동료가 2d6 + 유대로 돕는다. 대가가 있는 성공이면 동료가 조금 다친다. */
function aid(state, move, rng) {
  const better = { 6: 'partial', 9: 'full' }[move.total]
  if (!better || !isAllyUp(state)) return move
  const { ally } = state
  const { rolls, total, tier } = rollMove(ally.bond, rng)
  const result = { full: '성공! 판정 +1', partial: '판정 +1, 대신 동료가 다친다', miss: '실패' }[tier]
  addLog(state, 'text', `${ally.name}의 도움: 2d6(${rolls.join(', ')}) + 유대 ${ally.bond} = ${total} → ${result}`)
  if (tier === 'miss') return move
  if (tier === 'partial') hurtAlly(state, rollDie(4, rng))
  return { ...move, total: move.total + 1, tier: better }
}

/** 성향에 맞는 일을 했는지 보고, 이 층에서 처음이면 받을 경험치를 돌려준다. */
export function fulfill(state, deed) {
  const alignment = ALIGNMENTS[state.character.alignment]
  if (alignment?.deed !== deed || !state.dungeon || state.dungeon.fulfilled) return 0
  state.dungeon.fulfilled = true
  addLog(state, 'gift', `${alignment.name} 성향에 맞는 행동을 했다.`)
  return DEED_XP
}
