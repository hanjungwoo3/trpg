import { expect, test } from 'vitest'
import { act, getActions, newGame } from '../src/engine/game.js'
import { DANGER_PACE } from '../src/engine/master.js'
import { createCharacter } from '../src/rules/character.js'
import { findScenario } from '../src/scenarios/index.js'
import { validateScenario } from '../src/scenarios/validate.js'
import { dice, seeded } from './helpers.js'

const rat = { name: '쥐', face: 'r', text: '찍', hp: 20, defense: 10, skills: [{ name: '갉기', base: 3, coin: 2, coins: 1 }], xp: 1, flee: 10 }
const scenario = {
  id: 'm', title: 'm', start: 'maze', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' } },
  monsters: { rat, king: { ...rat, name: '왕', hp: 40 } },
  stories: { tale: {
    name: '사연', intro: '옛날에', danger: '위험', guardians: { king: '왕이 왔다' }, events: ['own'],
    steps: [{ text: '하나', effects: [{ bossHp: 25 }] }, { text: '둘', effects: [{ sanity: -10 }] }], victory: '제때', late: '늦음',
  } },
  events: {
    own: { name: '배경 사건', face: 'o', text: 'o', options: [{ label: 'o', stat: 'wits', full: { text: 'f' }, partial: { text: 'p' }, miss: { text: 'm' } }] },
    room: { name: '방', face: 'x', text: 'x', options: [
      { label: '밀기', stat: 'might',
        full: { text: '성공', effects: [{ delay: 10, reveal: true }] },
        partial: { text: '대가', choose: [{ label: '피', text: '아야', effects: [{ damage: '1d6', maxHp: 5 }] }, { label: '시간', text: '느긋', effects: [{ hasten: DANGER_PACE }] }] },
        miss: { text: '실패', effects: [{ fight: 'rat' }] } },
      { label: '바치기', item: 'potion', done: { text: '꿀꺽', effects: [{ removeItem: 'potion', relic: true }] } },
    ] },
  },
  scenes: {
    maze: { text: 'm', dungeon: { floors: [{ name: '층', text: 't', size: 3, monsters: ['rat'], monsterCount: 1, eventCount: 1, chests: ['potion'], flavor: ['f'], guardian: 'king' }], win: { next: 'won' } } },
    won: { text: 'w', ending: '승리' },
    dead: { text: 'd', ending: '패배' },
  },
}
/** 0-1 이 이어진 2×2 층. 0에 서 있고 그 칸에 content가 있다. */
function start({ content = { event: 'room' }, next = null, stairs = 3, items = [] } = {}) {
  const state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(1))
  state.character.items = items
  Object.assign(state.dungeon, { pending: [], size: 2, cells: [0b0010, 0b1000, 0, 0], contents: [content, next, { chest: 'potion' }, null], stairs, position: 0, previous: 1, facing: 1, visited: [0] })
  return state
}
const ids = state => getActions(scenario, state).map(action => action.id)
const zero = () => 0

test('시작할 때 배경을 고르고, 층마다 배경의 사건과 공용 사건을 놓는다', () => {
  const state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(1))
  expect(state.story).toMatchObject({ id: 'tale', clock: 0, stage: 0 })
  expect(state.dungeon.contents.flatMap(content => content?.event ?? []).sort()).toEqual(['own', 'room'])
})

test('10 이상이면 온전한 효과를 받고 사건이 사라진다', () => {
  const state = act(scenario, start(), 'event:0', dice(6, 5, 6, 4)) // 힘 2 → +1
  expect(state.story.clock).toBe(-10)
  expect(state.dungeon).toMatchObject({ known: [2, 3], contents: [null, null, { chest: 'potion' }, null] })
  expect(ids(state)).toEqual(['move:right', 'survey'])
})

test('7~9는 대가를 고를 때까지 다른 일을 할 수 없다', () => {
  const state = act(scenario, start(), 'event:0', dice(6, 3, 6, 4))
  expect(ids(state)).toEqual(['choose:0', 'choose:1'])
  const paid = act(scenario, state, 'choose:0', dice(6, 4))
  expect(paid.character).toMatchObject({ hp: 31, maxHp: 35 })
  expect(ids(paid)).toEqual(['move:right', 'survey'])
  expect(act(scenario, state, 'choose:1', zero).story).toMatchObject({ stage: 1, bossHp: 25 })
})

