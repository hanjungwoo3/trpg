import { expect, test } from 'vitest'
import { act, getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { findScenario, scenarios } from '../src/scenarios/index.js'
import { validateScenario } from '../src/scenarios/validate.js'
import { dungeonBot, seeded } from './helpers.js'

test.each(scenarios)('시나리오 $id: 연결과 참조가 올바르다', scenario => {
  expect(validateScenario(scenario)).toEqual([])
})

test('던전은 항상 끝나고, 웬만큼 하면 이기지만 질 수도 있다', () => {
  const scenario = findScenario('dungeon')
  const runs = 100
  let wins = 0
  for (let seed = 0; seed < runs; seed++) {
    const rng = seeded(seed)
    let state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 }, job: 'warrior' }), undefined, rng, { name: '루나', job: 'priest' })
    for (let turn = 0; !state.ended; turn++) {
      if (turn > 2000) throw new Error(`seed ${seed}: 끝나지 않음`)
      state = act(scenario, state, dungeonBot(getActions(scenario, state), state), rng)
      state.log = [] // 매 턴 복제되는 기록을 비워 빠르게 돌린다.
    }
    if (state.sceneId === 'champion') wins++
  }
  expect(wins / runs).toBeGreaterThan(0.5)
  expect(wins / runs).toBeLessThan(0.95)
})

test('검증기는 끊어진 연결을 찾는다', () => {
  const broken = { start: 'a', deathScene: 'd', items: {}, scenes: {
    a: { text: 'a', choices: [{ label: 'x', next: 'nope', effects: [{ addItem: 'ghost' }] }] },
    d: { text: 'd', ending: 'd' },
    lost: { text: 'l', ending: 'l' },
  } }
  expect(validateScenario(broken)).toHaveLength(3)
})
