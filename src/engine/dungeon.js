import { josa } from '../josa.js'
import { rollDice, rollDie } from '../rules/dice.js'
import { distances, generateMaze, isDeadEnd, isOpen, neighbor, shuffle } from '../rules/maze.js'
import { restAlly } from './ally.js'
import { cheapestFood, startCombat } from './combat.js'
import { applyEffects } from './effects.js'
import { findGear } from './gear.js'
import { MAX_BOND } from '../rules/allies.js'
import { readWeakness } from '../rules/elements.js'
import { RACES } from '../rules/races.js'
import { advanceDanger, applyMasterEffects, describeEvent, dressGuardian, drawEvents, eventActions, learnFromMiss, startStory, storyEnding, takeEventAction } from './master.js'
import { fulfill, moveHint, rollStat } from './moves.js'
import { gainXp, rewardRelic } from './rewards.js'
import { addItem, addLog, eat, foodActions, heal, healActions, hurt, removeItem, useItem, walkHungry, weaken } from './state.js'

/** 상자의 자물쇠. 대가가 있는 성공은 가볍게, 실패는 크게 찔린다. 어느 쪽이든 상자는 열린다. */
const CHEST = {
  full: { text: '바늘을 살짝 밀어내자 상자가 얌전히 열린다.' },
  partial: { text: '따끔! 바늘에 살짝 찔렸지만 상자는 열렸다.', damage: '1d4' },
  miss: { text: '바늘이 우수수 튀어나온다! 상자는 너덜너덜해진 채 열렸다.', damage: '2d4', debility: 'agility' },
}
/** 상자는 지혜로 연다. 도적은 손재주(민첩)로 연다. */
const chestStat = state => (state.character.job === 'rogue' ? 'agility' : 'wits')

/** 야영하는 동안 위험이 다가오는 걸음 수. */
const CAMP_STEPS = 10

/** 지도를 기준으로 한 이동. 위쪽이 언제나 북쪽(dir 0)이고, 움직인 쪽을 바라보게 된다. */
const MOVES = [
  { id: 'move:up', dir: 0, label: '↑ 위로 간다', name: '위' },
  { id: 'move:left', dir: 3, label: '← 왼쪽으로 간다', name: '왼쪽' },
  { id: 'move:right', dir: 1, label: '→ 오른쪽으로 간다', name: '오른쪽' },
  { id: 'move:down', dir: 2, label: '↓ 아래로 간다', name: '아래' },
]

/** 몬스터가 한 번에 움직일 확률과, 처음 자리에서 벗어날 수 있는 거리(걸음). */
const PATROL = { chance: 0.5, range: 2 }

/** 처음 밟는 칸에서 d6이 이 눈 이상이면 몬스터나 상자가 나온다. */
const APPEAR = 5
/** 이미 지나온 빈칸을 다시 밟을 때 떠돌이 몬스터가 나올 확률. 층에 정해진 수와 상관없이 계속 나오는 대신 경험치는 절반이다. */
const WANDER = 0.08

/** 명성 높은 몬스터의 체력과 경험치 배수. */
const RENOWN = { hp: 1.5, xp: 2 }

/** 이긴 몬스터가 방어구를 떨어뜨릴 확률. 층에 gear가 있을 때만 굴린다. */
const GEAR_DROP = 0.08

/** 이긴 몬스터와 연 상자에서 음식이 덤으로 나올 확률. */
const SNACK = { monster: 0.2, chest: 0.4 }

const floorsOf = (scenario, state) => scenario.scenes[state.sceneId].dungeon.floors
const pathsOf = ({ cells, position }) => MOVES.filter(move => isOpen(cells, position, move.dir))

/** 이 층의 열쇠를 아직 못 찾아 계단을 내려갈 수 없는지. */
const isLocked = ({ dungeon }) => (dungeon.keyAt ?? null) !== null

