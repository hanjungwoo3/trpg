import { describe, expect, test } from 'vitest'
import { act, actByFate, FATE_COST, getActions, newGame } from '../src/engine/game.js'
import { createAlly } from '../src/rules/allies.js'
import { createCharacter } from '../src/rules/character.js'
import { chain, coins, dice, seeded } from './helpers.js'

const rat = { name: '쥐', face: 'r', text: '찍', hp: 20, defense: 10, skills: [{ name: '갉기', base: 4, coin: 2, coins: 1 }], xp: 2, flee: 10 }
const scenario = {
  id: 'v', title: 'v', start: 'maze', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' }, bread: { name: '빵', food: 30 }, feast: { name: '잔칫상', food: 60 } },
  monsters: { rat, king: { ...rat, name: '왕', flee: undefined } },
  scenes: {
    maze: { text: 'm', dungeon: { floors: [
      { name: '층', text: 't', size: 2, monsters: ['rat'], monsterCount: 0, chests: [], flavor: ['f'], guardian: 'king' },
      { name: '끝', text: 't', size: 2, monsters: ['rat'], monsterCount: 0, chests: [], flavor: ['f'], guardian: 'king' }], win: { next: 'won' } } },
    won: { text: 'w', ending: '승리' }, dead: { text: 'd', ending: '패배' },
  },
}
/** 0-1이 이어진 2×2 층의 0에 서 있다. 능력치가 모두 2라서 2d6에 +1이 붙는다. */
function start({ contents = [null, null, null, null], stairs = 3, items = [], alignment, job } = {}) {
  const state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 }, alignment, job }), undefined, seeded(1))
  state.character.items = items
  Object.assign(state.dungeon, { cells: [0b0010, 0b1000, 0, 0], contents, stairs, position: 0, previous: 0, facing: 1, visited: [0] })
  return state
}
const fight = options => act(scenario, start({ contents: [null, { monster: 'rat' }, null, null], ...options }), 'move:right', () => 0.99)
const ids = state => getActions(scenario, state).map(action => action.id)
const FULL = [6, 6, 6, 5], PARTIAL = [6, 3, 6, 4], MISS = [6, 1, 6, 2]

describe('마지막 숨', () => {
  /** 체력 1로 싸우다 물약을 써서 반드시 한 대 맞는다. 물약의 1과 적의 공격이 앞면이다. */
  const fall = (...rolls) => {
    const state = fight({ items: ['potion'] })
    state.character.hp = 1
    return act(scenario, state, 'use:potion', chain(2, dice(4, 1, 2, 1), dice(...rolls)))
  }
  test('10 이상이면 싸움터에서 다시 일어나고, 두 번째는 없다', () => {
    const state = fall(6, 6, 6, 5)
    expect(state).toMatchObject({ ended: false, lastBreath: 'used', character: { hp: 15 }, combat: { name: '쥐' } })
    state.character.hp = 1
    state.character.items = ['potion']
    expect(act(scenario, state, 'use:potion', dice(4, 1, 2, 1)).sceneId).toBe('dead')
  })
  test('7~9는 거래를 고르고, 6 이하는 끝이다', () => {
    const state = fall(6, 4, 6, 4)
    expect(ids(state)).toEqual(['bargain:accept', 'bargain:refuse'])
    expect(act(scenario, state, 'bargain:accept', () => 0)).toMatchObject({ character: { hp: 11, maxHp: 22 }, debilities: ['might'], combat: { name: '쥐' } })
    expect(act(scenario, state, 'bargain:refuse', () => 0).sceneId).toBe('dead')
    expect(fall(6, 1, 6, 2).sceneId).toBe('dead')
  })
})

describe('야영', () => {
  test('가장 작은 음식으로 체력 절반과 쇠약이 낫고, 층마다 한 번이다', () => {
    const state = start({ items: ['feast', 'bread'] })
    Object.assign(state, { food: 50, debilities: ['wits'] })
    state.character.hp = 5
    const next = act(scenario, state, 'camp', dice(...FULL))
    expect(next).toMatchObject({ character: { hp: 20, items: ['feast'] }, food: 80, debilities: [], forward: 1 })
    next.character.hp = 5
    expect(ids(next)).not.toContain('camp')
    expect(ids(start())).not.toContain('camp')
  })
  test('불침번에 실패하면 습격당한다', () => {
    const state = start({ items: ['bread'] })
    state.character.hp = 5
    expect(act(scenario, state, 'camp', chain(2, dice(...MISS), () => 0))).toMatchObject({ xp: 1, combat: { name: '쥐' } })
  })
})

