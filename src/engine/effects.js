import { rollDice } from '../rules/dice.js'
import { offerRelics } from '../rules/relics.js'
import { findGear, gainGear } from './gear.js'
import { gainRelic, gainXp } from './rewards.js'
import { addItem, addLog, eat, gainFate, heal, hurt, removeItem, weaken } from './state.js'

/** 유물을 모두 모았을 때 대신 받는 경험치. */
const SPARE_RELIC_XP = 5

const EFFECTS = {
  damage: (scenario, state, notation, rng) => hurt(state, rollDice(notation, rng)),
  maxHp: (scenario, state, amount) => {
    state.character.maxHp += amount
    addLog(state, 'gift', `최대 체력 +${amount}`)
    heal(state, amount)
  },
  heal: (scenario, state, notation, rng) => heal(state, rollDice(notation, rng)),
  food: (scenario, state, amount) => eat(state, amount),
  removeItem: (scenario, state, id) => removeItem(state, id),
  addItem: (scenario, state, id) => (scenario.items[id].slot ? gainGear : addItem)(scenario, state, id),
  gear: (scenario, state, _, rng) => findGear(scenario, state, rng),
  relic: (scenario, state, _, rng) => {
    const [id] = offerRelics(state.relics, 1, rng)
    if (id) gainRelic(state, id, rng)
    else gainXp(state, SPARE_RELIC_XP, rng)
  },
  fate: (scenario, state, points) => gainFate(state, points),
  curse: (scenario, state, curse) => {
    state.curse = { ...curse }
    addLog(state, 'gift bad', `불운: 다음 판정 ${curse.checks}번 동안 -${curse.penalty}`)
  },
  debility: (scenario, state, key) => weaken(state, key),
  xp: (scenario, state, amount, rng) => gainXp(state, amount, rng),
  setFlag: (scenario, state, flag) => {
    if (!state.flags.includes(flag)) state.flags.push(flag)
  },
}

export const EFFECT_KEYS = Object.keys(EFFECTS)

/** 결과에 적힌 효과를 준다. 순서는 EFFECTS에 적힌 대로이고, 체력이 0이 되면 멈춘다. */
export function applyEffects(scenario, state, effects = [], rng) {
  for (const effect of effects)
    for (const key of EFFECT_KEYS) {
      if (effect[key] === undefined) continue
      EFFECTS[key](scenario, state, effect[key], rng)
      if (state.character.hp <= 0) return
    }
}