export function enterFloor(scenario, state, floor, rng) {
  const config = floorsOf(scenario, state)[floor]
  const { size } = config
  const cells = generateMaze(size, rng)
  const start = Math.floor(rng() * cells.length)
  const steps = distances(size, cells, start)
  const stairs = steps.indexOf(Math.max(...steps))

  const contents = Array(cells.length).fill(null)
  const free = shuffle(cells.map((_, i) => i).filter(i => i !== start && i !== stairs), rng)
  if (floor === 0) startStory(scenario, state, rng)
  for (const event of drawEvents(scenario, state, floor, config.eventCount, rng)) contents[free.pop()] = { event }
  // 다음 층이 있으면 빈칸 하나에 열쇠를 숨긴다. keyAt은 숨긴 칸이고, 찾았거나 필요 없으면 null이다.
  const keyAt = floor < floorsOf(scenario, state).length - 1 ? (free.pop() ?? null) : null
  // 몬스터와 상자는 미리 놓지 않는다. 섞어 둔 순서대로, 처음 밟는 칸의 기척 판정에 걸릴 때마다 하나씩 나온다.
  const monsters = Array.from({ length: config.monsterCount }, () => ({ monster: config.monsters[Math.floor(rng() * config.monsters.length)] }))
  const pending = shuffle([...config.chests.map(chest => ({ chest })), ...monsters], rng)
  if (config.guardian) contents[stairs] = { monster: config.guardian }

  const facing = [0, 1, 2, 3].find(dir => isOpen(cells, start, dir))
  state.dungeon = { floor, size, cells, contents, stairs, position: start, previous: start, facing, visited: [start], known: [], pending, dilemma: null, keyAt, hasKey: false }
  addLog(state, 'text', `[${config.name}] ${config.text}`)
  if (isLocked(state)) addLog(state, 'system', '아래층으로 가는 문은 잠겨 있다. 이 층 어딘가에 숨겨진 열쇠를 찾아야 한다.')
  describePaths(state)
}

export function dungeonActions(scenario, state) {
  const { dungeon } = state
  const events = eventActions(scenario, state)
  if (dungeon.dilemma) return events
  const actions = pathsOf(dungeon).map(({ id, label }) => ({ id, label }))
  if (dungeon.contents[dungeon.position]?.chest)
    actions.unshift({ id: 'open', label: '상자를 연다' + moveHint(state, chestStat(state)).hint })
  if (dungeon.position === dungeon.stairs && !isLocked(state)) actions.unshift({ id: 'descend', label: '계단을 내려간다' })
  if (!dungeon.surveyed) actions.push({ id: 'survey', label: '주위를 살핀다' + moveHint(state, 'wits').hint })
  if (canCamp(scenario, state)) actions.push({ id: 'camp', label: `야영한다 (${scenario.items[cheapestFood(scenario, state)].name} 1개, 체력 절반 회복)` })
  return [...events, ...actions, ...(state.character.hp < state.character.maxHp ? healActions(scenario, state) : []), ...foodActions(scenario, state)]
}

export function dungeonAct(scenario, state, actionId, rng) {
  const { dungeon } = state
  if (actionId === 'descend') enterFloor(scenario, state, dungeon.floor + 1, rng)
  else if (actionId === 'open') openChest(scenario, state, rng)
  else if (actionId === 'survey') survey(scenario, state, rng)
  else if (actionId === 'camp') camp(scenario, state, rng)
  else if (actionId.startsWith('use:')) useItem(scenario, state, actionId, rng)
  else if (/^(event|choose):/.test(actionId)) {
    takeEventAction(scenario, state, actionId, rng)
    if (dungeon.ambush) {
      dungeon.contents[dungeon.position] = { monster: dungeon.ambush }
      delete dungeon.ambush
      if (state.character.hp > 0) meetMonster(scenario, state, rng)
    }
  } else {
    dungeon.facing = MOVES.find(move => move.id === actionId).dir
    dungeon.previous = dungeon.position
    dungeon.position = neighbor(dungeon.size, dungeon.position, dungeon.facing)
    walkHungry(state)
    if (state.character.hp === 0) return
    advanceDanger(scenario, state, 1, rng)
    if (state.character.hp === 0) return
    arrive(scenario, state, rng)
  }
}

