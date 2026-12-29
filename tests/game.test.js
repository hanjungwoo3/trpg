import { describe, expect, test } from 'vitest'
import { act, actByFate, FATE_COST, getActions, getFate, MAX_FATE_POINTS, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { GIFTS, randomGift } from '../src/rules/gifts.js'
import { coins, dice } from './helpers.js'

const scenario = {
  id: 't', title: 't', start: 'a', deathScene: 'dead',
  items: { potion: { name: '물약', heal: '1d4' }, key: { name: '열쇠' } },
  scenes: {
    a: { text: 'a', choices: [
      { label: '줍기', next: 'a', effects: [{ addItem: 'key' }, { addItem: 'potion' }] },
      { label: '열기', next: 'end', requires: { item: 'key' } },
      { label: '뛰기', check: { stat: 'agility', dc: 12, success: { next: 'fight' }, failure: { next: 'end', effects: [{ damage: '1d100' }] } } },
    ] },
    fight: { text: 'f', combat: { enemy: { name: '쥐', hp: 12, defense: 10, skills: [{ name: '갉기', base: 3, coin: 2, coins: 1 }] }, win: { next: 'end' }, flee: { dc: 10, next: 'a' } } },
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

test('합에서 이기면 남은 코인과 피해 주사위로 때리고, 이기면 반격이 없다', () => {
  // 합: 앞앞(12) 대 뒤(3) 승리 → 2연타: (2 + 4 + d6(1)) × 2 = 14
  const state = act(scenario, fight(), 'skill:slash', coins('HHT' + 'HH', 6, 1, 6, 1))
  expect(state).toMatchObject({ sceneId: 'end', combat: null, character: { hp: 30 } })
})

test('공격에 성공해도 추가 공격을 한 번 더 시도한다', () => {
  // 2연타: (2 + d6(1)) × 2 = 6 → 추가 공격 d20(8)+2 성공, d6(5)
  const hit = act(scenario, fight(), 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 8, 6, 5))
  expect(hit.combat.hp).toBe(1)
  const miss = act(scenario, fight(), 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 7))
  expect(miss.combat.hp).toBe(6)
})

test('지혜가 높으면 추가 공격이 늘어난다', () => {
  const state = fight()
  state.character.stats.wits = 3
  expect(act(scenario, state, 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2, 20, 8, 6, 3)).combat.hp).toBe(3)
})

test('합에서 지면 적의 남은 코인만큼 맞는다', () => {
  // 한 방: 뒤(2) 대 앞(5) 패배 → 적 공격: 앞 5
  const state = act(scenario, fight(), 'skill:gamble', coins('TH' + 'H'))
  expect(state).toMatchObject({ combat: { hp: 12 }, character: { hp: 25 } })
})

test('합에서 이기면 정신력이 오르고 적은 내려가며, 지면 반대다', () => {
  const won = act(scenario, fight(), 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2))
  expect(won).toMatchObject({ sanity: 10, combat: { sanity: -12 } })
  const lost = act(scenario, fight(), 'skill:gamble', coins('TH' + 'H'))
  expect(lost).toMatchObject({ sanity: -12, combat: { sanity: 10 } })
})

test('정신력은 -100 아래로 내려가지 않고, 겁주는 스킬에 맞으면 더 깎인다', () => {
  const state = { ...fight(), sanity: -70 }
  state.combat.skills[0].fear = 8
  expect(act(scenario, state, 'skill:gamble', coins('TH' + 'H')).sanity).toBe(-90)
  expect(act(scenario, { ...state, sanity: -95 }, 'skill:gamble', coins('TH' + 'H')).sanity).toBe(-100)
})

test('전투가 끝나면 정신력이 절반으로 가라앉는다', () => {
  expect(act(scenario, { ...fight(), sanity: -40 }, 'flee', dice(20, 10)).sanity).toBe(-20)
})

