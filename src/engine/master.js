import { STATS } from '../rules/character.js'
import { neighbor, shuffle } from '../rules/maze.js'
import { applyEffects } from './effects.js'
import { moveHint, rollStat } from './moves.js'
import { gainXp } from './rewards.js'
import { addLog, changeSanity } from './state.js'

/**
 * 미리 써 둔 마스터. 시나리오의 stories(모험의 배경)와 events(방의 사건)를 골라 진행한다.
 * 둘 다 없는 시나리오에서는 아무 일도 하지 않고 난수도 쓰지 않는다.
 */

/** 이만큼 움직일 때마다 배경의 위험이 한 단계 다가온다. */
export const DANGER_PACE = 60
const MISS_XP = 1

const pick = (list, rng) => list[Math.floor(rng() * list.length)]
export const storyOf = (scenario, state) => (state.story ? scenario.stories[state.story.id] : null)

export function startStory(scenario, state, rng) {
  if (!scenario.stories) return
  const id = pick(Object.keys(scenario.stories), rng)
  state.story = { id, clock: 0, stage: 0, bossHp: 0, seen: [] }
  const { name, intro, danger } = scenario.stories[id]
  addLog(state, 'text', `「${name}」 ${intro}`)
  addLog(state, 'system', `움직일수록 위험이 다가온다: ${danger}`)
}

/** 이 층에 놓을 사건. 배경의 사건 하나와, 아직 안 나온 공용 사건 count개. */
export function drawEvents(scenario, state, floor, count, rng) {
  if (!scenario.events || !count) return []
  const reserved = Object.values(scenario.stories ?? {}).flatMap(story => story.events)
  const seen = state.story?.seen ?? []
  const open = Object.keys(scenario.events).filter(id => !reserved.includes(id) && !seen.includes(id))
  const own = storyOf(scenario, state)?.events[floor]
  const drawn = [...(own ? [own] : []), ...shuffle(open, rng).slice(0, count)]
  state.story?.seen.push(...drawn)
  return drawn
}

/** 한 걸음 움직였을 때, 또는 사건이 시간을 앞당겼을 때(steps) 위험을 진행한다. */
export function advanceDanger(scenario, state, steps, rng) {
  const story = storyOf(scenario, state)
  if (!story || state.story.stage >= story.steps.length) return
  state.story.clock += steps
  while (state.story.clock >= DANGER_PACE && state.story.stage < story.steps.length) {
    state.story.clock -= DANGER_PACE
    const { text, effects } = story.steps[state.story.stage++]
    addLog(state, 'danger', `${story.danger} ${state.story.stage}/${story.steps.length}: ${text}`)
    applyMasterEffects(scenario, state, effects, rng)
  }
}

/** 배경에 맞춘 보스의 등장 글과 체력. 다른 몬스터는 그대로 돌려준다. */
export function dressGuardian(scenario, state, id) {
  const monster = scenario.monsters[id]
  const text = storyOf(scenario, state)?.guardians[id]
  if (!text) return monster
  return { ...monster, text, hp: Math.round(monster.hp * (1 + state.story.bossHp / 100)) }
}

/** 이겼을 때의 뒷이야기. 위험이 끝까지 진행됐으면 달라지고, 배경이 없으면 null. */
export function storyEnding(scenario, state) {
  const story = storyOf(scenario, state)
  return story && (state.story.stage < story.steps.length ? story.victory : story.late)
}

/** 서 있는 칸의 사건. 어려운 선택이 남아 있으면 그 사건이다. */
export const eventHere = (scenario, { contents, position, dilemma }) => scenario.events?.[dilemma?.event ?? contents[position]?.event]

export function describeEvent(scenario, state) {
  const { name, text } = eventHere(scenario, state.dungeon)
  addLog(state, 'text', `[${name}] ${text}`)
}

/** 어려운 선택이 걸려 있으면 그것만, 아니면 이 칸에서 할 수 있는 일. */
export function eventActions(scenario, state) {
  const { dilemma } = state.dungeon
  if (dilemma) return dilemmaOf(scenario, dilemma).map(({ label }, i) => ({ id: `choose:${i}`, label }))
  return (eventHere(scenario, state.dungeon)?.options ?? []).flatMap(({ label, stat, item }, i) => {
    if (item && !state.character.items.includes(item)) return []
    if (!stat) return [{ id: `event:${i}`, label, success: 100 }]
    const { hint, success } = moveHint(state, stat)
    return [{ id: `event:${i}`, label: label + hint, success }]
  })
}

