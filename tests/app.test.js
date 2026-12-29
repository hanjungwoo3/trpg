// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { findScenario } from '../src/scenarios/index.js'
import { load } from '../src/storage.js'
import { mountApp } from '../src/ui/app.js'
import { showDice } from '../src/ui/dice.js'
import { dungeonMap, dungeonView, sheet as drawSheet } from '../src/ui/parts.js'
import { dungeonBot, seeded } from './helpers.js'

const scenario = findScenario('dungeon')
let root
const button = text => [...root.querySelectorAll('button')].find(b => b.textContent.includes(text))
const press = key => {
  const event = new KeyboardEvent('keydown', { key, cancelable: true })
  document.dispatchEvent(event)
  return event
}

beforeEach(() => {
  localStorage.clear()
  root = document.createElement('main')
  document.body.replaceChildren(root)
  mountApp(root, { rng: seeded(7), dice: null })
})

function typeName(name) {
  const input = root.querySelector('input')
  input.value = name
  input.dispatchEvent(new Event('input'))
}

function startGame(name = '린') {
  button('새 게임').click()
  typeName(name)
  button('모험을 시작한다').click()
}

/** 자동 플레이어가 고른 행동의 버튼을 누른다. */
function step() {
  const actions = getActions(scenario, load())
  const id = dungeonBot(actions, load())
  root.querySelectorAll('.actions button')[actions.findIndex(action => action.id === id)].click()
}

test('이름이 없거나 점수가 남으면 시작할 수 없다', () => {
  button('새 게임').click()
  typeName('')
  expect(button('모험을 시작한다').disabled).toBe(true)
  typeName('린')
  expect(button('모험을 시작한다').disabled).toBe(false)
  root.querySelector('[aria-label="힘 내리기"]').click()
  expect(root.textContent).toContain('남은 점수: 1')
  expect(button('모험을 시작한다').disabled).toBe(true)
})

test('이름의 HTML은 글자 그대로 나온다', () => {
  startGame('<b>x</b>')
  expect(root.querySelector('b')).toBeNull()
  expect(root.textContent).toContain('<b>x</b>')
})

test('무작위 이름이 채워져 바로 시작할 수 있고, 다시 뽑으면 바뀐다', () => {
  button('새 게임').click()
  const input = root.querySelector('input')
  const first = input.value
  expect(first).not.toBe('')
  button('다른 이름').click()
  expect(input.value).not.toBe(first)
  const name = input.value
  button('모험을 시작한다').click()
  expect(load().character.name).toBe(name)
})

test('능력치를 주사위에 맡기면 고칠 수 없고, 선물이 기록과 상태창에 나온다', () => {
  button('새 게임').click()
  button('능력치를 주사위에').click()
  expect(button('능력치를 주사위에').disabled).toBe(true)
  expect([...root.querySelectorAll('.stat button')].every(b => b.disabled)).toBe(true)
  button('모험을 시작한다').click()
  expect(root.querySelector('.log .gift').textContent).toMatch(/주사위의 (선물|심술)/)
  expect(root.querySelector('.sheet .gift-chip').textContent).toContain(load().gift.name)
})

test('직접 나누면 선물이 없다', () => {
  startGame()
  expect(root.querySelector('.gift')).toBeNull()
})

test('방향키로 움직이고 화면은 스크롤되지 않는다', () => {
  startGame()
  const before = load().dungeon.position
  expect(press('ArrowUp').defaultPrevented).toBe(true)
  expect(load().dungeon.position).not.toBe(before)
})

test('진행이 저장되고, 새로 열면 이어서 한다', () => {
  startGame()
  step()
  const saved = load()
  mountApp(root)
  button('이어하기').click()
  expect(load()).toEqual(saved)
  expect(root.querySelector('.map')).not.toBeNull()
})

test('화면 버튼만으로 끝까지 진행되고, 끝나면 저장이 지워진다', () => {
  startGame()
  for (let i = 0; i < 2000 && load(); i++) step()
  expect(load()).toBeNull()
  expect(root.querySelector('.ending')).not.toBeNull()
  button('처음으로').click()
  expect(button('이어하기')).toBeUndefined()
})

test('턴을 모으면 0번 키로 운명의 주사위를 굴린다', () => {
  startGame()
  expect(button('운명의 주사위: 0/3턴').disabled).toBe(true)
  press('0')
  expect(load().fatePoints).toBe(0)
  for (let i = 0; i < 100 && !button('운명의 주사위 굴리기'); i++) step()
  press('0')
  expect(load().fateCharge).toBe(0)
  expect(root.querySelector('.roll.fate')).not.toBeNull()
})

test('판정이 있는 행동은 큰 주사위를 보여 준 뒤 결과를 그리고, 아무 키로 건너뛴다', () => {
  mountApp(root, { rng: seeded(7) })
  startGame()
  const stage = () => document.querySelector('.dice-stage')
  for (let i = 0; i < 100 && !stage(); i++) step()
  expect(stage()).not.toBeNull()
  const drawn = root.querySelectorAll('.log > *').length
  expect(load().log.length).toBeGreaterThan(drawn)
  press('x')
  expect(stage()).toBeNull()
  expect(root.querySelectorAll('.log > *')).toHaveLength(load().log.length)
})