/** 야영은 빈칸에서 층마다 한 번, 음식이 있고 쉴 까닭이 있을 때만 할 수 있다. */
const canCamp = (scenario, state) => {
  const { dungeon, character } = state
  return !dungeon.camped && !dungeon.contents[dungeon.position] && cheapestFood(scenario, state) !== undefined &&
    (character.hp < character.maxHp || state.debilities.length > 0)
}

/** 살펴보기(층마다 한 번). 성공하면 지도가 드러나고, 완전한 성공이면 다음 판정에 +1을 받는다. */
function survey(scenario, state, rng) {
  state.dungeon.surveyed = true
  const { tier } = rollStat(state, '살펴보기', 'wits', rng)
  if (tier === 'miss') {
    addLog(state, 'text', '너무 두리번거렸다. 어둠 속에서 누군가와 눈이 마주쳤다.')
    applyMasterEffects(scenario, state, [{ spawn: 1 }], rng)
    return learnFromMiss(state, rng)
  }
  addLog(state, 'text', '발자국과 바람의 방향을 읽자 이 층의 모습이 머릿속에 그려진다.')
  applyMasterEffects(scenario, state, [{ reveal: true }], rng)
  if (tier === 'full') gainForward(state)
  const xp = fulfill(state, 'survey')
  if (xp) gainXp(state, xp, rng)
}

function gainForward(state) {
  state.forward = 1
  addLog(state, 'system', '다음 2d6 판정 +1')
}

/** 야영과 불침번. 체력 절반과 쇠약이 낫지만 위험이 다가오고, 불침번에 실패하면 습격당한다. */
function camp(scenario, state, rng) {
  const { dungeon, character } = state
  dungeon.camped = true
  const meal = cheapestFood(scenario, state)
  removeItem(state, meal)
  addLog(state, 'text', '모닥불을 피우고 돌아가며 눈을 붙인다.')
  eat(state, scenario.items[meal].food)
  heal(state, Math.ceil(character.maxHp / 2))
  restAlly(state)
  if (state.debilities.length) {
    state.debilities = []
    addLog(state, 'system', '쇠약이 모두 나았다.')
  }
  advanceDanger(scenario, state, CAMP_STEPS, rng)
  if (character.hp === 0) return
  const { tier } = rollStat(state, '불침번', 'wits', rng)
  if (tier === 'full') {
    addLog(state, 'text', '수상한 그림자를 먼저 알아채고 쫓아 보냈다.')
    return gainForward(state)
  }
  if (tier === 'partial') return addLog(state, 'text', '바스락 소리에 몇 번 깼지만 별일은 없었다.')
  addLog(state, 'text', '깜빡 조는 사이 무언가가 모닥불 옆에 앉아 있다!')
  learnFromMiss(state, rng)
  const { monsters } = floorsOf(scenario, state)[dungeon.floor]
  dungeon.contents[dungeon.position] = { monster: monsters[Math.floor(rng() * monsters.length)] }
  meetMonster(scenario, state, rng)
}

const LOCKED = '아래층으로 가는 문이 굳게 잠겨 있다. 숨겨진 열쇠를 찾아 다시 와야 한다.'

