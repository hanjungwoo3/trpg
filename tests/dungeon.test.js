import { describe, expect, test } from 'vitest'
import { act, actByFate, FATE_COST, getActions, newGame } from '../src/engine/game.js'
import { createAlly } from '../src/rules/allies.js'
import { createCharacter } from '../src/rules/character.js'
import { perkPower } from '../src/engine/state.js'
import { AFFIXES } from '../src/rules/fortune.js'
import { JOBS } from '../src/rules/jobs.js'
import { distances, generateMaze, isOpen, neighbor } from '../src/rules/maze.js'
import { chain, coins, dice, seeded } from './helpers.js'

const monster = { name: '쥐', face: '(rat)', text: '찍', hp: 12, defense: 10, skills: [{ name: '갉기', base: 3, coin: 2, coins: 1 }], xp: 6, flee: 10 }
const floor = { name: '층', text: 't', size: 2, monsters: ['rat'], monsterCount: 0, chests: [], flavor: ['f'] }
const scenario = {
  id: 'd', title: 'd', start: 'maze', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' }, sword: { name: '검', weapon: 2 }, shield: { name: '방패', slot: 'arms', defense: 40 }, cap: { name: '모자', slot: 'head', defense: 20, resist: { fire: 30 } }, helm: { name: '투구', slot: 'head', defense: 50 } },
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
  expect(ids(state)).toEqual(['move:right', 'move:down', 'survey'])
  state = act(scenario, state, 'move:right', zero)
  expect(state.dungeon).toMatchObject({ position: 1, facing: 1, visited: [0, 1] })
  expect(ids(state)).toEqual(['move:left', 'move:down', 'survey'])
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
  const good = act(scenario, at(), 'open', dice(6, 4, 6, 5)) // 지혜 2 → +1
  expect(good.character).toMatchObject({ hp: 30, items: ['sword'] })
  expect(ids(good)).not.toContain('open')
  expect(act(scenario, at(), 'open', dice(6, 3, 6, 3, 4, 3)).character).toMatchObject({ hp: 27, items: ['sword'] })
  const miss = act(scenario, at(), 'open', dice(6, 1, 6, 2, 4, 3, 4, 4))
  expect(miss).toMatchObject({ xp: 1, character: { hp: 23, items: ['sword'] } })
})

test('검은 피해를 올린다', () => {
  const foe = { monster: 'rat' }
  const armed = act(scenario, start({ contents: [null, foe, null, null], items: ['sword'] }), 'move:right', zero)
  // 2연타 (2 + d6(1) + 검 2) × 2 = 10, 추가 공격은 빗나감
  expect(act(scenario, armed, 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2)).combat.hp).toBe(2)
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
  const state = act(scenario, at, 'open', chain(2, dice(6, 6, 6, 6), seeded(2)))
  expect(state.relics).toHaveLength(1)
  expect(state.character.items).toEqual([])
})

test('이미 가 본 길을 오가면 운명의 주사위 턴이 쌓이지 않는다', () => {
  let state = act(scenario, start(), 'move:right', zero)
  expect(state.fateCharge).toBe(1)
  state = act(scenario, state, 'move:left', zero)
  expect(state.fateCharge).toBe(1)
})