test('큰 주사위는 굴린 순서대로 결과를 보여 주고 끝난다', () => {
  vi.useFakeTimers()
  const done = vi.fn()
  showDice([
    { text: '공격: d20(3) + 2 = 5 / 목표 9 → 실패', roll: { die: 3, success: false } },
    { text: '공격: d20(15) + 2 = 17 / 목표 9 → 성공', roll: { die: 15, success: true } },
  ], done)
  const card = document.querySelector('.dice-card')
  expect(card.textContent).not.toContain('실패')
  vi.advanceTimersByTime(800)
  expect(card.querySelector('.d20').textContent).toBe('3')
  expect(card.textContent).toContain('실패')
  vi.advanceTimersByTime(1550)
  expect(card.querySelector('.d20').textContent).toBe('15')
  expect(done).not.toHaveBeenCalled()
  vi.advanceTimersByTime(800)
  expect(done).toHaveBeenCalledOnce()
  expect(document.querySelector('.dice-stage')).toBeNull()
  vi.useRealTimers()
})

test('지도는 막다른 골목과 안 가 본 길을 표시한다', () => {
  const map = dungeonMap({
    size: 2, cells: [0b0110, 0b1100, 0b0001, 0b0001], contents: [null, null, null, null],
    stairs: 3, position: 0, facing: 1, visited: [0, 2],
  })
  const cells = [...map.querySelectorAll('.cell')]
  expect(cells.map(cell => cell.textContent)).toEqual(['▶', '?', '×', ''])
  expect(cells[2].className).toBe('cell seen dead-end wall-e wall-s wall-w')
})

test('1인칭 화면은 벽, 옆길, 앞쪽의 몬스터를 그린다', () => {
  const dungeon = {
    size: 2, cells: [0b0110, 0b1100, 0b0001, 0b0001], contents: [null, { monster: 'slime' }, null, null],
    stairs: 3, position: 0, facing: 1, visited: [0],
  }
  const kinds = view => [...view.children].map(node => node.className)
  const view = dungeonView(scenario, { dungeon, combat: null })
  // 동쪽: 왼쪽은 벽, 오른쪽은 옆길. 한 칸 앞에 슬라임이 있고 그 뒤가 벽이다.
  expect(kinds(view)).toEqual(['wall side', 'wall opening', 'wall side', 'wall opening', 'wall front', 'thing'])
  expect(view.querySelector('.thing img').getAttribute('src')).toBeTruthy()
  dungeon.contents[1] = { monster: 'ghost' }
  const noPicture = { ...scenario, monsters: { ghost: { face: '(ghost)' } } }
  expect(dungeonView(noPicture, { dungeon, combat: null }).querySelector('.thing').textContent).toBe('(ghost)')
  expect(view.getAttribute('aria-label')).toBe('1칸 앞이 벽')
  expect(kinds(dungeonView(scenario, { dungeon: { ...dungeon, facing: 0 }, combat: null }))).toEqual(['wall side', 'wall opening', 'wall front'])
})

test('모든 몬스터에 그림이 있다', () => {
  for (const [id, { name }] of Object.entries(scenario.monsters)) {
    const dungeon = { size: 1, cells: [0], contents: [{ monster: id }], stairs: 0, position: 0, facing: 0, visited: [0] }
    expect(dungeonView(scenario, { dungeon, combat: { name } }).querySelector('.foe img'), id).not.toBeNull()
  }
})

test('상태창에 체력, 아이템 개수와 효과, 선물로 바뀐 능력치가 나온다', () => {
  const character = createCharacter({ name: '린', stats: { might: 2, agility: 2, wits: 2 } })
  const draw = (gift, items = []) => {
    const node = document.createElement('div')
    const state = newGame(scenario, character, gift, seeded(1))
    state.character.items = items
    node.append(...drawSheet(scenario, state))
    return node
  }
  const boxes = gift => [...draw(gift).querySelectorAll('.stat-box')].map(box => box.textContent)
  expect(boxes()).toEqual(['힘 2', '민첩 2', '지혜 2'])
  expect(boxes({ name: 'x', text: 'x', stats: { wits: 1 } })).toEqual(['힘 2', '민첩 2', '지혜 3 ▲1'])
  expect(boxes({ name: 'x', text: 'x', stats: { might: -1 } })).toEqual(['힘 1 ▼1', '민첩 2', '지혜 2'])
  expect(draw().textContent).toContain('아직 없음')
  const text = draw(undefined, ['potion', 'potion', 'sword']).textContent
  expect(text).toContain('체력 18/18')
  expect(text).toContain('딸기 물약 ×2 회복 2d4+4')
  expect(text).toContain('반짝이는 검 피해 +2')
})

test('망가지거나 버전이 다른 저장은 무시한다', () => {
  localStorage.setItem('trpg:save', '{oops')
  expect(load()).toBeNull()
  localStorage.setItem('trpg:save', '{"version":0}')
  expect(load()).toBeNull()
})
