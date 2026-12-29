import { describe, expect, test } from 'vitest'
import { act, actByFate, FATE_COST, getActions, getFate, MAX_FATE_POINTS, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { GIFTS, randomGift } from '../src/rules/gifts.js'
import { dice } from './helpers.js'

const scenario = {
  id: 't', title: 't', start: 'a', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' }, key: { name: '열쇠' } },
  scenes: {
    a: { text: 'a', choices: [
      { label: '줍기', next: 'a', effects: [{ addItem: 'key' }, { addItem: 'potion' }] },
      { label: '열기', next: 'end', requires: { item: 'key' } },
      { label: '뛰기', check: { stat: 'agility', dc: 12, success: { next: 'fight' }, failure: { next: 'end', effects: [{ damage: '1d100' }] } } },
    ] },
    fight: { text: 'f', combat: { enemy: { name: '쥐', hp: 5, attack: 0, defense: 10, damage: '1d4' }, win: { next: 'end' }, flee: { dc: 10, next: 'a' } } },
    end: { text: 'e', ending: '끝' },
    dead: { text: 'd', ending: '사망' },
  },
}
const start = () => newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }))
const charged = () => ({ ...start(), fateCharge: FATE_COST })
const ids = state => getActions(scenario, state).map(a => a.id)
const fight = () => act(scenario, act(scenario, start(), 'choice:0'), 'choice:2', dice(20, 15))

test('조건이 맞아야 선택지가 보이고, id는 원래 순서를 유지한다', () => {
  const first = start()
  expect(ids(first)).toEqual(['choice:0', 'choice:2'])
  const next = act(scenario, first, 'choice:0')
  expect(ids(next)).toEqual(['choice:0', 'choice:1', 'choice:2'])
  expect(first.character.items).toEqual([])
})

test('보이지 않는 행동은 거부한다', () => expect(() => act(scenario, start(), 'choice:1')).toThrow())

test('판정 실패의 피해로 죽으면 사망 장면으로 간다', () => {
  const state = act(scenario, start(), 'choice:2', dice(20, 2, 100, 100))
  expect(state).toMatchObject({ sceneId: 'dead', ended: true, character: { hp: 0 } })
  expect(ids(state)).toEqual([])
})

test('적을 쓰러뜨리면 반격 없이 승리한다', () => {
  const state = act(scenario, fight(), 'attack', dice(20, 10, 6, 6))
  expect(state).toMatchObject({ sceneId: 'end', combat: null, character: { hp: 18 } })
})

test('빗나가면 적이 반격한다', () => {
  const state = act(scenario, fight(), 'attack', dice(20, 2, 20, 15, 4, 3))
  expect(state).toMatchObject({ combat: { hp: 5 }, character: { hp: 15 } })
})

test('물약은 소모되고 최대 체력을 넘지 않는다', () => {
  const state = act(scenario, fight(), 'use:potion', dice(4, 4, 20, 2))
  expect(state.character).toMatchObject({ hp: 18, items: ['key'] })
  expect(ids(state)).toEqual(['attack', 'flee'])
})

test('도주에 성공하면 전투를 벗어난다', () => {
  expect(act(scenario, fight(), 'flee', dice(20, 10))).toMatchObject({ sceneId: 'a', combat: null })
})

test('운명의 주사위는 보이는 선택지 중 나온 번호를 고른다', () => {
  const first = charged()
  expect(getFate(scenario, first)).toEqual({ sides: 2, charge: FATE_COST, ready: true })
  const state = actByFate(scenario, first, dice(2, 2, 20, 15))
  expect(state.sceneId).toBe('fight')
  expect(state.log).toContainEqual({ type: 'roll', text: '운명의 주사위: d2(2) → 2번 선택', roll: { die: 2, fate: true, mine: true } })
  expect(first.log).toHaveLength(1)
})

test('전투 중에는 운명의 주사위를 굴릴 수 없다', () => {
  const state = { ...fight(), fateCharge: FATE_COST }
  expect(getFate(scenario, state)).toBeNull()
  expect(() => actByFate(scenario, state)).toThrow()
})