test('몬스터는 처음 자리에서 두 걸음 안을 돌아다니고, 닿으면 전투가 시작된다', () => {
  // 0-1-2-3-4-5 가 한 줄로 이어진 길 (6×6의 첫 줄)
  const line = [0b0010, 0b1010, 0b1010, 0b1010, 0b1010, 0b1000]
  const open = (contents, still) => {
    const state = start()
    Object.assign(state.dungeon, { size: 6, cells: [...line, ...Array(30).fill(0)], contents: [...contents, ...Array(30).fill(null)], stairs: 35 })
    return [{ ...scenario, monsters: { rat: { ...monster, still } } }, state]
  }
  const rng = seeded(4)
  let [config, state] = open([null, null, null, null, null, { monster: 'rat' }])
  const places = new Set()
  for (let i = 0; i < 60; i++) {
    state.dungeon.visited = [] // 지나온 칸의 떠돌이 판정을 끈다.
    state = act(config, state, state.dungeon.position ? 'move:left' : 'move:right', rng)
    places.add(state.dungeon.contents.findIndex(content => content?.monster))
  }
  expect([...places].sort()).toEqual([3, 4, 5])

  ;[config, state] = open([null, null, { monster: 'rat' }, null, null, null])
  // 움직이기로 하고, 갈 수 있는 두 방향(동, 서) 가운데 플레이어가 있는 서쪽을 고른다.
  expect(act(config, state, 'move:right', dice(2, 1, 2, 2))).toMatchObject({ combat: { name: '쥐' }, dungeon: { position: 1 } })

  ;[config, state] = open([null, null, { monster: 'rat' }, null, null, null], true)
  expect(act(config, state, 'move:right', zero).dungeon.contents[2]).toEqual({ monster: 'rat' })
})