describe('스킬 효과와 유물', () => {
  const armed = ({ skill = 'slash', relics = [], sanity = 0, hp = 12 } = {}) => {
    const state = { ...fight(), relics, sanity, skills: [skill] }
    state.combat.hp = hp
    return state
  }
  // 앞앞 대 뒤로 이긴 뒤 2연타(뒤뒤)하고 추가 공격은 빗나간다.
  const win = () => coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2)

  test('독은 턴이 끝날 때 피해를 주고 1 약해진다', () => {
    // 3연타: (1 + d6(1)) × 3 = 6, 독 3
    const state = act(scenario, armed({ skill: 'needle', hp: 30 }), 'skill:needle', coins('HHHT' + 'TTT', 6, 1, 6, 1, 6, 1, 20, 2))
    expect(state.combat).toMatchObject({ hp: 30 - 6 - 3, poison: 2 })
  })
  test('흡혈은 준 피해의 일부를 회복한다', () => {
    const start = armed({ skill: 'bite', hp: 30 })
    start.character.hp = 10
    // 2연타: (3 + d6(1)) × 2 = 8의 40%
    expect(act(scenario, start, 'skill:bite', win()).character.hp).toBe(14)
  })
  test('막기는 졌을 때 피해를 줄인다', () => {
    // 뒤뒤(6) 대 앞(5)은 이기므로 적을 강하게 해서 진다. 적 피해: (20 + 2) / 2
    const start = armed({ skill: 'pan' })
    start.combat.skills[0].base = 20
    expect(act(scenario, start, 'skill:pan', coins('TTH' + 'TH' + 'H')).character.hp).toBe(30 - 11)
  })
  test('정신력을 쓰는 스킬은 이겨도 정신력이 깎인다', () => {
    const state = act(scenario, armed({ skill: 'heart', hp: 99 }), 'skill:heart', coins('HT' + 'T', 6, 1, 20, 2))
    expect(state).toMatchObject({ sanity: 10 - 20 })
  })
  test('숫돌은 피해를, 금 간 거울은 정신력이 음수일 때 피해를 올린다', () => {
    const hp = (relics, sanity) => 30 - act(scenario, armed({ relics, sanity, hp: 30 }), 'skill:slash', win()).combat.hp
    expect(hp([], 0)).toBe(6)
    expect(hp(['whetstone'], 0)).toBe(8)
    expect(hp(['mirror'], 0)).toBe(6)
    expect(hp(['mirror'], -10)).toBe(10) // (3 × 1.5 → 5) × 2
  })
  test('메아리 조개는 추가 공격을, 모래시계는 쉬는 턴을 바꾼다', () => {
    const state = act(scenario, armed({ relics: ['conch', 'hourglass'], hp: 30 }), 'skill:slash', coins('HHT' + 'TT', 6, 1, 6, 1, 20, 2, 20, 8, 6, 3))
    expect(state).toMatchObject({ combat: { hp: 21 }, cooldowns: {} })
  })
  test('향로와 베개는 전투가 시작될 때 적을 약하게 한다', () => {
    const state = act(scenario, { ...start(), relics: ['censer', 'pillow'] }, 'choice:2', dice(20, 15))
    expect(state.combat).toMatchObject({ poison: 4, sanity: -20 })
  })
})

test('쓴 스킬은 정해진 턴만큼 쉰다', () => {
  let state = act(scenario, fight(), 'skill:gamble', coins('TH' + 'H'))
  const gamble = () => getActions(scenario, state).find(action => action.id === 'skill:gamble')
  expect(gamble().disabled).toBe(true)
  expect(() => act(scenario, state, 'skill:gamble')).toThrow()
  state = act(scenario, state, 'use:potion', coins('T', 4, 1))
  expect(gamble().disabled).toBe(true)
  state.character.items.push('potion')
  state = act(scenario, state, 'use:potion', coins('T', 4, 1))
  expect(gamble().disabled).toBe(false)
})

test('물약은 소모되고, 쓰는 동안 적에게 맞는다', () => {
  const hurt = fight()
  hurt.character.hp = 10
  const state = act(scenario, hurt, 'use:potion', coins('', 4, 4, 100, 100))
  expect(state.character).toMatchObject({ hp: 11, items: ['key'] })
  expect(ids(state)).not.toContain('use:potion')
})

