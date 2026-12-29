import { expect, test } from 'vitest'
import { act, getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { distances, generateMaze, isOpen, neighbor } from '../src/rules/maze.js'
import { chain, coins, dice, seeded } from './helpers.js'

const monster = { name: '쥐', face: '(rat)', text: '찍', hp: 12, defense: 10, skills: [{ name: '갉기', base: 3, coin: 2, coins: 1 }], xp: 6, flee: 10 }
const floor = { name: '층', text: 't', size: 2, monsters: ['rat'], monsterCount: 0, chests: [], flavor: ['f'] }
const scenario = {
  id: 'd', title: 'd', start: 'maze', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' }, sword: { name: '검', weapon: 2 }, shield: { name: '방패', armor: 2 } },
  monsters: { rat: monster },
  scenes: {
    maze: { text: 'm', dungeon: { floors: [floor, { ...floor, guardian: 'rat' }], win: { next: 'won' } } },
    won: { text: 'w', ending: '승리' },
    dead: { text: 'd', ending: '패배' },
  },
}
/**
 * 0 1   0-1, 0-2 가 이어진 2×2 층. 0에서 북쪽을 보고 시작한다.
 * 2 3   1-3 도 이어져 있어 2는 막다른 골목이다.
 */
function start({ contents = [null, null, null, null], stairs = 3, floorIndex = 0, items = [] } = {}) {
  const state = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(1))
  state.character.items = items
  state.dungeon = { floor: floorIndex, size: 2, cells: [0b0110, 0b1100, 0b0001, 0b0001], contents, stairs, position: 0, previous: 0, facing: 0, visited: [0] }
  return state
}
const ids = state => getActions(scenario, state).map(action => action.id)
const zero = () => 0

test('미로는 모든 칸이 이어지고 벽이 양쪽에서 같다', () => {
  for (let seed = 0; seed < 50; seed++) {
    const cells = generateMaze(5, seeded(seed))
    expect(Math.max(...distances(5, cells, 0))).toBeLessThan(Infinity)
    cells.forEach((_, index) => {
      for (let dir = 0; dir < 4; dir++)
        if (isOpen(cells, index, dir)) expect(isOpen(cells, neighbor(5, index, dir), (dir + 2) % 4)).toBe(true)
    })
  }
})

test('바라보는 방향과 상관없이 지도의 위아래 좌우로 움직인다', () => {
  let state = start()
  expect(ids(state)).toEqual(['move:right', 'move:down'])
  state = act(scenario, state, 'move:right', zero)
  expect(state.dungeon).toMatchObject({ position: 1, facing: 1, visited: [0, 1] })
  expect(ids(state)).toEqual(['move:left', 'move:down'])
  expect(act(scenario, state, 'move:down', zero).dungeon).toMatchObject({ position: 3, facing: 2 })
})

test('막다른 골목과 벽을 알려 준다', () => {
  expect(act(scenario, start(), 'move:right', zero).log.at(-1).text).toBe('길: 왼쪽, 아래 · 벽: 위, 오른쪽')
  expect(act(scenario, start(), 'move:down', zero).log.at(-1).text).toBe('막다른 골목이다. 길은 위뿐이다.')
})

