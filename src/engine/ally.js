import { josa } from '../josa.js'
import { ALLIES, allyMaxHp } from '../rules/allies.js'
import { rollDie } from '../rules/dice.js'
import { matchup, scaled } from '../rules/elements.js'
import { levelPower } from '../rules/skills.js'
import { addLog, changeSanity, heal } from './state.js'

/** 동료(state.ally)의 자동 행동. 동료가 없으면 아무 일도 하지 않고 난수도 쓰지 않는다. */

export const isAllyUp = state => state.ally?.hp > 0

/** 동료의 한 턴. wound(적, 피해)로 때리고, 치료가 급하면 때리는 대신 치료한다. */
export function allyTurn(state, wound, rng) {
  if (!isAllyUp(state)) return
  const { ally, character } = state
  const { heals, hits, base, coin, moves, venom, cheer } = ALLIES[ally.job]
  if (cheer) {
    addLog(state, 'text', `동료 ${ally.name}의 노래에 힘이 난다.`)
    changeSanity(state, cheer)
  }
  if (heals) {
    const amount = heals + levelPower(state.level) * 2
    if (character.hp <= character.maxHp / 2) {
      addLog(state, 'gift', `동료 ${josa(ally.name, '이', '가')} 당신을 치료한다.`)
      return heal(state, amount)
    }
    if (ally.hp <= ally.maxHp / 2) {
      ally.hp = Math.min(ally.maxHp, ally.hp + amount)
      return addLog(state, 'gift', `동료 ${josa(ally.name, '이', '가')} 스스로를 치료한다. (${ally.hp}/${ally.maxHp})`)
    }
  }
  for (let i = 0; i < hits; i++) {
    const units = [state.combat, ...state.combat.others].filter(unit => unit.hp > 0)
    if (!units.length) return
    // 치료가 되거나 통하지 않는 공격은 하지 않는다.
    const plans = units.flatMap(unit => moves.map(move => ({ unit, move, effect: matchup(move.attack, unit) }))).filter(({ effect }) => !effect.heals && effect.scale > 0)
    if (!plans.length) return addLog(state, 'text', `동료 ${josa(ally.name, '이', '가')} 덤벼 보지만 공격이 통하지 않는다.`)
    const { unit, move, effect } = plans.reduce((best, plan) => (plan.effect.scale > best.effect.scale ? plan : best))
    const heads = rollDie(2, rng) === 1
    const damage = scaled(base + levelPower(state.level) + (heads ? coin : 0), effect.scale)
    const name = `동료 ${ally.name}의 ${move.name}`
    addLog(state, 'roll', `${name}: ${heads ? '●' : '○'}${damage} → 피해 ${damage}${effect.note ? ` · ${effect.note}` : ''}`,
      { kind: 'strike', stage: true, success: true, name, hits: [{ heads, damage }], damage, note: effect.note })
    wound(unit, damage)
    if (venom && unit.hp > 0) unit.poison += venom
  }
}

/** 조련사의 애완동물(state.pet). 동료와 달리 다치지 않고, 턴마다 통하는 적 하나를 문다. */
export function petTurn(state, wound, rng) {
  const { pet, combat } = state
  if (!pet) return
  const prey = [combat, ...combat.others].map(unit => ({ unit, effect: matchup({ pierce: 100 }, unit) })).find(({ unit, effect }) => unit.hp > 0 && effect.scale > 0)
  if (!prey) return
  addLog(state, 'text', `${josa(pet.name, '이', '가')} 달려들어 문다!`)
  wound(prey.unit, scaled(rollDie(4, rng) + pet.bonus + levelPower(state.level), prey.effect.scale))
}

export function hurtAlly(state, amount) {
  const { ally } = state
  ally.hp = Math.max(0, ally.hp - amount)
  addLog(state, 'system', `${ally.name} 체력 -${amount} (${ally.hp}/${ally.maxHp})`)
  if (ally.hp === 0) addLog(state, 'danger', `${josa(ally.name, '이', '가')} 쓰러졌다! 싸움이 끝나면 일어날 것이다.`)
}

/** 쓰러진 동료는 치료할 수 없다. */
export function healAlly(state, amount) {
  if (!isAllyUp(state)) return
  const { ally } = state
  ally.hp = Math.min(ally.maxHp, ally.hp + amount)
  addLog(state, 'system', `${ally.name} 체력 회복 (${ally.hp}/${ally.maxHp})`)
}

/** 전투가 끝나면 최대 체력의 절반만큼 회복하고 일어난다. */
export function restAlly(state) {
  const { ally } = state
  if (!ally) return
  if (ally.hp === 0) addLog(state, 'text', `${josa(ally.name, '이', '가')} 먼지를 털고 일어난다.`)
  ally.hp = Math.min(ally.maxHp, ally.hp + Math.ceil(ally.maxHp / 2))
}

export function growAlly(state) {
  if (!state.ally) return
  const { ally } = state
  const maxHp = allyMaxHp(ally.job, state.level)
  ally.hp += maxHp - ally.maxHp
  ally.maxHp = maxHp
}