test('운명점은 실패한 판정을 한 번만 다시 굴린다', () => {
  const state = actByFate(scenario, charged(), dice(2, 2, 20, 2, 20, 15))
  expect(state).toMatchObject({ sceneId: 'fight', fatePoints: 0 })
  const failed = act(scenario, { ...start(), fatePoints: 2 }, 'choice:2', dice(20, 2, 20, 3, 100, 1))
  expect(failed).toMatchObject({ sceneId: 'end', fatePoints: 1, character: { hp: 17 } })
})

test('운명점은 빗나간 공격에도 쓰이고, 성공하면 남는다', () => {
  const missed = act(scenario, { ...fight(), fatePoints: 1 }, 'attack', dice(20, 2, 20, 10, 6, 6))
  expect(missed).toMatchObject({ sceneId: 'end', fatePoints: 0 })
  const hit = act(scenario, { ...fight(), fatePoints: 1 }, 'attack', dice(20, 10, 6, 6))
  expect(hit).toMatchObject({ sceneId: 'end', fatePoints: 1 })
})

test('운명점은 최대치를 넘지 않는다', () => {
  let state = start()
  for (let i = 0; i < 5; i++) state = actByFate(scenario, { ...state, fateCharge: FATE_COST }, () => 0)
  expect(state.fatePoints).toBe(MAX_FATE_POINTS)
})

test('운명의 주사위는 직접 행동해 턴을 모아야 쓸 수 있고, 쓰면 비워진다', () => {
  let state = start()
  for (let i = 0; i < FATE_COST; i++) {
    expect(getFate(scenario, state).ready).toBe(false)
    expect(() => actByFate(scenario, state)).toThrow()
    state = act(scenario, state, 'choice:0')
  }
  state = act(scenario, state, 'choice:0')
  expect(state.fateCharge).toBe(FATE_COST)
  expect(actByFate(scenario, state, () => 0).fateCharge).toBe(0)
})

describe('선물', () => {
  const { character } = start()
  const open = name => {
    const index = GIFTS.findIndex(gift => gift.name === name)
    return newGame(scenario, character, randomGift(character.stats, dice(GIFTS.length, index + 1, 3, 1)))
  }

  test('좋은 선물', () => {
    expect(open('행운의 동전').fatePoints).toBe(1)
    expect(open('튼튼한 부적').character).toMatchObject({ hp: 21, maxHp: 21 })
    expect(open('별빛 물약').character).toMatchObject({ stats: { might: 3 }, hp: 20, maxHp: 20 })
    expect(open('빠른 모래시계').fateCharge).toBe(FATE_COST)
  })

  test('나쁜 선물', () => {
    expect(open('구멍 난 신발').character).toMatchObject({ hp: 15, maxHp: 15 })
    const state = open('김빠진 물약')
    expect(state.character).toMatchObject({ stats: { might: 1 }, hp: 16, maxHp: 16 })
    expect(state.log.at(-1)).toEqual({ type: 'gift bad', text: '주사위의 심술: 김빠진 물약 (힘 -1)' })
    expect(character.stats.might).toBe(2)
  })

  test('저주는 정해진 횟수의 내 판정에만 벌점을 준다', () => {
    let state = open('검은 고양이의 하품')
    state = act(scenario, state, 'choice:2', dice(20, 12))
    expect(state).toMatchObject({ sceneId: 'fight', curse: { checks: 2 } })
    state = act(scenario, { ...state, curse: { checks: 1, penalty: 2 } }, 'attack', dice(20, 9, 20, 2))
    expect(state).toMatchObject({ combat: { hp: 5 }, curse: null })
    expect(act(scenario, state, 'attack', dice(20, 9, 6, 6)).sceneId).toBe('end')
  })

  test('바꿀 수 있는 능력치만 바꾼다', () => {
    const at = name => GIFTS.findIndex(gift => gift.name === name) + 1
    const stats = { might: 4, agility: 2, wits: 0 }
    expect(randomGift(stats, dice(GIFTS.length, at('별빛 물약'), 2, 1)).stats).toEqual({ agility: 1 })
    expect(randomGift(stats, dice(GIFTS.length, at('김빠진 물약'), 2, 2)).stats).toEqual({ agility: -1 })
  })
})