test('몬스터를 이기면 경험치를 얻고, 레벨이 오르면 능력치를 고른다', () => {
  let state = act(scenario, start({ contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  expect(state.combat).toMatchObject({ name: '쥐', hp: 12 })
  state = act(scenario, state, 'skill:slash', chain(7, coins('HHT' + 'HH', 6, 1, 6, 1), seeded(1)))
  expect(state).toMatchObject({ combat: null, level: 2, rewards: [{ kind: 'stat' }, { kind: 'skill' }], character: { maxHp: 35 } })
  expect(state.dungeon.contents[1]).toBeNull()
  expect(ids(state)).toEqual(['level:might', 'level:agility', 'level:wits'])
  state = act(scenario, state, 'level:might')
  expect(state).toMatchObject({ rewards: [{ kind: 'skill' }], character: { maxHp: 37, stats: { might: 3 } } })
  expect(ids(state)).toHaveLength(4)
  expect(act(scenario, state, 'learn:none')).toMatchObject({ rewards: [], skills: ['jab', 'slash', 'gamble'] })
  const [first] = state.rewards[0].options
  expect(act(scenario, state, `learn:${first}`).skills).toContain(first)
})

test('도망치면 온 칸으로 돌아가고, 같은 몬스터가 깎인 체력으로 기다린다', () => {
  const fight = act(scenario, start({ contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  fight.combat.hp = 3
  const state = act(scenario, fight, 'flee', dice(20, 10))
  expect(state).toMatchObject({ combat: null, dungeon: { position: 0, facing: 3 } })
  expect(state.dungeon.contents[1]).toEqual({ monster: 'rat', hp: 3 })
  expect(act(scenario, state, 'move:right', zero).combat).toMatchObject({ name: '쥐', hp: 3, maxHp: 12 })
})

test('상자는 함정 판정을 하고 한 번만 열린다', () => {
  const at = () => act(scenario, start({ contents: [null, { chest: 'sword' }, null, null] }), 'move:right', zero)
  const good = act(scenario, at(), 'open', dice(20, 10))
  expect(good.character).toMatchObject({ hp: 30, items: ['sword'] })
  expect(ids(good)).not.toContain('open')
  expect(act(scenario, at(), 'open', dice(20, 9, 4, 3)).character).toMatchObject({ hp: 27, items: ['sword'] })
})

test('검은 피해를, 방패는 방어를 올린다', () => {
  const foe = { monster: 'rat' }
  const armed = act(scenario, start({ contents: [null, foe, null, null], items: ['sword', 'shield'] }), 'move:right', zero)
  // 2연타 (2 + d6(1) + 검 2) × 2 = 10, 추가 공격은 빗나감
  expect(act(scenario, armed, 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2)).combat.hp).toBe(2)
  // 합 패배, 적 공격 앞 5 - 방패 2 = 3
  expect(act(scenario, armed, 'skill:gamble', coins('TH' + 'H')).character.hp).toBe(27)
})

test('계단으로 다음 층에 가고, 마지막 층의 수호자를 이기면 승리한다', () => {
  const next = act(scenario, { ...start({ stairs: 0 }) }, 'descend', seeded(3))
  expect(next.dungeon.floor).toBe(1)
  expect(next.dungeon.contents[next.dungeon.stairs]).toEqual({ monster: 'rat' })
  const boss = act(scenario, start({ floorIndex: 1, stairs: 1, contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  expect(act(scenario, boss, 'skill:slash', coins('HHT' + 'HH', 6, 1, 6, 1))).toMatchObject({ sceneId: 'won', ended: true })
})

test('중간 층의 보스를 이기면 계단이 열리고 유물을 고른다', () => {
  const config = { ...scenario, scenes: { ...scenario.scenes, maze: { text: 'm', dungeon: { floors: [{ ...floor, guardian: 'rat' }, floor], win: { next: 'won' } } } } }
  let state = act(config, start({ stairs: 1, contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  state = act(config, state, 'skill:slash', chain(7, coins('HHT' + 'HH', 6, 1, 6, 1), seeded(1)))
  state = act(config, act(config, state, 'level:wits'), 'learn:none')
  const relics = ids(state)
  expect(relics).toHaveLength(3)
  state = act(config, state, relics[1])
  expect(state.relics).toEqual([relics[1].slice('relic:'.length)])
  expect(ids(state)).toContain('descend')
})

test('유물 상자에서는 유물이 나온다', () => {
  const at = act(scenario, start({ contents: [null, { chest: 'relic' }, null, null] }), 'move:right', zero)
  const state = act(scenario, at, 'open', chain(1, dice(20, 10), seeded(2)))
  expect(state.relics).toHaveLength(1)
  expect(state.character.items).toEqual([])
})

test('이미 가 본 길을 오가면 운명의 주사위 턴이 쌓이지 않는다', () => {
  let state = act(scenario, start(), 'move:right', zero)
  expect(state.fateCharge).toBe(1)
  state = act(scenario, state, 'move:left', zero)
  expect(state.fateCharge).toBe(1)
})
