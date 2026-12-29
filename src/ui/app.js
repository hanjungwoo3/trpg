import { act, getActions, newGame } from '../engine/game.js'
import { STATS, STAT_MAX, STAT_POINTS, createCharacter, validateCharacter } from '../rules/character.js'
import { findScenario, scenarios } from '../scenarios/index.js'
import { clearSave, load, save } from '../storage.js'
import { el } from './dom.js'

export function mountApp(root, { rng = Math.random } = {}) {
  let onKey = null
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
    onKey?.(event.key)
  })

  function showTitle() {
    onKey = null
    const saved = load()
    root.replaceChildren(
      el('h1', {}, '텍스트 TRPG'),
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
    const name = el('input', { id: 'name', maxLength: 20, autocomplete: 'off' })
    const remaining = el('p', { 'aria-live': 'polite' })
    const start = el('button', { type: 'submit' }, '모험을 시작한다')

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
        minus.disabled = stats[key] === 0
        plus.disabled = stats[key] === STAT_MAX || left === 0
      }
      start.disabled = validateCharacter({ name: name.value, stats }) !== null
    }
    name.oninput = refresh

    const form = el('form', {},
      el('label', { htmlFor: 'name' }, '이름'), name,
      remaining, ...rows.map(row => row.node), start)
    form.onsubmit = event => {
      event.preventDefault()
      if (start.disabled) return
      const state = newGame(scenario, createCharacter({ name: name.value, stats }))
      save(state)
      showGame(scenario, state)
    }
    root.replaceChildren(el('h1', {}, scenario.title), form,
      el('button', { onclick: showTitle }, '돌아가기'))
    refresh()
    name.focus()
  }

  function showGame(scenario, initial) {
    let state = initial
    let shown = 0
    const status = el('header', { className: 'status' })
    const log = el('section', { className: 'log', role: 'log', 'aria-label': '이야기' })
    const actions = el('nav', { className: 'actions', 'aria-label': '행동' })
    root.replaceChildren(status, log, actions)

    function choose(id) {
      state = act(scenario, state, id, rng)
      if (state.ended) clearSave()
      else save(state)
      render()
    }

    function render() {
      const { name, stats, hp, maxHp, items } = state.character
      const statText = Object.entries(STATS).map(([key, label]) => `${label} ${stats[key]}`).join(' · ')
      const itemText = items.map(id => scenario.items[id].name).join(', ') || '없음'
      status.textContent = [
        `${name} | 체력 ${hp}/${maxHp} | ${statText}`,
        `소지품: ${itemText}`,
        state.combat && `적: ${state.combat.name} 체력 ${state.combat.hp}/${state.combat.maxHp}`,
      ].filter(Boolean).join('\n')

      // 새로 생긴 기록만 덧붙여야 화면 낭독기가 지난 이야기를 다시 읽지 않는다.
      const added = state.log.slice(shown).map(({ type, text }) =>
        el('p', { className: type }, type === 'action' ? `> ${text}` : text))
      log.append(...added)
      shown = state.log.length

      const available = getActions(scenario, state)
      const buttons = available.map(({ id, label }, i) =>
        el('button', { onclick: () => choose(id) }, `${i + 1}. ${label}`))
      if (state.ended) buttons.push(el('button', { onclick: showTitle }, '처음으로'))
      actions.replaceChildren(...buttons)
      onKey = key => {
        const action = /^[1-9]$/.test(key) && available[Number(key) - 1]
        if (action) choose(action.id)
      }
      buttons[0]?.focus({ preventScroll: true })
      added[0]?.scrollIntoView({ block: 'start' })
    }
    render()
  }

  showTitle()
}