const dilemmaOf = (scenario, { event, option }) => scenario.events[event].options[option].partial.choose

export function takeEventAction(scenario, state, actionId, rng) {
  const { dungeon } = state
  const [kind, index] = actionId.split(':')
  if (kind === 'choose') {
    const chosen = dilemmaOf(scenario, dungeon.dilemma)[index]
    dungeon.dilemma = null
    return resolveEvent(scenario, state, chosen, rng)
  }
  const id = dungeon.contents[dungeon.position].event
  const { name, options } = scenario.events[id]
  const option = options[index]
  dungeon.contents[dungeon.position] = null
  dungeon.solved = true
  if (!option.stat) return resolveEvent(scenario, state, option.done, rng)
  const { tier } = rollStat(state, `${name} · ${STATS[option.stat]}`, option.stat, rng)
  if (option[tier].choose) dungeon.dilemma = { event: id, option: Number(index) }
  resolveEvent(scenario, state, option[tier], rng)
  if (tier === 'miss') learnFromMiss(state, rng)
}

/** 실패에서도 배운다. 쓰러졌으면 배울 틈이 없다. */
export function learnFromMiss(state, rng) {
  if (state.character.hp > 0) gainXp(state, MISS_XP, rng, '실패에서 배웠다. ')
}

function resolveEvent(scenario, state, { text, effects = [] }, rng) {
  addLog(state, 'text', text)
  applyMasterEffects(scenario, state, effects, rng)
}

/** 던전에서만 쓰는 효과. 나머지 효과는 effects.js가 맡는다. */
const MASTER_EFFECTS = {
  sanity: (scenario, state, amount) => changeSanity(state, amount),
  delay: (scenario, state, steps) => {
    if (!isDangerLeft(scenario, state)) return
    state.story.clock -= steps
    addLog(state, 'system', `위험이 ${steps}걸음 멀어졌다.`)
  },
  hasten: (scenario, state, steps, rng) => {
    if (!isDangerLeft(scenario, state)) return
    addLog(state, 'system', `시간이 흘러 위험이 ${steps}걸음 가까워졌다.`)
    advanceDanger(scenario, state, steps, rng)
  },
  bossHp: (scenario, state, percent) => {
    if (!state.story) return
    state.story.bossHp += percent
    addLog(state, 'system', `남은 보스의 체력 ${percent > 0 ? '+' : ''}${percent}%`)
  },
  reveal: (scenario, state) => {
    const { dungeon } = state
    dungeon.known = dungeon.contents.flatMap((content, i) => (content?.chest || content?.event || i === dungeon.stairs || i === dungeon.keyAt ? [i] : []))
    addLog(state, 'system', `지도에 사건과 계단${dungeon.keyAt == null ? '' : ', 숨겨진 열쇠'}의 위치가 표시되었다.`)
  },
  spawn: (scenario, state, count, rng) => {
    const { dungeon } = state
    const { monsters } = scenario.scenes[state.sceneId].dungeon.floors[dungeon.floor]
    const near = [dungeon.position, dungeon.previous, ...[0, 1, 2, 3].map(dir => neighbor(dungeon.size, dungeon.position, dir))]
    const free = dungeon.visited.filter(i => !dungeon.contents[i] && i !== dungeon.stairs && !near.includes(i))
    const placed = shuffle(free, rng).slice(0, count)
    for (const index of placed) dungeon.contents[index] = { monster: pick(monsters, rng) }
    if (placed.length) addLog(state, 'system', `지나온 길에 몬스터 ${placed.length}마리가 나타났다.`)
  },
}

const isDangerLeft = (scenario, state) => state.story && state.story.stage < storyOf(scenario, state).steps.length

export function applyMasterEffects(scenario, state, effects, rng) {
  for (const effect of effects) {
    applyEffects(scenario, state, [effect], rng)
    if (state.character.hp === 0) return
    for (const [key, value] of Object.entries(effect)) MASTER_EFFECTS[key]?.(scenario, state, value, rng)
    if (effect.fight) state.dungeon.ambush = effect.fight
  }
}

export const MASTER_EFFECT_KEYS = [...Object.keys(MASTER_EFFECTS), 'fight']