function arrive(scenario, state, rng) {
  const { dungeon } = state
  const isNew = !dungeon.visited.includes(dungeon.position)
  if (isNew) dungeon.visited.push(dungeon.position)
  const foundKey = dungeon.position === dungeon.keyAt
  if (foundKey) {
    Object.assign(dungeon, { keyAt: null, hasKey: true })
    addLog(state, 'gift', '벽돌 틈에서 무언가 반짝인다. 열쇠를 찾았다! 이제 아래층으로 가는 문을 열 수 있다.')
  }
  let content = dungeon.contents[dungeon.position]
  if (content?.monster) return meetMonster(scenario, state, rng)
  if (patrol(scenario, state, rng)) {
    addLog(state, 'text', '순찰하던 몬스터가 모퉁이를 돌아 다가온다!')
    return meetMonster(scenario, state, rng)
  }
  if (!isNew && !content && dungeon.position !== dungeon.stairs && rng() < WANDER) {
    const { monsters } = floorsOf(scenario, state)[dungeon.floor]
    dungeon.contents[dungeon.position] = { monster: monsters[Math.floor(rng() * monsters.length)], wander: true }
    addLog(state, 'text', '지나온 길인데도 낯선 기척이 난다. 떠돌이 몬스터다!')
    return meetMonster(scenario, state, rng)
  }
  if (isNew && !content && !foundKey && dungeon.position !== dungeon.stairs) {
    content = encounter(scenario, state, rng)
    if (content?.monster) return meetMonster(scenario, state, rng)
  }
  if (content?.chest) addLog(state, 'text', '먼지 쌓인 보물 상자가 놓여 있다. 자물쇠에 수상한 바늘이 보인다.')
  else if (content?.event) describeEvent(scenario, state)
  else if (dungeon.position === dungeon.stairs) addLog(state, 'text', isLocked(state) ? LOCKED : '아래층으로 내려가는 계단을 찾았다!')
  else if (isNew && !foundKey) {
    const { flavor } = floorsOf(scenario, state)[dungeon.floor]
    addLog(state, 'text', flavor[Math.floor(rng() * flavor.length)])
  }
  describePaths(state)
}

/** 처음 밟은 빈칸의 기척 판정. 나오면 그 칸에 다음 몬스터나 상자를 놓고 돌려준다. 더 나올 것이 없으면 굴리지 않는다. */
function encounter(scenario, state, rng) {
  const { dungeon } = state
  const { contents, position, pending } = dungeon
  if (!pending?.length) return null
  const die = rollDie(6, rng)
  const content = die >= APPEAR ? pending.pop() : null
  addLog(state, 'system', `기척 판정: d6(${die}) → ${content ? (content.monster ? '몬스터!' : '보물 상자!') : '아무도 없다'}`)
  if (!content) return null
  const { groupMax = 1, renowned } = floorsOf(scenario, state)[dungeon.floor]
  if (content.monster && renowned && rng() < renowned) content.renowned = true
  if (content.monster && groupMax > 1) {
    // 무리는 앞으로 나올 몬스터를 당겨 와서 만든다. 그래서 한 층에 나오는 몬스터의 수는 그대로다.
    const group = []
    for (let size = 1 + Math.floor(rng() * groupMax); group.length < size - 1; ) {
      const at = pending.findLastIndex(next => next.monster)
      if (at < 0) break
      group.push(...pending.splice(at, 1))
    }
    if (group.length) content.group = group
  }
  contents[position] = content
  return content
}

/**
 * 플레이어가 한 걸음 걸을 때마다 몬스터도 처음 자리(home) 근처를 돌아다닌다. 플레이어에게 닿으면 true.
 * 방금 지나온 칸(previous)은 도망칠 자리라서 들어가지 않는다. 보스와 still인 몬스터는 자리를 지킨다. step은 방금 움직인 방향이고 화면에서만 쓴다.
 */
function patrol(scenario, { dungeon }, rng) {
  const { size, cells, contents, stairs, position, previous } = dungeon
  const walkers = contents.flatMap((content, index) => (content?.monster && index !== stairs && !scenario.monsters[content.monster].still ? [index] : []))
  for (const index of walkers) {
    const monster = contents[index]
    delete monster.step
    if (rng() >= PATROL.chance) continue
    monster.home ??= index
    const steps = distances(size, cells, monster.home)
    const open = [0, 1, 2, 3].filter(dir => {
      const next = isOpen(cells, index, dir) ? neighbor(size, index, dir) : null
      return next !== null && !contents[next] && next !== stairs && next !== previous && steps[next] <= PATROL.range
    })
    if (!open.length) continue
    monster.step = open[Math.floor(rng() * open.length)]
    const next = neighbor(size, index, monster.step)
    contents[index] = null
    contents[next] = monster
    if (next === position) return true
  }
  return false
}

