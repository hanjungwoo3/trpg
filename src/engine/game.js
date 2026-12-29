import { josa } from '../josa.js'
import { rollCheck } from '../rules/check.js'
import { STATS, maxHpFor } from '../rules/character.js'
import { enemyAttack, playerAttack } from '../rules/combat.js'
import { rollDice, rollDie } from '../rules/dice.js'
import { dungeonAct, dungeonActions, enterFloor, fleeDungeonFight, winDungeonFight } from './dungeon.js'
import { addItem, addLog, checkHint, heal, healActions, hurt, logCheck, playerCheck, removeItem, startCombat, useItem } from './state.js'

/**
 * 게임 진행. 내보내는 함수는 받은 state를 바꾸지 않고 새 state를 돌려준다.
 * state는 그대로 JSON으로 저장되므로 함수나 클래스 인스턴스를 넣지 않는다.
 */
export const STATE_VERSION = 7
/** 직접 행동을 이만큼 해야 운명의 주사위를 한 번 쓸 수 있다. */
export const FATE_COST = 3
export const MAX_FATE_POINTS = 3

/** gift는 randomGift가 돌려준 선물. 없으면 생략한다. */
export function newGame(scenario, character, gift, rng = Math.random) {
  const state = {
    version: STATE_VERSION,
    scenarioId: scenario.id,
    sceneId: null,
    character: structuredClone(character),
    flags: [],
    level: 1,
    xp: 0,
    levelUps: 0,
    fatePoints: 0,
    fateCharge: 0,
    curse: null,
    gift: gift ? { name: gift.name, text: gift.text, bad: !!gift.bad, stats: { ...gift.stats } } : null,
    combat: null,
    dungeon: null,
    ended: false,
    log: [],
  }
  if (gift) applyGift(state, gift)
  enterScene(scenario, state, scenario.start, rng)
  if (gift) addLog(state, gift.bad ? 'gift bad' : 'gift', `주사위의 ${gift.bad ? '심술' : '선물'}: ${gift.name} (${gift.text})`)
  return state
}

function applyGift(state, gift) {
  const { character } = state
  for (const [key, amount] of Object.entries(gift.stats ?? {})) raiseStat(character, key, amount)
  character.maxHp += gift.maxHp ?? 0
  character.hp = character.maxHp
  state.fatePoints += gift.fatePoints ?? 0
  if (gift.fateReady) state.fateCharge = FATE_COST
  if (gift.curse) state.curse = { ...gift.curse }
}

/** 능력치를 바꾸고, 힘에 따라 달라지는 최대 체력도 맞춘다. */
function raiseStat(character, key, amount) {
  const before = maxHpFor(character.stats)
  character.stats[key] += amount
  const change = maxHpFor(character.stats) - before
  character.maxHp += change
  character.hp += change
}

/** 지금 고를 수 있는 행동 목록. 화면은 이 목록만 그리고, 고른 id를 act에 넘긴다. */
export function getActions(scenario, state) {
  if (state.ended) return []
  const scene = scenario.scenes[state.sceneId]
  if (state.combat) {
    const { attackLabel, flee } = scene.combat ?? { flee: state.combat.flee && { dc: state.combat.flee } }
    const actions = [{ id: 'attack', label: `${attackLabel ?? '공격한다'} [명중 판정: ${state.combat.defense} 이상 성공]` }, ...healActions(scenario, state)]
    if (flee) actions.push({ id: 'flee', label: `도망친다${checkHint('agility', flee.dc)}` })
    return actions
  }
  if (state.levelUps)
    return Object.entries(STATS).map(([key, label]) => ({ id: `level:${key}`, label: `${josa(label, '을', '를')} 1 올린다` }))
  if (state.dungeon) return dungeonActions(scenario, state)
  return scene.choices.flatMap((choice, index) => {
    if (!meets(choice.requires, state)) return []
    const check = choice.check ? checkHint(choice.check.stat, choice.check.dc) : ''
    return [{ id: `choice:${index}`, label: choice.label + check }]
  })
}

/** 플레이어가 직접 고른 행동. 운명의 주사위를 쓸 턴이 1 쌓인다. */
export function act(scenario, previous, actionId, rng = Math.random) {
  const state = perform(scenario, previous, actionId, rng)
  if (!isIdle(previous, state)) state.fateCharge = Math.min(FATE_COST, state.fateCharge + 1)
  return state
}

/** 던전에서 새 칸을 밟지도 싸우지도 않은 행동. 제자리를 오가며 턴을 모으지 못하게 한다. */
function isIdle(previous, state) {
  if (!previous.dungeon || previous.combat) return false
  const { floor, visited } = previous.dungeon
  return state.dungeon?.floor === floor && state.dungeon.visited.length === visited.length
}

