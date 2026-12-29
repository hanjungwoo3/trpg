import { act, actByFate, FATE_COST, getActions, getFate, MAX_FATE_POINTS, newGame } from '../engine/game.js'
import { STATS, STAT_MAX, STAT_POINTS, createCharacter, randomStats, validateCharacter } from '../rules/character.js'
import { randomGift } from '../rules/gifts.js'
import { randomName } from '../rules/names.js'
import { findScenario, scenarios } from '../scenarios/index.js'
import { clearSave, load, save } from '../storage.js'
import { el } from './dom.js'
import { movePad } from './pad.js'
import { animateEntries, logEntry, sheet } from './parts.js'
import { showStage } from './stage.js'

const ARROWS = { ArrowUp: 'move:up', ArrowLeft: 'move:left', ArrowRight: 'move:right', ArrowDown: 'move:down' }

/** stage는 주사위와 합의 연출 함수. null이면 연출 없이 바로 결과를 그린다(테스트용). */
export function mountApp(root, { rng = Math.random, stage = showStage } = {}) {
  let onKey = null
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    if (onKey?.(event.key)) event.preventDefault()
  })

  function showTitle() {
    onKey = null
    const saved = load()
    root.className = 'cover'
    root.replaceChildren(
      el('h1', {}, '텍스트 TRPG'),
      el('p', { className: 'tagline' }, '주사위를 쥔 자여, 이야기를 펼쳐라'),
      saved && !saved.ended
        ? el('button', { onclick: () => showGame(findScenario(saved.scenarioId), saved) },
            `이어하기: ${saved.character.name}`)
        : '',
      ...scenarios.map(scenario =>
        el('button', { onclick: () => showCreate(scenario) }, `새 게임: ${scenario.title}`)),
    )
  }

  function showCreate(scenario) {
    onKey = null
    const stats = Object.fromEntries(Object.keys(STATS).map(key => [key, 2]))
    const name = el('input', { id: 'name', maxLength: 20, autocomplete: 'off', value: randomName(rng) })
    const reroll = el('button', {
      type: 'button',
      onclick: () => {
        name.value = randomName(rng, name.value)
        refresh()
      },
    }, '다른 이름')
    const remaining = el('p', { 'aria-live': 'polite' })
    const start = el('button', { type: 'submit' }, '모험을 시작한다')

    // 결과를 고치거나 다시 굴릴 수 없고, 좋거나 나쁜 선물을 받는다. 되돌리려면 돌아가기로 나간다.
    let rolled = false
    const rollStats = el('button', {
      type: 'button',
      className: 'fate',
      onclick: () => {
        Object.assign(stats, randomStats(rng))
        rolled = true
        refresh()
        for (const { value } of rows) value.classList.add('rolled')
        start.focus()
      },
    }, '능력치를 주사위에 맡긴다 (선물 또는 심술)')
    const rollNote = el('p', { className: 'system', 'aria-live': 'polite' })

    const rows = Object.entries(STATS).map(([key, label]) => {
      const value = el('output', {})
      const change = delta => () => {
        stats[key] += delta
        refresh()
      }
      const minus = el('button', { type: 'button', 'aria-label': `${label} 내리기`, onclick: change(-1) }, '-')
      const plus = el('button', { type: 'button', 'aria-label': `${label} 올리기`, onclick: change(1) }, '+')
      return { key, value, minus, plus, node: el('div', { className: 'stat' }, el('span', {}, label), minus, value, plus) }
    })

    function refresh() {
      const left = STAT_POINTS - Object.values(stats).reduce((a, b) => a + b, 0)
      remaining.textContent = `남은 점수: ${left}`
      for (const { key, value, minus, plus } of rows) {
        value.textContent = stats[key]
        minus.disabled = rolled || stats[key] === 0
        plus.disabled = rolled || stats[key] === STAT_MAX || left === 0
      }
      rollStats.disabled = rolled
      rollNote.textContent = rolled
        ? '운명이 정해졌다! 선물일지 심술일지는 모험을 시작하면 알 수 있다.'
        : '한 번만 굴릴 수 있고, 굴린 뒤에는 고칠 수 없습니다. 좋은 선물도, 나쁜 선물도 나올 수 있습니다.'
      start.disabled = validateCharacter({ name: name.value, stats }) !== null
    }
    name.oninput = refresh

    const form = el('form', {},
      el('label', { htmlFor: 'name' }, '이름'), el('div', { className: 'name-row' }, name, reroll),
      remaining, ...rows.map(row => row.node), rollStats, rollNote, start)
    form.onsubmit = event => {
      event.preventDefault()
      if (start.disabled) return
      const state = newGame(scenario, createCharacter({ name: name.value, stats }), rolled ? randomGift(stats, rng) : undefined, rng)
      save(state)
      showGame(scenario, state)
    }
    root.className = 'cover'
    root.replaceChildren(el('h1', {}, scenario.title),
      el('p', { className: 'tagline' }, '모험가 기록지'), form,
      el('button', { onclick: showTitle }, '돌아가기'))
    refresh()
    name.select() // 바로 입력하면 무작위 이름이 지워지고 새로 써진다.
  }

  function showGame(scenario, initial) {
    let state = initial
    let shown = 0
    const status = el('header', { className: 'sheet', 'aria-label': '상태창' })
    const log = el('section', { className: 'log', role: 'log', 'aria-label': '이야기' })
    const actions = el('nav', { className: 'actions', 'aria-label': '행동' })
    root.className = 'table'
    root.replaceChildren(status, el('div', { className: 'page' }, el('h1', {}, scenario.title), log, actions))

    const choose = id => advance(act(scenario, state, id, rng))
    const trustFate = () => advance(actByFate(scenario, state, rng))

    function advance(next) {
      state = next
      // 연출 도중에 창을 닫아도 결과가 남도록 먼저 저장한다.
      if (state.ended) clearSave()
      else save(state)
      const big = state.log.slice(shown).filter(entry => entry.roll?.stage)
      if (!stage || !big.length) return render()
      actions.inert = true
      const skip = stage(big, () => {
        actions.inert = false
        render()
      })
      onKey = () => {
        skip()
        return true
      }
    }

    function render() {
      status.replaceChildren(...sheet(scenario, state))

      // 새로 생긴 기록만 덧붙여야 화면 낭독기가 지난 이야기를 다시 읽지 않는다.
      const added = state.log.slice(shown).map(logEntry)
      if (shown) animateEntries(added)
      log.append(...added)
      shown = state.log.length

      const available = getActions(scenario, state)
      const isMove = ({ id }) => id.startsWith('move:')
      const moves = available.filter(isMove).map(({ id }) => id)
      const others = available.filter(action => !isMove(action)) // 숫자 키는 이동을 뺀 행동에 붙는다.
      const buttons = others.map(({ id, label, disabled }, i) =>
        el('button', { value: id, disabled: !!disabled, onclick: () => choose(id) }, `${i + 1}. ${label}`))
      const fate = getFate(scenario, state)
      if (fate) {
        const reward = state.fatePoints < MAX_FATE_POINTS ? '운명점 +1' : '운명점 가득 참'
        const label = fate.ready
          ? `0. 운명의 주사위 굴리기 (${reward})`
          : `운명의 주사위: ${fate.charge}/${FATE_COST}턴 모음`
        buttons.push(el('button', { className: 'fate', disabled: !fate.ready, onclick: trustFate }, label))
      }
      if (state.ended) buttons.push(el('button', { onclick: showTitle }, '처음으로'))
      // 이동하다 전투가 시작되면, 연달아 누르던 손가락이 스킬을 누르지 않게 잠깐 막는다(guard).
      actions.classList.toggle('guard', actions.classList.contains('moves') && !moves.length)
      actions.classList.toggle('moves', moves.length > 0)
      if (moves.length) actions.replaceChildren(movePad(moves, choose), el('div', { className: 'pad-side' }, ...buttons))
      else actions.replaceChildren(...buttons)
      actions.scrollTop = 0
      // 처리한 키면 true를 돌려준다. 방향키가 화면까지 움직이지 않게 하기 위해서다.
      onKey = key => {
        if (key === '0' && fate?.ready) {
          trustFate()
          return true
        }
        const action = /^[1-9]$/.test(key) ? others[Number(key) - 1] : available.find(({ id }) => id === ARROWS[key])
        if (action && !action.disabled) choose(action.id)
        return !!action || (state.dungeon !== null && key in ARROWS)
      }
      const focusable = [...buttons, ...actions.querySelectorAll('.pad button')]
      focusable.find(button => !button.disabled)?.focus({ preventScroll: true })
      added[0]?.scrollIntoView({ block: 'start' })
    }
    render()
  }

  showTitle()
}