test('살펴보면 지도가 드러나고, 다음 판정 보너스는 한 번만 붙는다', () => {
  const state = act(scenario, start({ contents: [{ chest: 'potion' }, null, null, null], alignment: 'neutral' }), 'survey', dice(...FULL))
  expect(state).toMatchObject({ forward: 1, xp: 3, dungeon: { known: [0, 3], surveyed: true } })
  expect(getActions(scenario, state)[0].label).toContain('지혜 +2')
  expect(act(scenario, state, 'open', dice(...FULL)).forward).toBe(0)
})

describe('협상', () => {
  test('온전히 성공하면 경험치를 받고, 대가가 있으면 돌려보내기만 한다', () => {
    const state = fight({ items: ['bread'], alignment: 'good' })
    expect(act(scenario, state, 'parley', dice(...FULL))).toMatchObject({ combat: null, xp: 5, character: { items: [] } })
    expect(act(scenario, state, 'parley', dice(...PARTIAL))).toMatchObject({ combat: null, xp: 3 })
  })
  test('실패하면 음식만 잃고 맞으며, 다시 할 수 없다. 보스에게는 통하지 않는다', () => {
    const state = act(scenario, fight({ items: ['bread', 'bread'] }), 'parley', chain(2, dice(...MISS), () => 0))
    expect(state.character).toMatchObject({ hp: 24, items: ['bread'] })
    expect(ids(state)).not.toContain('parley')
    const boss = act(scenario, start({ contents: [null, { monster: 'king' }, null, null], stairs: 1, items: ['bread'] }), 'move:right', () => 0.99)
    expect(ids(boss)).not.toContain('parley')
  })
})

test('방어는 결과에 따라 피해를 줄이고, 온전히 성공하면 되받아친다', () => {
  const state = fight() // 적의 한 대는 앞면이면 4 + 2 = 6
  expect(act(scenario, state, 'defend', chain(2, dice(...FULL), () => 0))).toMatchObject({ character: { hp: 28 }, combat: { hp: 17 }, sanity: 10 })
  expect(act(scenario, state, 'defend', chain(2, dice(...PARTIAL), () => 0))).toMatchObject({ character: { hp: 27 }, combat: { hp: 20 } })
  expect(act(scenario, state, 'defend', chain(2, dice(...MISS), () => 0)).character.hp).toBe(24)
})

test('동료는 1만 모자란 판정을 돕고, 대가가 있으면 다친다', () => {
  const state = start()
  state.ally = createAlly({ name: '루나', job: 'mage' })
  const near = [6, 2, 6, 3] // 5 + 1 = 6
  expect(act(scenario, state, 'survey', dice(...near, ...FULL)).dungeon.known).toEqual([3])
  expect(act(scenario, state, 'survey', dice(...near, ...PARTIAL, 4, 2)).ally.hp).toBe(20)
  expect(act(scenario, state, 'survey', chain(4, dice(...near, ...MISS), () => 0)).xp).toBe(1)
})

test('쇠약하면 능력치가 1 낮게 쓰이고, 도적은 상자를 민첩으로 연다', () => {
  const state = start({ contents: [{ chest: 'potion' }, null, null, null], job: 'rogue' })
  state.debilities = ['agility']
  expect(getActions(scenario, state).find(({ id }) => id === 'open').label).toContain('민첩 +0')
})

test('혼돈 성향은 운명의 주사위로 경험치를 받고, 층마다 한 번뿐이다', () => {
  const state = start({ alignment: 'chaotic' })
  state.fateCharge = FATE_COST
  const next = actByFate(scenario, state, () => 0)
  expect(next.xp).toBe(3)
  expect(actByFate(scenario, { ...next, fateCharge: FATE_COST }, () => 0).xp).toBe(3)
})

test('보스를 이기면 층을 돌아보며 경험치를 받고 동료와의 유대가 깊어진다', () => {
  const state = act(scenario, start({ contents: [null, { monster: 'king' }, null, null], stairs: 1 }), 'move:right', () => 0.99)
  state.ally = createAlly({ name: '루나', job: 'mage' })
  state.combat.hp = 1
  state.dungeon.looted = true
  const next = act(scenario, state, 'skill:slash', chain(5, coins('HHTHH'), () => 0))
  expect(next).toMatchObject({ combat: null, xp: 4, ally: { bond: 2 } })
})
