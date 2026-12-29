import { describe, expect, test } from 'vitest'
import { act, getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { scenarios } from '../src/scenarios/index.js'
import { validateScenario } from '../src/scenarios/validate.js'
import { seeded } from './helpers.js'

describe.each(scenarios)('시나리오 $id', scenario => {
  test('연결과 참조가 올바르다', () => expect(validateScenario(scenario)).toEqual([]))

  test('무작위로 플레이해도 항상 끝나고, 모든 결말이 나온다', () => {
    const endings = {}
    for (let seed = 0; seed < 2000; seed++) {
      const rng = seeded(seed)
      let state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }))
      for (let turn = 0; !state.ended; turn++) {
        if (turn > 500) throw new Error(`seed ${seed}: 끝나지 않음 (${state.sceneId})`)
        const actions = getActions(scenario, state)
        state = act(scenario, state, actions[Math.floor(rng() * actions.length)].id, rng)
      }
      endings[state.sceneId] = (endings[state.sceneId] ?? 0) + 1
    }
    const all = Object.keys(scenario.scenes).filter(id => scenario.scenes[id].ending)
    expect(Object.keys(endings).sort()).toEqual(all.sort())
  })
})

test('검증기는 끊어진 연결을 찾는다', () => {
  const broken = { start: 'a', deathScene: 'd', items: {}, scenes: {
    a: { text: 'a', choices: [{ label: 'x', next: 'nope', effects: [{ addItem: 'ghost' }] }] },
    d: { text: 'd', ending: 'd' },
    lost: { text: 'l', ending: 'l' },
  } }
  expect(validateScenario(broken)).toHaveLength(3)
})
