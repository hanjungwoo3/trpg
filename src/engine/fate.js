import { rollDice, rollDie } from '../rules/dice.js'
import { fortuneOf } from '../rules/fortune.js'
import { STATS } from '../rules/character.js'
import { applyEffects } from './effects.js'
import { addLog, changeSanity, hurt } from './state.js'

/**
 * 운명의 주사위에 따라오는 길흉(던전에서만). 고른 행동에 어울리는 곳에 한 번 듣는다.
 * - 2d6 판정이 있는 행동: 그 판정에 luck을 더한다.
 * - 유물이나 방어구를 얻으면: 속성이나 방어력이 달라진다. 얻는 쪽(rewards.js, gear.js)이 state.luck을 읽고 0으로 비운다.
 * - 그 밖의 행동: 무언가를 찾거나 곤란한 일을 겪는다.
 * state.luck은 이 행동을 하는 동안에만 있다.
 */
const CHECKED = /^(open|survey|camp|event:)/

/** 길흉의 피해로는 쓰러지지 않는다. */
const scratch = (state, notation, rng) => {
  const damage = Math.min(state.character.hp - 1, rollDice(notation, rng))
  if (damage > 0) hurt(state, damage)
}
const effect = value => (scenario, state, rng) => applyEffects(scenario, state, [value], rng)

/** luck마다 일어날 수 있는 일. [글, 효과] */
const HAPPENINGS = {
  2: [
    ['떨어진 배낭에서 쓸 만한 장비를 찾았다!', effect({ gear: true })],
    ['누군가 숨겨 둔 물약을 찾았다!', effect({ addItem: 'potion' })],
    ['벽에 새겨진 옛 모험가의 비법을 읽었다!', effect({ xp: 3 })],
  ],
  1: [
    ['아직 먹을 만한 간식을 주웠다.', effect({ food: 15 })],
    ['맑은 샘물로 목을 축였다.', effect({ heal: '1d6+2' })],
    ['콧노래가 절로 나온다.', (scenario, state) => changeSanity(state, 12)],
  ],
  '-1': [
    ['튀어나온 돌부리에 걸려 넘어졌다.', (scenario, state, rng) => scratch(state, '1d4', rng)],
    ['등 뒤에서 누가 이름을 부른 것 같다.', (scenario, state) => changeSanity(state, -12)],
    ['간식 주머니에 구멍이 나 있었다.', (scenario, state) => {
      state.food = Math.max(1, state.food - 12)
      addLog(state, 'system', `배부름이 줄었다 (${state.food})`)
    }],
  ],
  '-2': [
    ['천장에서 돌이 우르르 쏟아졌다!', (scenario, state, rng) => scratch(state, '2d4+1', rng)],
    ['검은 고양이가 한숨을 쉬며 앞을 지나갔다.', effect({ curse: { penalty: 2, checks: 2 } })],
    ['이상한 가루를 들이마셨다!', (scenario, state, rng) => {
      const keys = Object.keys(STATS)
      applyEffects(scenario, state, [{ debility: keys[Math.floor(rng() * keys.length)] }], rng)
    }],
  ],
}

/** 행동하기 전에 길흉을 굴린다. */
export function castFortune(state, actionId, rng) {
  if (!state.dungeon) return
  const die = rollDie(6, rng)
  const { luck, name } = fortuneOf(die)
  const checked = CHECKED.test(actionId)
  addLog(state, 'roll', `길흉: d6(${die}) → ${name}${checked ? ` (이번 판정 ${luck > 0 ? '+' : ''}${luck})` : ''}`, { kind: 'die', die, fate: true, success: luck > 0, stage: true })
  state.luck = luck
  if (checked) state.forward += luck
}

/** 행동한 뒤에, 아직 쓰이지 않은 길흉을 일으킨다. */
export function settleFortune(scenario, state, actionId, rng) {
  const { luck } = state
  delete state.luck
  if (!luck || CHECKED.test(actionId) || state.ended || state.character.hp <= 0) return
  const list = HAPPENINGS[luck]
  const [text, happen] = list[Math.floor(rng() * list.length)]
  addLog(state, luck > 0 ? 'gift' : 'gift bad', `${actionId.startsWith('move:') ? '오는 길에 생긴 일: ' : ''}${text}`)
  happen(scenario, state, rng)
}
