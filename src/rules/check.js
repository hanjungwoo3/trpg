import { rollDie } from './dice.js'

/** d20 + 보정치가 목표치 이상이면 성공. 20은 무조건 성공, 1은 무조건 실패. */
export function rollCheck(modifier, dc, rng = Math.random) {
  const roll = rollDie(20, rng)
  const total = roll + modifier
  return {
    roll,
    modifier,
    total,
    dc,
    critical: roll === 20,
    success: roll === 20 || (roll !== 1 && total >= dc),
  }
}

/** 2d6 + 보정치. 10 이상은 완전한 성공(full), 7~9는 대가가 있는 성공(partial), 6 이하는 실패(miss). */
export function rollMove(modifier, rng = Math.random) {
  const rolls = [rollDie(6, rng), rollDie(6, rng)]
  const total = rolls[0] + rolls[1] + modifier
  return { rolls, modifier, total, tier: tierOf(total) }
}

const tierOf = total => (total >= 10 ? 'full' : total >= 7 ? 'partial' : 'miss')

/** 36가지 눈을 모두 세어 구한 결과별 확률. */
export function moveOdds(modifier) {
  const odds = { full: 0, partial: 0, miss: 0 }
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) odds[tierOf(a + b + modifier)] += 1 / 36
  return odds
}