test('도주에 성공하면 전투를 벗어난다', () => {
  expect(act(scenario, fight(), 'flee', dice(20, 10))).toMatchObject({ sceneId: 'a', combat: null })
})

test('운명의 주사위는 보이는 선택지 중 나온 번호를 고른다', () => {
  const first = charged()
  expect(getFate(scenario, first)).toEqual({ sides: 2, charge: FATE_COST, ready: true })
  const state = actByFate(scenario, first, dice(2, 2, 20, 15))
  expect(state.sceneId).toBe('fight')
  expect(state.log).toContainEqual({ type: 'roll', text: '운명의 주사위: d2(2) → 2번 선택', roll: { kind: 'die', die: 2, fate: true, stage: true } })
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
  expect(failed).toMatchObject({ sceneId: 'end', fatePoints: 1, character: { hp: 29 } })
})

test('운명점은 합에서 졌을 때 코인 하나를 되살린다', () => {
  // 한 방: 뒤(2) 대 앞(5) 패배 → 되살린 코인 앞(22) 대 앞(5) 승리 → 공격 앞 22 + d6(1)
  const saved = act(scenario, { ...fight(), fatePoints: 1 }, 'skill:gamble', coins('TH' + 'HH' + 'H', 6, 1))
  expect(saved).toMatchObject({ sceneId: 'end', fatePoints: 0, character: { hp: 30 } })
  const unused = act(scenario, { ...fight(), fatePoints: 1 }, 'skill:slash', coins('HHT' + 'HH', 6, 1, 6, 1))
  expect(unused).toMatchObject({ sceneId: 'end', fatePoints: 1 })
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
    expect(open('튼튼한 부적').character).toMatchObject({ hp: 33, maxHp: 33 })
    expect(open('별빛 물약').character).toMatchObject({ stats: { might: 3 }, hp: 32, maxHp: 32 })
    expect(open('빠른 모래시계').fateCharge).toBe(FATE_COST)
  })

  test('나쁜 선물', () => {
    expect(open('구멍 난 신발').character).toMatchObject({ hp: 27, maxHp: 27 })
    const state = open('김빠진 물약')
    expect(state.character).toMatchObject({ stats: { might: 1 }, hp: 28, maxHp: 28 })
    expect(state.log.at(-1)).toEqual({ type: 'gift bad', text: '주사위의 심술: 김빠진 물약 (힘 -1)' })
    expect(character.stats.might).toBe(2)
  })

  test('저주는 정해진 횟수의 내 판정에만 벌점을 준다', () => {
    let state = open('검은 고양이의 하품')
    state = act(scenario, state, 'choice:2', dice(20, 12))
    expect(state).toMatchObject({ sceneId: 'fight', curse: { checks: 2 } })
    // 저주로 앞면 확률이 56%에서 46%로 떨어진다. 0.5는 저주가 있을 때만 뒷면이다.
    const flip = () => 0.5
    const cursed = act(scenario, { ...state, curse: { checks: 1, penalty: 2 } }, 'skill:slash', flip)
    expect(cursed.curse).toBeNull()
    const flips = after => after.log.find(entry => entry.roll?.kind === 'clash').roll.rounds[0].player
    expect(flips(cursed)).toEqual([false, false])
    expect(flips(act(scenario, { ...state, curse: null }, 'skill:slash', flip))).toEqual([true, true])
  })

  test('바꿀 수 있는 능력치만 바꾼다', () => {
    const at = name => GIFTS.findIndex(gift => gift.name === name) + 1
    const stats = { might: 4, agility: 2, wits: 0 }
    expect(randomGift(stats, dice(GIFTS.length, at('별빛 물약'), 2, 1)).stats).toEqual({ agility: 1 })
    expect(randomGift(stats, dice(GIFTS.length, at('김빠진 물약'), 2, 2)).stats).toEqual({ agility: -1 })
  })
})