function perform(scenario, previous, actionId, rng) {
  const action = getActions(scenario, previous).find(a => a.id === actionId)
  if (!action) throw new Error(`지금 할 수 없는 행동: ${actionId}`)
  const state = structuredClone(previous)
  addLog(state, 'action', action.label)

  if (state.combat) combatTurn(scenario, state, actionId, rng)
  else if (state.levelUps) {
    state.levelUps--
    raiseStat(state.character, actionId.slice('level:'.length), 1)
  } else if (state.dungeon) {
    dungeonAct(scenario, state, actionId, rng)
    if (state.character.hp === 0) die(scenario, state, rng)
  } else {
    const choice = scenario.scenes[state.sceneId].choices[Number(actionId.split(':')[1])]
    if (choice.check) {
      const { stat, dc, success, failure } = choice.check
      const result = playerCheck(state, `${STATS[stat]} 판정`, penalty => rollCheck(state.character.stats[stat] - penalty, dc, rng))
      resolve(scenario, state, result.success ? success : failure, rng)
    } else {
      resolve(scenario, state, choice, rng)
    }
  }
  return state
}

/** 운명의 주사위 상태. 고를 것이 둘 이상인 전투 밖 장면이 아니면 null. */
export function getFate(scenario, state) {
  const sides = state.combat ? 0 : getActions(scenario, state).length
  return sides >= 2 ? { sides, charge: state.fateCharge, ready: state.fateCharge >= FATE_COST } : null
}

/** 모은 턴을 모두 쓰고 선택지 수만큼의 면을 가진 주사위를 굴려, 나온 번호의 행동을 한다. 운명점 1점을 먼저 받는다. */
export function actByFate(scenario, previous, rng = Math.random) {
  const fate = getFate(scenario, previous)
  if (!fate?.ready) throw new Error('지금은 운명의 주사위를 굴릴 수 없음')
  const { sides } = fate
  const die = rollDie(sides, rng)
  const state = structuredClone(previous)
  state.fateCharge = 0
  addLog(state, 'roll', `운명의 주사위: d${sides}(${die}) → ${die}번 선택`, { die, fate: true, mine: true })
  if (state.fatePoints < MAX_FATE_POINTS) {
    state.fatePoints++
    addLog(state, 'system', `운명점 +1 (${state.fatePoints}/${MAX_FATE_POINTS})`)
  }
  return perform(scenario, state, getActions(scenario, state)[die - 1].id, rng)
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
  if (state.character.hp <= 0) return die(scenario, state, rng)
  enterScene(scenario, state, outcome.next, rng)
}

function applyEffect(scenario, state, effect, rng) {
  if (effect.damage) hurt(state, rollDice(effect.damage, rng))
  if (effect.heal) heal(state, rollDice(effect.heal, rng))
  if (effect.addItem) addItem(scenario, state, effect.addItem)
  if (effect.removeItem) removeItem(state, effect.removeItem)
  if (effect.setFlag && !state.flags.includes(effect.setFlag)) state.flags.push(effect.setFlag)
}

function enterScene(scenario, state, sceneId, rng) {
  const scene = scenario.scenes[sceneId]
  state.sceneId = sceneId
  state.combat = null
  state.dungeon = null
  addLog(state, 'text', scene.text)
  if (scene.combat) startCombat(state, scene.combat.enemy)
  if (scene.dungeon) enterFloor(scenario, state, 0, rng)
  if (scene.ending) {
    state.ended = true
    addLog(state, 'ending', `[끝] ${scene.ending}`)
  }
}

function die(scenario, state, rng) {
  enterScene(scenario, state, scenario.deathScene, rng)
}

function combatTurn(scenario, state, actionId, rng) {
  const { character, combat: enemy } = state
  const fixed = scenario.scenes[state.sceneId].combat
  const equipped = bonus => character.items.reduce((sum, id) => sum + (scenario.items[id][bonus] ?? 0), 0)

  if (actionId === 'attack') {
    let damage
    playerCheck(state, '공격', penalty => {
      const result = playerAttack(character, enemy, rng, { penalty, weapon: equipped('weapon') })
      damage = result.damage
      return result.check
    })
    if (damage) {
      enemy.hp = Math.max(0, enemy.hp - damage)
      addLog(state, 'system', `${enemy.name}에게 피해 ${damage} (${enemy.hp}/${enemy.maxHp})`)
    }
    if (enemy.hp === 0) {
      const outcome = fixed ? fixed.win : winDungeonFight(scenario, state)
      if (outcome) resolve(scenario, state, outcome, rng)
      return
    }
  } else if (actionId === 'flee') {
    const dc = fixed ? fixed.flee.dc : enemy.flee
    const check = playerCheck(state, '도주', penalty => rollCheck(character.stats.agility - penalty, dc, rng))
    if (check.success) return fixed ? resolve(scenario, state, fixed.flee, rng) : fleeDungeonFight(state)
  } else {
    useItem(scenario, state, actionId, rng)
  }

  const { check, damage } = enemyAttack(enemy, character, rng, equipped('armor'))
  logCheck(state, `${enemy.name}의 공격`, check)
  if (damage) hurt(state, damage)
  if (character.hp === 0) die(scenario, state, rng)
}