test('6 이하는 위험이 닥치고 경험치 1을 얻는다', () => {
  const state = act(scenario, start(), 'event:0', dice(6, 1, 6, 2))
  expect(state).toMatchObject({ xp: 1, combat: { name: '쥐' } })
  expect(state.dungeon.contents[0]).toEqual({ monster: 'rat' })
  expect(act(scenario, state, 'flee', dice(20, 15)).dungeon.contents[0]).toEqual({ monster: 'rat', hp: 20 })
})

test('운명점이 있으면 실패한 판정을 한 번 다시 굴린다', () => {
  const state = act(scenario, { ...start(), fatePoints: 1 }, 'event:0', dice(6, 1, 6, 1, 6, 6, 6, 6))
  expect(state).toMatchObject({ fatePoints: 0, xp: 0, combat: null })
})

test('아이템이 필요한 행동은 갖고 있을 때만 나온다', () => {
  expect(ids(start())).not.toContain('event:1')
  const state = act(scenario, start({ items: ['potion'] }), 'event:1', zero)
  expect(state.character.items).toEqual([])
  expect(state.relics).toHaveLength(1)
})

test('사건에서 쓰러지면 모험이 끝난다', () => {
  const state = act(scenario, start(), 'event:0', dice(6, 3, 6, 4))
  state.character.hp = 1
  expect(act(scenario, state, 'choose:0', dice(6, 4, 6, 1, 6, 1))).toMatchObject({ sceneId: 'dead', ended: true })
})

test('움직이다 보면 위험이 다가오고 보스가 강해진다', () => {
  const ready = start({ content: null, next: { monster: 'king' }, stairs: 1 })
  ready.story.clock = DANGER_PACE - 1
  const state = act(scenario, ready, 'move:right', zero)
  expect(state.story).toMatchObject({ clock: 0, stage: 1 })
  expect(state.combat).toMatchObject({ hp: 50, maxHp: 50 })
  expect(state.log.map(entry => entry.text)).toContain('왕이 왔다')
})

test.each([[1, '제때'], [2, '늦음']])('위험이 %i단계일 때 이기면 뒷이야기는 "%s"', (stage, text) => {
  const ready = start({ content: null, next: { monster: 'king', hp: 1 }, stairs: 1 })
  ready.story.stage = stage
  let state = act(scenario, ready, 'move:right', zero)
  state = act(scenario, state, 'skill:slash', zero)
  while (!state.ended) state = act(scenario, state, 'skill:jab', zero)
  expect(state.sceneId).toBe('won')
  expect(state.log.map(entry => entry.text)).toContain(text)
})

test('검증기는 사건의 오타를 찾는다', () => {
  expect(validateScenario(scenario)).toEqual([])
  const broken = structuredClone(scenario)
  broken.events.room.options[0].full.effects = [{ delya: 1 }]
  broken.events.room.options[0].miss.effects = [{ fight: 'nobody' }]
  broken.stories.tale.events = ['nowhere']
  expect(validateScenario(broken)).toHaveLength(3)
})

/** 실제 시나리오의 모든 결과를 한 번씩 적용해 본다. */
test('실제 사건의 모든 결과가 오류 없이 적용된다', () => {
  const real = findScenario('dungeon')
  const faces = { full: [6, 6], partial: [3, 4], miss: [1, 1] }
  let checked = 0
  for (const [id, { options }] of Object.entries(real.events))
    options.forEach((option, i) => {
      for (const tier of option.stat ? Object.keys(faces) : ['done']) {
        const base = newGame(real, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(3))
        base.character.items = ['potion']
        base.dungeon.contents[base.dungeon.position] = { event: id }
        const rest = seeded(checked)
        const queue = option.stat ? faces[tier].map(face => (face - 0.5) / 6) : []
        const state = act(real, base, `event:${i}`, () => queue.shift() ?? rest())
        for (const { id: next } of getActions(real, state).filter(action => action.id.startsWith('choose:'))) act(real, state, next, rest)
        checked++
      }
    })
  expect(checked).toBeGreaterThan(100)
})