test('저항만큼 피해가 바뀌고, 저항이 100%를 넘으면 적을 치료한다', () => {
  // 얼음 파도(냉기 100%, 기본값 5, 코인 4) 4연타. 코인은 모두 앞면이라 한 번에 2 + 4 + d6(1) = 7
  const hit = resist => {
    const config = { ...scenario, monsters: { rat: { ...monster, hp: 100, resist } } }
    const state = act(config, start({ contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
    state.skills.push('tide')
    state.combat.hp = 50
    const action = getActions(config, state).find(({ id }) => id === 'skill:tide')
    const next = act(config, state, 'skill:tide', coins('HHHH' + 'T' + 'HHHH', ...Array(4).fill([6, 1]).flat(), 20, 1))
    return { hp: next.combat.hp, note: action.note }
  }
  expect(hit(undefined).hp).toBe(50 - 28)
  expect(hit({ cold: -50 })).toMatchObject({ hp: 50 - 44, note: expect.stringContaining('굉장하다 ×1.5') }) // 10.5 → 11
  expect(hit({ cold: 140 })).toMatchObject({ hp: 50 + 12, note: expect.stringContaining('치료한다 ×0.4') }) // 2.8 → 3
})

test('처음 밟는 빈칸에서만 판정하고, 나온 것은 그 칸에서 바로 마주친다', () => {
  const ready = (pending, visited = [0]) => {
    const state = start()
    Object.assign(state.dungeon, { pending: [pending], visited })
    return state
  }
  const fight = act(scenario, ready({ monster: 'rat' }), 'move:right', chain(1, dice(6, 5), zero))
  expect(fight).toMatchObject({ combat: { name: '쥐' }, dungeon: { position: 1, pending: [], contents: [null, { monster: 'rat' }, null, null] } })
  expect(ids(act(scenario, ready({ chest: 'sword' }), 'move:right', chain(1, dice(6, 6), zero)))).toContain('open')
  const quiet = act(scenario, ready({ monster: 'rat' }), 'move:right', chain(1, dice(6, 4), zero))
  expect(quiet).toMatchObject({ combat: null, dungeon: { pending: [{ monster: 'rat' }] } })
  expect(quiet.log.map(entry => entry.text)).toContain('기척 판정: d6(4) → 아무도 없다')
  // 지나온 칸에서는 남은 차례와 상관없이 떠돌이 몬스터가 가끔 나온다.
  const again = luck => act(scenario, ready({ chest: 'sword' }, [0, 1]), 'move:right', chain(1, () => luck, zero))
  expect(again(0.07)).toMatchObject({ combat: { name: '쥐' }, dungeon: { pending: [{ chest: 'sword' }] } })
  expect(again(0.09)).toMatchObject({ combat: null, dungeon: { pending: [{ chest: 'sword' }] } })
})

test('층을 만들 때는 보스와 사건만 놓고, 나머지는 나타날 차례를 기다린다', () => {
  const config = { ...scenario, scenes: { ...scenario.scenes, maze: { text: 'm', dungeon: { floors: [{ ...floor, size: 4, monsterCount: 3, chests: ['sword'], guardian: 'rat' }], win: { next: 'won' } } } } }
  const { dungeon } = newGame(config, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(1))
  expect(dungeon.contents.filter(Boolean)).toEqual([{ monster: 'rat' }])
  expect(dungeon.pending).toHaveLength(4)
})

describe('무리', () => {
  const config = { ...scenario, monsters: { rat: monster, bat: { ...monster, name: '박쥐', hp: 20, xp: 1 } } }
  const fight = () => act(config, start({ contents: [null, { monster: 'rat', group: [{ monster: 'bat' }] }, null, null] }), 'move:right', zero)
  const list = state => getActions(config, state).map(action => action.id)

  test('층의 groupMax까지, 나올 몬스터를 당겨 와 함께 나타난다', () => {
    const grouped = { ...config, scenes: { ...config.scenes, maze: { text: 'm', dungeon: { floors: [{ ...floor, groupMax: 2 }], win: { next: 'won' } } } } }
    const ready = start({ stairs: 2 })
    ready.dungeon.pending = [{ monster: 'bat' }, { chest: 'sword' }, { monster: 'rat' }]
    const rolls = [0.99, 0.9] // 기척 판정 6, 무리의 크기 2
    const { dungeon, combat } = act(grouped, ready, 'move:right', () => rolls.shift() ?? 0)
    expect(dungeon.contents[1]).toEqual({ monster: 'rat', group: [{ monster: 'bat' }] })
    expect(dungeon.pending).toEqual([{ chest: 'sword' }])
    expect(combat).toMatchObject({ name: '쥐', others: [{ name: '박쥐' }] })
  })

  test('대상 바꾸기는 턴도 운명의 주사위 턴도 쓰지 않는다', () => {
    const before = fight()
    expect(before.combat).toMatchObject({ name: '쥐', others: [{ name: '박쥐' }] })
    const after = act(config, before, 'target:0', zero)
    expect(after.combat).toMatchObject({ name: '박쥐', others: [{ name: '쥐' }] })
    expect([after.fateCharge, after.character.hp]).toEqual([before.fateCharge, before.character.hp])
  })

  test('뒤의 적은 앞면이면 거들고, 앞의 적이 쓰러지면 앞으로 나온다', () => {
    // 2연타 (2 + d6(1)) × 2 = 6, 추가 공격 빗나감, 박쥐의 코인 앞면: 3 + 2 = 5
    const hurt = act(config, fight(), 'skill:slash', chain(8, coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2), () => 0))
    expect(hurt).toMatchObject({ combat: { name: '쥐', hp: 6 }, character: { hp: 25 } })
    const won = act(config, fight(), 'skill:slash', coins('HHT' + 'HH', 6, 1, 6, 1))
    expect(won).toMatchObject({ combat: { name: '박쥐', xp: 7, others: [] }, character: { hp: 30 }, xp: 0 })
    expect(list(won)).not.toContain('target:0')
  })

  test('도망치면 무리 전체가 남은 체력으로 기다린다', () => {
    const state = act(config, fight(), 'target:0', zero)
    state.combat.hp = 4
    const fled = act(config, state, 'flee', dice(20, 15))
    expect(fled.dungeon.contents[1]).toEqual({ monster: 'bat', hp: 4, group: [{ monster: 'rat', hp: 12 }] })
    expect(act(config, fled, 'move:right', zero).combat).toMatchObject({ hp: 4, maxHp: 20, others: [{ hp: 12 }] })
  })
})

test('걸으면 배가 꺼지고, 굶으면 체력이 깎이며, 음식으로 채운다', () => {
  const config = { ...scenario, items: { ...scenario.items, lunch: { name: '도시락', food: 50 } } }
  const walk = food => act(config, { ...start({ items: ['lunch'] }), food }, 'move:right', zero)
  expect(walk(100)).toMatchObject({ food: 99, character: { hp: 30 } })
  expect(getActions(config, walk(100)).map(({ id }) => id)).not.toContain('use:lunch')
  expect(walk(31).log.some(({ text }) => text.includes('꼬르륵'))).toBe(true)
  const starving = walk(0)
  expect(starving).toMatchObject({ food: 0, character: { hp: 29 } })
  expect(act(config, starving, 'use:lunch', zero)).toMatchObject({ food: 50, character: { hp: 29, items: [] } })
  const last = { ...start(), food: 0 }
  last.character.hp = 1
  expect(act(config, last, 'move:right', zero)).toMatchObject({ sceneId: 'dead', ended: true })
})

test('이긴 몬스터와 연 상자에서 음식이 덤으로 나온다', () => {
  const { maze } = scenario.scenes
  const config = { ...scenario, items: { ...scenario.items, lunch: { name: '도시락', food: 50 } }, scenes: { ...scenario.scenes, maze: { ...maze, dungeon: { ...maze.dungeon, snacks: ['lunch'] } } } }
  const chest = act(config, start({ contents: [null, { chest: 'sword' }, null, null] }), 'move:right', zero)
  expect(act(config, chest, 'open', dice(6, 6, 6, 6, 10, 1, 1, 1)).character.items).toEqual(['sword', 'lunch'])
  expect(act(config, chest, 'open', dice(6, 6, 6, 6, 10, 10)).character.items).toEqual(['sword'])
  const foe = act(config, start({ contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  expect(act(config, foe, 'skill:slash', chain(7, coins('HHT' + 'HH', 6, 1, 6, 1), zero)).character.items).toEqual(['lunch'])
})

test('직업마다 시작 스킬과 배우는 스킬이 다르다', () => {
  for (const [job, { stats, start: first, learn }] of Object.entries(JOBS)) {
    const state = newGame(scenario, createCharacter({ name: '린', stats, job }), undefined, seeded(1))
    expect(state.skills).toEqual(first)
    state.level = 1
    state.xp = 5
    Object.assign(state.dungeon, { size: 2, cells: [0b0010, 0b1000, 0, 0], contents: [null, { monster: 'rat', hp: 1 }, null, null], stairs: 3, position: 0, visited: [0] })
    let next = act(scenario, state, 'move:right', zero)
    next = act(scenario, next, `skill:${first[0]}`, zero)
    const { options } = next.rewards.find(({ kind }) => kind === 'skill')
    expect(options.every(id => learn.includes(id)), job).toBe(true)
  }
})

test('마법사는 약점을 찌르면 피해가 더 크다', () => {
  const config = { ...scenario, monsters: { rat: { ...monster, resist: { cold: -50 } } } }
  const state = start({ contents: [null, { monster: 'rat' }, null, null] })
  state.character.job = 'mage'
  state.skills = ['missile', 'splash']
  const actions = getActions(config, act(config, state, 'move:right', zero))
  expect(actions[1].note).toContain('굉장하다 ×1.9')
  expect(actions[0].note).toBe('')
})

describe('동료', () => {
  const foe = { ...monster, hp: 60, resist: { cold: -50, fire: 200 } }
  const config = { ...scenario, monsters: { rat: foe, bat: { ...foe, name: '박쥐', resist: { cold: 200 } } } }
  const fight = (job, group) => {
    const state = start({ contents: [null, { monster: 'rat', ...(group && { group }) }, null, null] })
    state.ally = createAlly({ name: '루나', job })
    return act(config, state, 'move:right', zero)
  }
  // 플레이어의 2연타(6)와 빗나간 추가 공격 뒤에 rest가 동료와 적의 행동을 정한다. 0.99는 뒷면이고 적이 노리지 않는다.
  const turn = (state, rest) => act(config, state, 'skill:slash', chain(8, coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2), rest))
  const texts = state => state.log.map(entry => entry.text).join(' ')

  test('마법사는 약점을 골라 때리고 도적은 두 번 때린다', () => {
    const mage = turn(fight('mage'), () => 0.99) // 얼음 방울 4 × 1.5 = 6
    expect(mage.combat.hp).toBe(60 - 6 - 6)
    expect(texts(mage)).toContain('얼음 방울')
    expect(turn(fight('rogue'), () => 0.99).combat.hp).toBe(60 - 6 - 3 - 3) // 그림자 단검 2 × 1.3
  })

  test('성직자는 체력이 절반 이하면 치료하고, 전사는 대신 맞는다', () => {
    const weak = fight('priest')
    weak.character.hp = 10
    expect(turn(weak, () => 0.99).character.hp).toBe(16)
    // 합 패배: 적의 공격 5 가운데 1을 전사가 맞는다.
    const guarded = act(config, fight('warrior'), 'skill:gamble', chain(3, coins('TH' + 'H'), () => 0.99))
    expect(guarded).toMatchObject({ character: { hp: 26 }, ally: { hp: 33 } })
  })

  test('기도는 이기면 나와 동료를 치료한다', () => {
    const state = fight('mage')
    state.skills = ['prayer']
    state.character.hp = 10
    state.ally.hp = 5
    const next = act(config, state, 'skill:prayer', chain(2, coins('HT'), () => 0.99))
    expect(next).toMatchObject({ character: { hp: 16 }, ally: { hp: 11 } })
  })

  test('적이 동료를 노리고, 쓰러진 동료는 싸우지 않다가 전투 뒤에 일어난다', () => {
    const state = fight('mage')
    state.ally.hp = 1
    const down = turn(state, () => 0)
    expect(down.ally.hp).toBe(0)
    const { hp } = down.combat
    expect(act(config, { ...down, cooldowns: {} }, 'skill:slash', chain(8, coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2), () => 0)).combat.hp).toBe(hp - 6)
    const last = { ...down, cooldowns: {}, combat: { ...down.combat, hp: 1 } }
    expect(act(config, last, 'skill:slash', chain(7, coins('HHT' + 'HH', 6, 1, 6, 1), zero))).toMatchObject({ combat: null, ally: { hp: expect.any(Number) } })
  })
})

test('물리 면역에는 물리 기술이 통하지 않고, 방어로 되받아친 피해는 저항을 무시한다', () => {
  const config = { ...scenario, monsters: { rat: { ...monster, resist: { physical: 100 } } } }
  const state = act(config, start({ contents: [null, { monster: 'rat' }, null, null] }), 'move:right', zero)
  expect(getActions(config, state).find(({ id }) => id === 'skill:slash').note).toContain('통하지 않는다 ×0')
  expect(act(config, state, 'skill:slash', zero).combat.hp).toBe(12)
  expect(act(config, state, 'defend', chain(2, dice(6, 6, 6, 5), zero)).combat.hp).toBe(9)
})

describe('종족, 명성, 새 직업', () => {
  const meet = (over, setup = () => {}, group) => {
    const config = { ...scenario, monsters: { rat: { ...monster, hp: 60, ...over } } }
    const state = start({ contents: [null, { monster: 'rat', ...group }, null, null] })
    setup(state)
    return [config, act(config, state, 'move:right', zero)]
  }
  const label = (config, state) => getActions(config, state).find(({ id }) => id === 'skill:slash').label

  const note = (config, state) => getActions(config, state).find(({ id }) => id === 'skill:slash').note

  test('종족 특효 유물은 그 종족에게 강하고, 천적에게는 더 맞는다', () => {
    const relic = state => state.relics.push('holywater')
    expect(note(...meet({ race: 'undead' }, relic))).toContain('×1.5')
    expect(note(...meet({ race: 'beast' }, relic))).toBe('')
    const lose = race => {
      const [config, state] = meet({ race }, relic)
      return act(config, state, 'skill:gamble', chain(3, coins('THH'), () => 0.99)).character.hp
    }
    expect(lose('beast') - lose('humanoid')).toBe(2) // 5 × 1.3 = 6.5 → 7
  })

  test('나타나면 생김새와 약점을 글로 설명한다', () => {
    const [, state] = meet({ race: 'undead', look: '뼈가 희다.', resist: { blunt: -50 } })
    const texts = state.log.map(entry => entry.text)
    expect(texts).toContain('찍 뼈가 희다.')
    expect(texts).toContain('쥐 [언데드] 때리기에 약해 보인다.')
  })

  test('명성 높은 몬스터는 강하고, 이기면 유물을 고른다. 도망쳐도 명성은 남는다', () => {
    const [config, state] = meet({}, undefined, { renowned: true })
    expect(state.combat).toMatchObject({ name: '명성 높은 쥐', hp: 90, xp: 12 })
    expect(act(config, state, 'flee', dice(20, 20)).dungeon.contents[1]).toMatchObject({ renowned: true, hp: 90 })
    state.combat.hp = 1
    expect(act(config, state, 'skill:slash', zero).rewards.some(({ kind }) => kind === 'relic')).toBe(true)
  })

  test('기술을 쓰면 숙련도가 오르고, 단계가 오르면 기본값이 커진다', () => {
    const [config, state] = meet({}, state => { state.mastery.slash = 28 })
    expect(label(config, state)).toContain('기본 4')
    const next = act(config, state, 'skill:slash', zero)
    expect(next.mastery.slash).toBe(30)
    expect(label(config, { ...next, cooldowns: {} })).toContain('기본 5')
  })

  test('조련사의 애완동물이 함께 물고, 친구가 된 몬스터가 새 애완동물이 된다', () => {
    const tame = state => {
      state.character.job = 'tamer'
      state.pet = { name: '뭉치', bonus: 0 }
    }
    const [config, state] = meet({}, tame)
    config.items = { ...config.items, bread: { name: '빵', food: 10 } }
    state.character.items = ['bread']
    expect(act(config, state, 'skill:slash', zero).log.map(entry => entry.text)).toContain('뭉치가 달려들어 문다!')
    expect(act(config, state, 'parley', chain(2, dice(6, 6, 6, 6), zero)).pet).toEqual({ name: '쥐', bonus: 3 })
  })
})

describe('방어구와 광역', () => {
  const foe = (skill, over) => ({ ...monster, hp: 60, skills: [{ ...monster.skills[0], ...skill }], ...over })
  const fight = (config, setup = () => {}, group) => {
    const state = start({ contents: [null, { monster: 'rat', ...(group && { group }) }, null, null] })
    setup(state)
    return act(config, state, 'move:right', zero)
  }
  // 합에 져서 앞면 한 대(5)를 맞는다. 그 뒤의 난수는 모두 0.99라 동료나 뒤의 적은 움직이지 않는다.
  const lose = (config, state) => act(config, state, 'skill:gamble', chain(3, coins('TH' + 'H'), () => 0.99))
  const withFoe = (skill, over) => ({ ...scenario, monsters: { rat: foe(skill, over) } })

  test('빈 부위면 바로 입고, 입고 있으면 갈아입을지 고른다', () => {
    const open = (chest, gear) => {
      const state = act(scenario, start({ contents: [null, { chest }, null, null] }), 'move:right', zero)
      state.gear = gear
      return act(scenario, state, 'open', dice(6, 6, 6, 6))
    }
    expect(open('cap', {})).toMatchObject({ gear: { head: 'cap' }, rewards: [], character: { items: [] } })
    const state = open('helm', { head: 'cap' })
    expect(ids(state)).toEqual(['gear:helm', 'gear:none'])
    expect(act(scenario, state, 'gear:helm').gear).toEqual({ head: 'helm' })
    expect(act(scenario, state, 'gear:none')).toMatchObject({ gear: { head: 'cap' }, rewards: [] })
  })

  test('맞은 부위의 방어력과 저항만큼 피해가 준다', () => {
    const hp = (skill, gear) => {
      const config = withFoe(skill)
      return lose(config, fight(config, state => { state.gear = gear })).character.hp
    }
    expect(hp({ aim: ['head'] }, {})).toBe(25)
    expect(hp({ aim: ['arms'] }, { arms: 'shield' })).toBe(27) // 5 × 0.6
    expect(hp({ aim: ['legs'] }, { arms: 'shield' })).toBe(25)
    expect(hp({ aim: ['head'], attack: { fire: 100 } }, { head: 'cap' })).toBe(27) // 5 × 0.5 = 2.5 → 3
    expect(hp({ area: true }, { head: 'helm', arms: 'shield' })).toBe(26) // 평균 23%: 5 × 0.77 = 3.85 → 4
  })

  test('연타는 노리는 부위를 돌아가며 때리고, 기록에 부위가 남는다', () => {
    const config = withFoe({ coins: 3, aim: ['head', 'legs'] })
    const state = act(config, fight(config), 'defend', chain(2, dice(6, 1, 6, 1), () => 0.99))
    expect(state.log.find(({ roll }) => roll?.kind === 'strike').roll.hits.map(hit => hit.part)).toEqual(['머리', '다리', '머리'])
  })

  test('적의 광역 공격은 동료도 함께 맞는다', () => {
    const config = withFoe({ area: true })
    const state = lose(config, fight(config, state => { state.ally = createAlly({ name: '루나', job: 'warrior' }) }))
    expect(state).toMatchObject({ character: { hp: 25 }, ally: { hp: 31 } }) // 5 × 0.5 = 2.5 → 3, 대신 맞지는 않는다
  })

  test('내 광역 기술은 뒤의 적도 저마다의 저항으로 때리고, 미리 보여 준다', () => {
    const config = { ...scenario, monsters: { rat: foe(), bat: foe({}, { name: '박쥐', resist: { cold: -50 } }), fish: foe({}, { name: '물고기', resist: { cold: 200 } }) } }
    const state = fight(config, state => { state.skills = ['tide'] }, [{ monster: 'bat' }, { monster: 'fish', hp: 10 }])
    expect(getActions(config, state)[0].label).toContain('뒤: 박쥐 ×1.5, 물고기 치료 ×1')
    // 4연타 × (2 + 코인 4 + d6 1) = 28. 박쥐 28 × 0.6 × 1.5 = 25, 물고기는 17 회복. 추가 공격은 빗나간다.
    const next = act(config, state, 'skill:tide', chain(14, coins('HHHHT' + 'HHHH', 6, 1, 6, 1, 6, 1, 6, 1, 20, 2), () => 0.99))
    expect(next.combat).toMatchObject({ hp: 32, others: [{ name: '박쥐', hp: 35 }, { name: '물고기', hp: 27 }] })
  })
})

describe('열쇠', () => {
  const locked = over => {
    const state = start({ stairs: 1 })
    Object.assign(state.dungeon, { keyAt: 2, hasKey: false }, over)
    return state
  }
  test('열쇠를 찾기 전에는 계단을 내려갈 수 없다', () => {
    let state = act(scenario, locked(), 'move:right', zero)
    expect(ids(state)).not.toContain('descend')
    expect(state.log.some(({ text }) => text.includes('잠겨'))).toBe(true)
    state = act(scenario, act(scenario, state, 'move:left', () => 0.99), 'move:down', () => 0.99)
    expect(state.dungeon).toMatchObject({ keyAt: null, hasKey: true })
    state = act(scenario, act(scenario, state, 'move:up', () => 0.99), 'move:right', () => 0.99)
    expect(ids(state)).toContain('descend')
  })
  test('다음 층이 있는 층에만, 시작과 계단이 아닌 칸에 숨긴다', () => {
    for (let seed = 0; seed < 30; seed++) {
      const { dungeon } = newGame(scenario, createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } }), undefined, seeded(seed))
      expect(dungeon.keyAt).not.toBeNull()
      expect([dungeon.position, dungeon.stairs]).not.toContain(dungeon.keyAt)
    }
    expect(act(scenario, start({ stairs: 0 }), 'descend', seeded(3)).dungeon.keyAt).toBeNull()
  })
})

