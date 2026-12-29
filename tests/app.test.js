// @vitest-environment happy-dom
import { beforeEach, expect, test } from 'vitest'
import { load } from '../src/storage.js'
import { mountApp } from '../src/ui/app.js'

let root
const button = text => [...root.querySelectorAll('button')].find(b => b.textContent.includes(text))

beforeEach(() => {
  localStorage.clear()
  root = document.createElement('main')
  document.body.replaceChildren(root)
  mountApp(root, { rng: () => 0.7 })
})

function startGame(name = '린') {
  button('새 게임').click()
  const input = root.querySelector('input')
  input.value = name
  input.dispatchEvent(new Event('input'))
  button('모험을 시작한다').click()
}

test('이름이 없거나 점수가 남으면 시작할 수 없다', () => {
  button('새 게임').click()
  expect(button('모험을 시작한다').disabled).toBe(true)
  const input = root.querySelector('input')
  input.value = '린'
  input.dispatchEvent(new Event('input'))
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

test('진행이 저장되고, 새로 열면 이어서 한다', () => {
  startGame()
  button('곧장 등대로').click()
  expect(load().sceneId).toBe('path')
  mountApp(root)
  button('이어하기').click()
  expect(root.textContent).toContain('바위길을 뛰어 건넌다')
})

test('숫자 키로 행동을 고른다', () => {
  startGame()
  document.dispatchEvent(new KeyboardEvent('keydown', { key: '2' }))
  expect(load().sceneId).toBe('path')
})

test('망가지거나 버전이 다른 저장은 무시한다', () => {
  localStorage.setItem('trpg:save', '{oops')
  expect(load()).toBeNull()
  localStorage.setItem('trpg:save', '{"version":0}')
  expect(load()).toBeNull()
})
