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
