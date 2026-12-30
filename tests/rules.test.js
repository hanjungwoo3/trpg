import { describe, expect, test } from 'vitest'
import { josa } from '../src/josa.js'
import { createCharacter, randomStats, validateCharacter } from '../src/rules/character.js'
import { moveOdds, rollCheck, rollMove } from '../src/rules/check.js'
import { clash, clashOdds } from '../src/rules/clash.js'
import { RELICS, offerRelics } from '../src/rules/relics.js'
import { STEADY, attackError, matchup, readWeakness, resistError, resistances } from '../src/rules/elements.js'
import { JOBS } from '../src/rules/jobs.js'
import { SKILLS, START_SKILLS, agilityBonus, learnSkill, damageDie, followUps, headsChance, masteryOf, practice } from '../src/rules/skills.js'
import { rollDice } from '../src/rules/dice.js'
import { coins, dice, seeded } from './helpers.js'

const stats = { might: 2, agility: 2, wits: 2 }

describe('주사위', () => {
  test('식대로 더한다', () => expect(rollDice('2d4+2', dice(4, 1, 4, 4))).toBe(7))
  test('잘못된 식은 거부한다', () => expect(() => rollDice('d6')).toThrow())
})

describe('판정', () => {
  test('합계가 목표치와 같으면 성공', () => expect(rollCheck(2, 12, dice(20, 10)).success).toBe(true))
  test('합계가 모자라면 실패', () => expect(rollCheck(2, 12, dice(20, 9)).success).toBe(false))
  test('20은 무조건 성공', () => expect(rollCheck(0, 99, dice(20, 20)).success).toBe(true))
  test('1은 무조건 실패', () => expect(rollCheck(50, 5, dice(20, 1)).success).toBe(false))
})

describe('캐릭터', () => {
  test('힘이 최대 체력을 올린다', () => expect(createCharacter({ name: ' 린 ', stats })).toMatchObject({ name: '린', hp: 30, maxHp: 30 }))
  test('이름과 능력치 합계를 검사한다', () => {
    expect(validateCharacter({ name: ' ', stats })).toMatch('이름')
    expect(validateCharacter({ name: '린', stats: { ...stats, wits: 3 } })).toMatch('합계')
    expect(validateCharacter({ name: '린', stats: { might: 5, agility: 1, wits: 0 } })).toMatch('0부터')
  })
})

test('무작위 능력치는 언제나 규칙에 맞는다', () => {
  const rng = seeded(1)
  for (let i = 0; i < 500; i++) expect(validateCharacter({ name: '린', stats: randomStats(rng) })).toBeNull()
  expect(randomStats(() => 0)).toEqual({ might: 4, agility: 2, wits: 0 })
})

describe('합', () => {
  const me = { base: 4, coin: 4, coins: 2, chance: 0.5 }
  const foe = { base: 3, coin: 2, coins: 2, chance: 0.5 }

  test('위력이 낮은 쪽의 코인이 깨지고, 먼저 다 깨진 쪽이 진다', () => {
    // 1합 4:7 패, 2합 8:5 승, 3합 8:3 승
    const result = clash(me, foe, coins('TTHH' + 'HHT' + 'HT'))
    expect(result.rounds.map(round => [...round.powers, round.loser])).toEqual([[4, 7, 'player'], [8, 5, 'enemy'], [8, 3, 'enemy']])
    expect(result).toMatchObject({ won: true, left: 1 })
  })
  test('비기면 코인을 잃지 않고 다시 던진다', () => {
    const { rounds, won } = clash({ ...me, coins: 1 }, { ...me, coins: 1 }, coins('HH' + 'TH'))
    expect(rounds.map(round => round.loser)).toEqual([null, 'player'])
    expect(won).toBe(false)
  })
  test('첫 코인이 항상 앞면이면 던지지 않고, 예상 승률에도 반영된다', () => {
    const sure = { ...me, sure: true }
    expect(clash(sure, foe, coins('T' + 'TT' + 'T' + 'T')).rounds[0].player).toEqual([true, false])
    expect(clashOdds(sure, foe)).toBeGreaterThan(clashOdds(me, foe))
    expect(clashOdds({ ...sure, coins: 1 }, { ...foe, coins: 1 })).toBe(1)
  })
  test('끝없이 비겨도 언젠가 끝난다', () => expect(clash(me, me, () => 0).won).toBe(true))
  test('예상 승률이 실제로 겨룬 결과와 맞는다', () => {
    const rng = seeded(5)
    const runs = 20000
    let wins = 0
    for (let i = 0; i < runs; i++) if (clash(me, { ...foe, coins: 3 }, rng).won) wins++
    expect(clashOdds(me, { ...foe, coins: 3 })).toBeCloseTo(wins / runs, 1)
  })
})

test('정신력이 앞면 확률을 정하고, 양 끝에서는 능력치와 저주도 넘지 못한다', () => {
  for (const bonus of [-0.3, 0, 0.3]) {
    expect(headsChance(-100, bonus)).toBeLessThan(0.05)
    expect(headsChance(100, bonus)).toBeGreaterThanOrEqual(0.95)
    for (let sanity = -99; sanity <= 100; sanity++) expect(headsChance(sanity, bonus)).toBeGreaterThan(headsChance(sanity - 1, bonus))
  }
  expect(headsChance(0)).toBe(0.5)
})

test('무엇을 배워도 가진 스킬의 공격 횟수는 모두 다르고, 쉬지 않는 스킬이 하나는 있다', () => {
  let owned = START_SKILLS
  for (const id of [...Object.keys(SKILLS), ...Object.keys(SKILLS).reverse()]) {
    owned = learnSkill(owned, id)
    expect(owned).toContain(id)
    const hits = owned.map(other => SKILLS[other].coins)
    expect(new Set(hits).size).toBe(hits.length)
    expect(owned.some(other => SKILLS[other].cooldown === 0)).toBe(true)
  }
  expect(owned).toHaveLength(6)
})

