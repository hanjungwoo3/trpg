// @vitest-environment happy-dom
import { beforeEach, expect, test, vi } from 'vitest'
import { getActions, newGame } from '../src/engine/game.js'
import { createCharacter } from '../src/rules/character.js'
import { findScenario } from '../src/scenarios/index.js'
import { load } from '../src/storage.js'
import { mountApp } from '../src/ui/app.js'
import { dungeonMap, dungeonView, sheet as drawSheet } from '../src/ui/parts.js'
import { showStage } from '../src/ui/stage.js'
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
  mountApp(root, { rng: seeded(4), stage: null })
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
  root.querySelector(`.actions button[value="${id}"]`).click()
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

test('이동 패드는 벽 쪽이 막혀 있고, 스틱을 밀었다 놓으면 그쪽으로 움직인다', () => {
  startGame()
  const pad = id => root.querySelector(`.pad button[value="${id}"]`)
  const open = getActions(scenario, load()).map(action => action.id)
  for (const id of ['move:up', 'move:left', 'move:right', 'move:down']) expect(pad(id).disabled).toBe(!open.includes(id))
  const drag = (x, y) => {
    const stick = root.querySelector('.stick')
    for (const [type, clientX, clientY] of [['pointerdown', 0, 0], ['pointermove', x, y], ['pointerup', x, y]])
      stick.dispatchEvent(new MouseEvent(type, { clientX, clientY }))
  }
  const before = load().dungeon.position
  drag(3, -8)
  expect(load().dungeon.position).toBe(before)
  drag(6, -40)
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

test('행동하면 지난 글은 사라지고 이번 행동의 글만 남는다. 이어할 때도 같다', () => {
  startGame()
  expect(root.querySelector('.log').textContent).toContain('미궁이 생겨났다')
  step()
  const page = () => [...root.querySelectorAll('.log > *')].map(node => node.textContent)
  const shown = page()
  expect(root.querySelector('.log > *').className).toContain('action')
  expect(shown.join()).not.toContain('미궁이 생겨났다')
  mountApp(root)
  button('이어하기').click()
  expect(page()).toEqual(shown)
})

test('화면 버튼만으로 끝까지 진행되고, 끝나면 저장이 지워진다', () => {
  startGame()
  for (let i = 0; i < 2000 && load(); i++) step()
  expect(load()).toBeNull()
  expect(root.querySelector('.ending')).not.toBeNull()
  button('처음으로').click()
  expect(button('이어하기')).toBeUndefined()
})

test('전투의 기술 버튼에 마주 보는 적에게 주는 영향이 나온다', () => {
  startGame()
  for (let i = 0; i < 200 && !load().combat; i++) step()
  const state = load()
  const names = { slash: 'strong', jab: 'weak', gamble: 'heals' }
  state.combat.resist = { slash: -50, pierce: 50, blunt: 100, fire: 200 }
  localStorage.setItem('trpg:save', JSON.stringify({ ...state, skills: Object.keys(names), cooldowns: {} }))
  mountApp(root)
  button('이어하기').click()
  for (const [id, name] of Object.entries(names)) expect(root.querySelector(`button[value="skill:${id}"]`).className).toBe(`skill ${name}`)
  expect(root.querySelector('button[value="skill:slash"]').textContent).toContain('효과 좋음 ×1.5')
  expect(root.querySelector('button[value="defend"] .impact-tag')).toBeNull()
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
  mountApp(root, { rng: seeded(4) })
  startGame()
  const stage = () => document.querySelector('.dice-stage')
  let before = 0
  for (let i = 0; i < 100 && !stage(); i++) {
    before = load().log.length
    step()
  }
  expect(stage()).not.toBeNull()
  expect(root.querySelector('.log').textContent).not.toContain(load().log.at(-1).text)
  press('x')
  expect(stage()).toBeNull()
  expect(root.querySelectorAll('.log > *')).toHaveLength(load().log.length - before)
})

test('합 연출은 코인을 하나씩 뒤집고, 낮은 쪽 코인을 깨뜨린 뒤 끝난다', async () => {
  vi.useFakeTimers()
  const done = vi.fn()
  showStage([{ text: '합', roll: {
    kind: 'clash', success: true, names: ['베기', '갉기'], bases: [4, 3], coins: [4, 2],
    rounds: [{ player: [true, false], enemy: [true], powers: [8, 5], loser: 'enemy' }],
  } }, { text: '베기', roll: { kind: 'strike', success: true, name: '베기', hits: [{ heads: true, damage: 8 }, { heads: true, damage: 7 }], damage: 15 } }], done)
  const powers = () => [...document.querySelectorAll('.power')].map(node => node.textContent)
  expect(powers()).toEqual(['4', '3'])
  await vi.advanceTimersByTimeAsync(150)
  expect(powers()).toEqual(['8', '5'])
  expect(document.querySelectorAll('.coin.heads, .coin.tails')).toHaveLength(2)
  await vi.advanceTimersByTimeAsync(270)
  expect(document.querySelectorAll('.fighter.enemy .coin.broken')).toHaveLength(1)
  await vi.advanceTimersByTimeAsync(1500)
  expect(document.querySelector('.dice-card').textContent).toContain('피해 15')
  expect(done).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1000)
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

test('입체 지도는 바라보는 방향과 상관없이 몬스터를 실제 방향에 세운다', () => {
  const dungeon = {
    floor: 0, size: 2, cells: [0b0110, 0b1100, 0b0001, 0b0001], contents: [null, { monster: 'slime' }, { chest: 'potion' }, null],
    stairs: 3, position: 0, facing: 1, visited: [0],
  }
  const place = (view, selector) => {
    const { style } = view.querySelector(selector).closest('.tile')
    return [style.getPropertyValue('--x'), style.getPropertyValue('--y')].map(Number)
  }
  for (const facing of [0, 1, 2, 3]) {
    const view = dungeonView(scenario, { dungeon: { ...dungeon, facing }, combat: null })
    expect(place(view, '.hero')).toEqual([0, 0])
    expect(place(view, '.thing')).toEqual([1, 0]) // 오른쪽
    expect(place(view, '.box')).toEqual([0, 1]) // 아래
    expect(view.getAttribute('aria-label')).toBe('오른쪽에 통통 슬라임, 아래에 상자')
    expect(view.querySelectorAll('.tile')).toHaveLength(3) // 꺾인 곳 너머의 3번 칸은 보이지 않는다.
  }
  dungeon.contents[1] = { monster: 'nopicture' }
  const noPicture = { ...scenario, monsters: { nopicture: { name: '?', face: '(ghost)' } } }
  expect(dungeonView(noPicture, { dungeon, combat: null }).querySelector('.thing').textContent).toBe('(ghost)')
})

test('그림 없이 글자로 그리고, 몬스터마다 얼굴과 등장 글이 있다', () => {
  for (const [id, { name, face, text }] of Object.entries(scenario.monsters)) {
    expect(text.length, id).toBeGreaterThan(15)
    expect(face.length, id).toBeLessThanOrEqual(13)
    const dungeon = { size: 1, cells: [0], contents: [{ monster: id }], stairs: 0, position: 0, facing: 0, visited: [0] }
    const view = dungeonView(scenario, { dungeon, combat: { name, skills: [] } })
    expect(view.querySelector('.foe').textContent).toBe(face)
    expect(view.querySelector('img')).toBeNull()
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
  const boxes = gift => [...draw(gift).querySelectorAll('.stat-box')].map(box => box.textContent.replace(box.querySelector('.perk').textContent, ''))
  expect(boxes()).toEqual(['힘 2', '민첩 2', '지혜 2'])
  expect(boxes({ name: 'x', text: 'x', stats: { wits: 1 } })).toEqual(['힘 2', '민첩 2', '지혜 3 ▲1'])
  expect(boxes({ name: 'x', text: 'x', stats: { might: -1 } })).toEqual(['힘 1 ▼1', '민첩 2', '지혜 2'])
  expect(draw().textContent).toContain('아직 없음')
  const text = draw(undefined, ['potion', 'potion', 'sword']).textContent
  expect(text).toContain('체력 30/30')
  expect(text).toContain('딸기 물약 ×2 회복 4d4+6')
  expect(text).toContain('반짝이는 검 피해 +2')
})

test('망가지거나 버전이 다른 저장은 무시한다', () => {
  localStorage.setItem('trpg:save', '{oops')
  expect(load()).toBeNull()
  localStorage.setItem('trpg:save', '{"version":0}')
  expect(load()).toBeNull()
})