/** '고블린', 무리면 '고블린 외 1마리' */
export const groupName = (scenario, { monster, renowned, group = [] }) =>
  (renowned ? '명성 높은 ' : '') + scenario.monsters[monster].name + (group.length ? ` 외 ${group.length}마리` : '')

function meetMonster(scenario, state, rng) {
  const { dungeon } = state
  const { group = [], ...leader } = dungeon.contents[dungeon.position]
  const isBoss = dungeon.position === dungeon.stairs
  const [enemy, ...mates] = [leader, ...group].map(({ monster: id, hp, renowned }) => {
    const { text, look, still, ...monster } = isBoss ? dressGuardian(scenario, state, id) : scenario.monsters[id]
    if (renowned) Object.assign(monster, { name: `명성 높은 ${monster.name}`, hp: Math.round(monster.hp * RENOWN.hp), xp: monster.xp * RENOWN.xp })
    return { ...monster, id, left: hp, ...(leader.wander && { xp: Math.ceil(monster.xp / 2) }) }
  })
  introduce(state, enemy, isBoss ? dressGuardian(scenario, state, leader.monster) : scenario.monsters[leader.monster])
  if (leader.renowned) addLog(state, 'danger', '벽보에서 본 얼굴이다. 소문으로만 듣던 이름난 녀석이다! 이기면 유물을 얻는다.')
  if (mates.length) addLog(state, 'text', '혼자가 아니다! 뒤에서 기척이 이어진다.')
  for (const mate of mates) introduce(state, mate, scenario.monsters[mate.id])
  startCombat(state, enemy, rng, mates)
  if (leader.hp) addLog(state, 'system', '아까 그 녀석이다! 아직 지쳐 있다.')
}

/** 마스터가 몬스터를 소개한다. 등장 글, 생김새, 겉에서 읽어 낸 약점의 차례다. */
function introduce(state, { name, race, resist }, { text, look }) {
  addLog(state, 'text', [text, look].filter(Boolean).join(' '))
  const hint = readWeakness({ resist })
  if (race) addLog(state, 'system', `${name} [${RACES[race].name}]${hint ? ` ${hint}` : ''}`)
}

function describePaths(state) {
  const { cells, position } = state.dungeon
  const paths = pathsOf(state.dungeon)
  const names = moves => moves.map(move => move.name).join(', ')
  if (isDeadEnd(cells, position)) {
    addLog(state, 'system', `막다른 골목이다. 길은 ${names(paths)}뿐이다.`)
    return
  }
  const walls = MOVES.filter(move => !paths.includes(move))
  addLog(state, 'system', `길: ${names(paths)}` + (walls.length ? ` · 벽: ${names(walls)}` : ''))
}

function openChest(scenario, state, rng) {
  const { dungeon, character } = state
  const { chest } = dungeon.contents[dungeon.position]
  dungeon.contents[dungeon.position] = null
  const { tier } = rollStat(state, '함정 해제', chestStat(state), rng)
  dungeon.looted = true
  const { text, damage, debility } = CHEST[tier]
  addLog(state, 'text', text)
  if (damage) hurt(state, rollDice(damage, rng))
  if (character.hp === 0) return
  if (debility) weaken(state, debility)
  applyEffects(scenario, state, [['relic', 'gear'].includes(chest) ? { [chest]: true } : { addItem: chest }], rng)
  findSnack(scenario, state, SNACK.chest, rng)
  if (tier === 'miss') learnFromMiss(state, rng)
}

function findSnack(scenario, state, chance, rng) {
  const { snacks } = scenario.scenes[state.sceneId].dungeon
  if (snacks && rng() < chance) addItem(scenario, state, snacks[Math.floor(rng() * snacks.length)])
}

