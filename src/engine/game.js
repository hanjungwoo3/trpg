import { rollCheck } from '../rules/check.js'
import { STATS } from '../rules/character.js'
import { enemyAttack, playerAttack } from '../rules/combat.js'
import { rollDice } from '../rules/dice.js'

/**
 * 게임 진행. 모든 함수는 받은 state를 바꾸지 않고 새 state를 돌려준다.
 * state는 그대로 JSON으로 저장되므로 함수나 클래스 인스턴스를 넣지 않는다.
 */
export const STATE_VERSION = 1

export function newGame(scenario, character) {
  const state = {
    version: STATE_VERSION,
    scenarioId: scenario.id,
    sceneId: null,
    character: structuredClone(character),
    flags: [],
    combat: null,
    ended: false,
    log: [],
  }
  enterScene(scenario, state, scenario.start)
  return state
}

/** 지금 고를 수 있는 행동 목록. 화면은 이 목록만 그리고, 고른 id를 act에 넘긴다. */
export function getActions(scenario, state) {
  if (state.ended) return []
  const scene = scenario.scenes[state.sceneId]
  if (state.combat) {
    const actions = [{ id: 'attack', label: '공격한다' }]
    for (const [itemId, item] of Object.entries(scenario.items)) {
      const count = state.character.items.filter(i => i === itemId).length
      if (item.heal && count)
        actions.push({ id: `use:${itemId}`, label: `${item.name} 사용 (${count}개)` })
    }
    if (scene.combat.flee) actions.push({ id: 'flee', label: `도망친다 [민첩 ${scene.combat.flee.dc}]` })
    return actions
  }
  return scene.choices.flatMap((choice, index) => {
    if (!meets(choice.requires, state)) return []
    const check = choice.check ? ` [${STATS[choice.check.stat]} ${choice.check.dc}]` : ''
    return [{ id: `choice:${index}`, label: choice.label + check }]
  })
}

export function act(scenario, previous, actionId, rng = Math.random) {
  const action = getActions(scenario, previous).find(a => a.id === actionId)
  if (!action) throw new Error(`지금 할 수 없는 행동: ${actionId}`)
  const state = structuredClone(previous)
  addLog(state, 'action', action.label)

  if (state.combat) {
    combatTurn(scenario, state, actionId, rng)
  } else {
    const choice = scenario.scenes[state.sceneId].choices[Number(actionId.split(':')[1])]
    if (choice.check) {
      const { stat, dc, success, failure } = choice.check
      const result = rollCheck(state.character.stats[stat], dc, rng)
      logCheck(state, `${STATS[stat]} 판정`, result)
      resolve(scenario, state, result.success ? success : failure, rng)
    } else {
      resolve(scenario, state, choice, rng)
    }
  }
  return state
}

function meets(requires, state) {
  if (!requires) return true
  const { item, flag, notFlag } = requires
  return (
    (!item || state.character.items.includes(item)) &&
    (!flag || state.flags.includes(flag)) &&
    (!notFlag || !state.flags.includes(notFlag))
  )
}

/** 결과(outcome) 적용: 글 출력 → 효과 → 사망 확인 → 다음 장면. */
function resolve(scenario, state, outcome, rng) {
  if (outcome.text) addLog(state, 'text', outcome.text)
  for (const effect of outcome.effects ?? []) applyEffect(scenario, state, effect, rng)
  if (state.character.hp <= 0) return die(scenario, state)
  enterScene(scenario, state, outcome.next)
}

function applyEffect(scenario, state, effect, rng) {
  const { character } = state
  if (effect.damage) {
    const amount = rollDice(effect.damage, rng)
    character.hp = Math.max(0, character.hp - amount)
    addLog(state, 'system', `체력 -${amount} (${character.hp}/${character.maxHp})`)
  }
  if (effect.heal) heal(state, rollDice(effect.heal, rng))
  if (effect.addItem) {
    character.items.push(effect.addItem)
    addLog(state, 'system', `획득: ${scenario.items[effect.addItem].name}`)
  }
  if (effect.removeItem) removeItem(state, effect.removeItem)
  if (effect.setFlag && !state.flags.includes(effect.setFlag)) state.flags.push(effect.setFlag)
}

function heal(state, amount) {
  const { character } = state
  character.hp = Math.min(character.maxHp, character.hp + amount)
  addLog(state, 'system', `체력 회복 (${character.hp}/${character.maxHp})`)
}

function removeItem(state, itemId) {
  const index = state.character.items.indexOf(itemId)
  if (index >= 0) state.character.items.splice(index, 1)
}

function enterScene(scenario, state, sceneId) {
  const scene = scenario.scenes[sceneId]
  state.sceneId = sceneId
  state.combat = null
  addLog(state, 'text', scene.text)
  if (scene.combat) {
    const { enemy } = scene.combat
    state.combat = { ...enemy, maxHp: enemy.hp }
    addLog(state, 'system', `전투 시작: ${enemy.name} (체력 ${enemy.hp})`)
  }
  if (scene.ending) {
    state.ended = true
    addLog(state, 'ending', `[끝] ${scene.ending}`)
  }
}

function die(scenario, state) {
  enterScene(scenario, state, scenario.deathScene)
}

function combatTurn(scenario, state, actionId, rng) {
  const { character, combat: enemy } = state
  const { win, flee } = scenario.scenes[state.sceneId].combat

  if (actionId === 'attack') {
    const { check, damage } = playerAttack(character, enemy, rng)
    logCheck(state, '공격', check)
    if (damage) {
      enemy.hp = Math.max(0, enemy.hp - damage)
      addLog(state, 'system', `${enemy.name}에게 피해 ${damage} (${enemy.hp}/${enemy.maxHp})`)
    }
    if (enemy.hp === 0) return resolve(scenario, state, win, rng)
  } else if (actionId === 'flee') {
    const check = rollCheck(character.stats.agility, flee.dc, rng)
    logCheck(state, '도주', check)
    if (check.success) return resolve(scenario, state, flee, rng)
  } else {
    const itemId = actionId.slice('use:'.length)
    removeItem(state, itemId)
    heal(state, rollDice(scenario.items[itemId].heal, rng))
  }

  const { check, damage } = enemyAttack(enemy, character, rng)
  logCheck(state, `${enemy.name}의 공격`, check)
  if (damage) {
    character.hp = Math.max(0, character.hp - damage)
    addLog(state, 'system', `체력 -${damage} (${character.hp}/${character.maxHp})`)
  }
  if (character.hp === 0) die(scenario, state)
}

function logCheck(state, label, { roll, modifier, total, dc, success }) {
  const verdict = success ? '성공' : '실패'
  addLog(state, 'roll', `${label}: d20(${roll}) + ${modifier} = ${total} / 목표 ${dc} → ${verdict}`)
}

function addLog(state, type, text) {
  state.log.push({ type, text })
}