test('유물은 이미 가진 것을 빼고 겹치지 않게 나온다', () => {
  const [owned, ...rest] = Object.keys(RELICS)
  expect(offerRelics([owned], 99, seeded(1)).sort()).toEqual(rest.sort())
})

test('능력치가 오르면 피해 주사위, 앞면 확률, 추가 공격이 좋아진다', () => {
  expect([0, 2, 4, 6, 8, 20].map(damageDie)).toEqual([4, 6, 8, 10, 12, 12])
  expect([0, 2, 3, 5, 6].map(followUps)).toEqual([1, 1, 2, 2, 3])
  expect(headsChance(0, agilityBonus(4))).toBeCloseTo(0.62)
  expect(headsChance(0, agilityBonus(99))).toBe(0.8)
})

test('받침에 맞는 조사를 붙인다', () => {
  expect(josa('꼬마 용', '을', '를')).toBe('꼬마 용을')
  expect(josa('지혜', '을', '를')).toBe('지혜를')
})

describe('2d6 판정', () => {
  test.each([[10, 'full'], [9, 'partial'], [7, 'partial'], [6, 'miss']])('합계 %i은 %s', (total, tier) =>
    expect(rollMove(total - 7, dice(6, 3, 6, 4))).toMatchObject({ total, tier }))
  test('보정치 0이면 성공 1/6, 실패 5/12', () => {
    const { full, partial, miss } = moveOdds(0)
    expect(full).toBeCloseTo(1 / 6)
    expect(miss).toBeCloseTo(5 / 12)
    expect(full + partial + miss).toBeCloseTo(1)
  })
})

describe('공격력과 저항', () => {
  test.each([
    [{ fire: 100 }, {}, 1], [undefined, { fire: 50 }, 1], [{ fire: 100 }, { fire: -50 }, 1.5], [{ fire: 100 }, { fire: 200 }, -1],
    [{ slash: 50, fire: 50 }, { slash: 50, fire: -50 }, 1], // 0.25 + 0.75
    [{ slash: 100 }, { physical: 100 }, 0], [{ slash: 50, fire: 50 }, { physical: 100 }, 0.5], [{ energy: 100 }, { magic: 100 }, 0],
  ])('%o 공격 → 저항 %o: %d배', (attack, resist, value) => {
    const { scale, heals } = matchup(attack, { resist })
    expect(heals ? -scale : scale).toBe(value)
  })
  test('약점일 때의 보너스를 더하고 종족 특효를 곱한다. 통하지 않는 공격은 그대로다', () => {
    expect(matchup({ fire: 100 }, { resist: { fire: -50 } }, { strong: 0.4, slay: 0.5 }).scale).toBe(2.85)
    expect(matchup({ fire: 100 }, { resist: { fire: 100 } }, { strong: 0.4, slay: 0.5 }).scale).toBe(0)
  })
  test('묶어 적은 저항을 종류별 값이 덮어쓴다', () => {
    expect(resistances({ resist: { magic: 100, cold: -20 } })).toMatchObject({ fire: 100, cold: -20, slash: 0 })
    expect(resistError({ physical: 120 })).toContain('100 이하')
    expect(resistError({ wind: 10 })).toContain('없는 저항')
  })
  test('겉모습에서 약점과 면역을 읽는다', () => {
    expect(readWeakness({ resist: { physical: 100, fire: 200, cold: -50 } })).toBe('냉기에 약해 보인다. 물리 공격은 통하지 않을 것 같다. 화염을 맞으면 오히려 기운을 차릴 것 같다.')
    expect(readWeakness({})).toBe('')
  })
  test('기술의 공격력은 합이 100%이고, 쉬지 않는 3연타는 적을 치료하지 않는 종류만 쓴다', () => {
    expect(attackError({ fire: 50, cold: 50 })).toContain('함께')
    for (const { name, attack, coins, cooldown } of Object.values(SKILLS)) {
      expect(attackError(attack), name).toBeNull()
      if (coins === 3) expect([cooldown, Object.keys(attack).every(key => STEADY.includes(key))], name).toEqual([0, true])
    }
  })
  test('숙련도는 쓸수록 오르고 100에서 멈춘다', () => {
    expect(practice(undefined, true)).toBe(2)
    expect(practice(99, false)).toBe(100)
    expect([0, 30, 60, 100].map(points => masteryOf(points).power)).toEqual([0, 1, 2, 3])
  })
})

describe('직업', () => {
  test('모든 스킬은 정확히 한 직업의 것이고, 시작 스킬에는 쉬지 않는 3연타가 있다', () => {
    const all = Object.values(JOBS).flatMap(({ start, learn }) => [...start, ...learn])
    expect(all.sort()).toEqual(Object.keys(SKILLS).sort())
    for (const { start } of Object.values(JOBS)) {
      expect(start.map(id => SKILLS[id].coins)).toEqual([3, 2, 1])
      expect(start.some(id => ['fire', 'cold', 'poison', 'energy'].some(key => SKILLS[id].attack[key]))).toBe(true)
    }
  })
  test('추천 능력치로 캐릭터를 만들 수 있고 전사는 체력이 높다', () => {
    for (const [job, { stats }] of Object.entries(JOBS)) expect(createCharacter({ name: '린', stats, job }).job).toBe(job)
    expect(createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 }, job: 'warrior' }).maxHp).toBe(38)
  })
})
