import { expect, test } from 'vitest'
import { act, getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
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
