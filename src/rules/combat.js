import { rollCheck } from './check.js'
import { rollDice } from './dice.js'

const PLAYER_DAMAGE = '1d6'

/** 치명타면 주사위를 한 번 더 굴려 더한다. 명중하면 최소 1의 피해를 준다. */
function strike(modifier, defense, damage, bonus, rng) {
  const check = rollCheck(modifier, defense, rng)
  if (!check.success) return { check, damage: 0 }
  let total = rollDice(damage, rng) + bonus
  if (check.critical) total += rollDice(damage, rng)
  return { check, damage: Math.max(1, total) }
}

export function playerAttack(character, enemy, rng, { penalty = 0, weapon = 0 } = {}) {
  // 힘으로 내리치거나 지혜로 약점을 노린다.
  const power = Math.max(character.stats.might, character.stats.wits)
  return strike(power - penalty, enemy.defense, PLAYER_DAMAGE, power + weapon, rng)
}

export function enemyAttack(enemy, character, rng, armor = 0) {
  return strike(enemy.attack, 10 + character.stats.agility + armor, enemy.damage, 0, rng)
}
