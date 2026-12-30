import { josa } from '../josa.js'
import { SLOTS, blockRate, describeGear } from '../rules/gear.js'
import { FORGE_STEP } from '../rules/fortune.js'
import { addLog } from './state.js'

/** 방어구 하나. 길흉으로 달라진 방어력(state.forge, 아이템 id → %)을 더한다. 없는 id면 undefined. */
function gearOf(scenario, { forge }, id) {
  const item = scenario.items[id]
  return item && { ...item, defense: Math.max(0, item.defense + (forge[id] ?? 0)), name: item.name + (forge[id] ? ` ${forge[id] > 0 ? '+' : ''}${forge[id]}` : '') }
}

/** 입은 방어구(state.gear, 부위 → 아이템 id). 소지품(character.items)에는 넣지 않는다. */
export const wornGear = (scenario, state) => Object.fromEntries(Object.keys(SLOTS).map(slot => [slot, gearOf(scenario, state, state.gear[slot])]))

/** 적의 기술이 count번 때릴 때 때리는 부위. aim을 차례로 돌아가며 때리고, 광역(area)이면 부위 없이 온몸에 맞는다. */
export const hitParts = ({ aim = ['body'], area }, count) => Array.from({ length: count }, (_, i) => (area ? undefined : aim[i % aim.length]))

/** 적의 기술을 모두 맞을 때 방어구가 평균으로 막는 비율(%). */
export function guardRate(scenario, state, skill) {
  const worn = wornGear(scenario, state)
  const parts = hitParts(skill, skill.coins)
  return Math.round(parts.reduce((sum, part) => sum + blockRate(worn, skill.attack, part), 0) / parts.length)
}

export function wearGear(scenario, state, id) {
  const item = gearOf(scenario, state, id)
  state.gear[item.slot] = id
  addLog(state, 'gift', `착용: ${item.name} (${SLOTS[item.slot]} · ${describeGear(item)})`)
}

/** 빈 부위면 바로 입고, 이미 입고 있으면 갈아입을지 고르게 한다. */
export function gainGear(scenario, state, id) {
  delete state.forge[id]
  if (state.luck) {
    state.forge[id] = state.luck * FORGE_STEP
    state.luck = 0
  }
  const { name, slot } = gearOf(scenario, state, id)
  addLog(state, 'system', `획득: ${name}`)
  if (state.gear[slot]) state.rewards.push({ kind: 'gear', id })
  else wearGear(scenario, state, id)
}

/** 이 층의 방어구(floor.gear) 가운데 입고 있지 않은 것 하나를 얻는다. */
export function findGear(scenario, state, rng) {
  const pool = scenario.scenes[state.sceneId].dungeon.floors[state.dungeon.floor].gear ?? []
  const fresh = pool.filter(id => !Object.values(state.gear).includes(id))
  if (fresh.length) gainGear(scenario, state, fresh[Math.floor(rng() * fresh.length)])
}

export function gearActions(scenario, state) {
  const [{ id }] = state.rewards
  const item = gearOf(scenario, state, id)
  const worn = gearOf(scenario, state, state.gear[item.slot])
  return [
    { id: `gear:${id}`, label: `${josa(item.name, '으로', '로')} 갈아입는다 [${SLOTS[item.slot]} · ${describeGear(item)}]` },
    { id: 'gear:none', label: `지금 것을 그대로 입는다: ${worn.name} [${describeGear(worn)}]` },
  ]
}