/** 몬스터를 쓰러뜨린 뒤 처리. 마지막 층의 수호자였으면 던전의 승리 결과를, 아니면 null을 돌려준다. */
export function winDungeonFight(scenario, state, rng) {
  const { dungeon, combat } = state
  const { renowned } = dungeon.contents[dungeon.position]
  addLog(state, 'text', `${josa(combat.name, '을', '를')} 물리쳤다!`)
  dungeon.contents[dungeon.position] = null
  state.combat = null
  if (dungeon.position === dungeon.stairs && dungeon.floor === floorsOf(scenario, state).length - 1) {
    const { win } = scenario.scenes[state.sceneId].dungeon
    return { ...win, text: [win.text, storyEnding(scenario, state)].filter(Boolean).join('\n\n') }
  }
  gainXp(state, combat.xp, rng)
  findSnack(scenario, state, SNACK.monster, rng)
  if (floorsOf(scenario, state)[dungeon.floor].gear && rng() < GEAR_DROP) findGear(scenario, state, rng)
  if (renowned) rewardRelic(state, rng)
  if (dungeon.position === dungeon.stairs) {
    addLog(state, 'text', '아래층으로 내려가는 계단이 드러났다! 그 앞에 보스가 아끼던 보물이 놓여 있다.')
    if (isLocked(state)) addLog(state, 'text', LOCKED)
    rewardRelic(state, rng)
    reviewFloor(state, rng)
  }
  describePaths(state)
  return null
}

/** 한 층을 마치며 돌아본다. 그렇다고 답할 수 있는 것마다 경험치 1. 동료와의 유대도 깊어진다. */
function reviewFloor(state, rng) {
  const { dungeon, ally } = state
  const answers = [dungeon.solved && '새로운 것을 배웠다', '강한 적을 이겼다', dungeon.looted && '보물을 찾았다'].filter(Boolean)
  gainXp(state, answers.length, rng, `층을 마치며: ${answers.join(', ')}. `)
  if (ally && ally.bond < MAX_BOND) {
    ally.bond++
    addLog(state, 'gift', `${josa(ally.name, '과', '와')}의 유대가 깊어졌다. (${ally.bond}/${MAX_BOND})`)
  }
}

/** 애완동물이 더 줄 수 있는 피해의 한계. */
const MAX_PET = 4

/** 협상으로 적을 돌려보낸다. 친구가 되면(friends) 이긴 것과 같은 경험치를 받는다. */
export function settleDungeonFight(state, friends, rng) {
  const { dungeon, combat } = state
  const xp = [combat, ...combat.others].reduce((sum, unit) => sum + unit.xp, 0)
  addLog(state, 'text', friends ? `${josa(combat.name, '이', '가')} 배를 두드리며 손을 흔든다. 친구가 되었다!` : `${josa(combat.name, '이', '가')} 음식을 받아 들고 못 이기는 척 물러난다.`)
  dungeon.contents[dungeon.position] = null
  state.combat = null
  if (friends && state.character.job === 'tamer') {
    state.pet = { name: combat.name, bonus: Math.max(state.pet?.bonus ?? 0, Math.min(MAX_PET, Math.ceil(combat.xp / 2))) }
    addLog(state, 'gift', `${josa(combat.name, '이', '가')} 새 애완동물이 되었다! (무는 피해 d4 +${state.pet.bonus})`)
  }
  const earned = (friends ? xp : 0) + fulfill(state, 'parley')
  if (earned) gainXp(state, earned, rng)
  describePaths(state)
}

/** 온 길로 물러난다. 몬스터는 깎인 체력 그대로 그 자리에 남는다. */
export function fleeDungeonFight(state) {
  const { dungeon, combat } = state
  const { home, wander, renowned } = dungeon.contents[dungeon.position]
  const [leader, ...group] = [combat, ...combat.others].map(({ id, hp }) => ({ monster: id, hp }))
  dungeon.contents[dungeon.position] = { ...leader, ...(home !== undefined && { home }), ...(wander && { wander }), ...(renowned && { renowned }), ...(group.length && { group }) }
  state.combat = null
  dungeon.facing = (dungeon.facing + 2) % 4
  ;[dungeon.position, dungeon.previous] = [dungeon.previous, dungeon.position]
  addLog(state, 'text', '재빨리 왔던 길로 되돌아 나왔다.')
  describePaths(state)
}