describe('운명의 주사위의 길흉', () => {
  const fate = (state, rng, config = scenario) => actByFate(config, { ...state, fateCharge: FATE_COST }, rng)
  const texts = state => state.log.map(({ text }) => text).join('\n')
  const right = [3, 1] // 오른쪽, 아래, 살펴보기 가운데 첫 번째

  test('이동하면 무언가를 찾거나 곤란한 일을 겪고, 길흉은 상태에 남지 않는다', () => {
    const good = fate(start(), dice(...right, 6, 4, 1, 1, 3, 3)) // 길, 빈칸의 글, 콧노래
    expect(good).toMatchObject({ sanity: 12, dungeon: { position: 1 } })
    expect(good).not.toHaveProperty('luck')
    expect(fate(start(), dice(...right, 6, 3, 1, 1, 3, 2)).sanity).toBe(-12)
    expect(fate(start(), dice(...right, 6, 6, 1, 1, 3, 2)).character.items).toEqual(['potion'])
  })

  test('길흉의 피해로는 쓰러지지 않는다', () => {
    const state = start()
    state.character.hp = 2
    expect(fate(state, dice(...right, 6, 1, 1, 1, 3, 1, 4, 4, 4, 4))).toMatchObject({ character: { hp: 1 }, ended: false })
  })

  test('판정이 있는 행동이면 그 판정에 더하고, 직접 고르면 아무 일도 없다', () => {
    const lucky = fate(start(), dice(3, 3, 6, 6, 6, 3, 6, 4)) // 7 + 지혜 1 + 대길 2 = 10
    expect(texts(lucky)).toContain('= 10 → 완전한 성공')
    expect(texts(act(scenario, start(), 'survey', dice(6, 3, 6, 4)))).toContain('= 8 ')
  })

  test('유물은 길흉에 따라 좋거나 나쁜 속성이 덧붙고, 그만큼 효과가 바뀐다', () => {
    const pick = die => {
      const state = start()
      state.rewards = [{ kind: 'relic', options: ['whetstone', 'cloak'] }]
      return fate(state, chain(2, dice(2, 1, 6, die), seeded(1)))
    }
    const [best, worst] = [pick(6), pick(1)]
    expect(best.affixes.whetstone).toHaveLength(2)
    expect(best.affixes.whetstone.some(id => AFFIXES[id].bad)).toBe(false)
    expect(worst.affixes.whetstone.every(id => AFFIXES[id].bad)).toBe(true)
    expect(perkPower({ ...best, affixes: { whetstone: ['dull'] } }, 'weapon')).toBe(0)
  })

  test('상자의 방어구는 길흉만큼 방어력이 달라진다', () => {
    const state = act(scenario, start({ contents: [null, { chest: 'cap' }, null, null] }), 'move:right', zero)
    const actions = ids(state).length
    const next = fate(state, dice(actions, ids(state).indexOf('open') + 1, 6, 6, 6, 6, 6, 6))
    expect(next).toMatchObject({ gear: { head: 'cap' }, forge: { cap: 10 } })
    expect(texts(next)).toContain('모자 +10 (머리 · 방어 30%')
  })
})
