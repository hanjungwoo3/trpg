import { describe, expect, test } from 'vitest'
import { josa } from '../src/josa.js'
import { createCharacter, randomStats, validateCharacter } from '../src/rules/character.js'
import { rollCheck } from '../src/rules/check.js'
import { enemyAttack, playerAttack } from '../src/rules/combat.js'
import { rollDice } from '../src/rules/dice.js'
import { dice, seeded } from './helpers.js'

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
  test('힘이 최대 체력을 올린다', () => expect(createCharacter({ name: ' 린 ', stats })).toMatchObject({ name: '린', hp: 18, maxHp: 18 }))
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

describe('전투', () => {
  const character = createCharacter({ name: '린', stats })
  const enemy = { defense: 12, attack: 2, damage: '1d4' }
  test('명중하면 1d6 + 힘', () => expect(playerAttack(character, enemy, dice(20, 10, 6, 3)).damage).toBe(5))
  test('힘보다 지혜가 높으면 지혜로 공격한다', () => {
    const clever = createCharacter({ name: '린', stats: { might: 0, agility: 2, wits: 4 } })
    expect(playerAttack(clever, enemy, dice(20, 8, 6, 3)).damage).toBe(7)
  })
  test('치명타는 주사위를 한 번 더', () => expect(playerAttack(character, enemy, dice(20, 20, 6, 3, 6, 4)).damage).toBe(9))
  test('적은 10 + 민첩을 넘겨야 맞힌다', () => {
    expect(enemyAttack(enemy, character, dice(20, 9)).damage).toBe(0)
    expect(enemyAttack(enemy, character, dice(20, 10, 4, 4)).damage).toBe(4)
  })
})

test('받침에 맞는 조사를 붙인다', () => {
  expect(josa('꼬마 용', '을', '를')).toBe('꼬마 용을')
  expect(josa('지혜', '을', '를')).toBe('지혜를')
})
