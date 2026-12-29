import { josa } from '../josa.js'
import { rollCheck } from '../rules/check.js'
import { rollDice } from '../rules/dice.js'
import { distances, generateMaze, isDeadEnd, isOpen, neighbor, shuffle } from '../rules/maze.js'
import { offerRelics } from '../rules/relics.js'
import { startCombat } from './combat.js'
import { gainRelic, rewardLevel, rewardRelic } from './rewards.js'
import { addItem, addLog, checkHint, healActions, hurt, playerCheck, useItem } from './state.js'

const CHEST = { stat: 'wits', dc: 12, damage: '1d4' }

/** 지도를 기준으로 한 이동. 위쪽이 언제나 북쪽(dir 0)이고, 움직인 쪽을 바라보게 된다. */
const MOVES = [
  { id: 'move:up', dir: 0, label: '↑ 위로 간다', name: '위' },
  { id: 'move:left', dir: 3, label: '← 왼쪽으로 간다', name: '왼쪽' },
  { id: 'move:right', dir: 1, label: '→ 오른쪽으로 간다', name: '오른쪽' },
  { id: 'move:down', dir: 2, label: '↓ 아래로 간다', name: '아래' },
]

const floorsOf = (scenario, state) => scenario.scenes[state.sceneId].dungeon.floors
const pathsOf = ({ cells, position }) => MOVES.filter(move => isOpen(cells, position, move.dir))

export const xpToNext = level => level * 6

export function enterFloor(scenario, state, floor, rng) {
  const config = floorsOf(scenario, state)[floor]
  const { size } = config
  const cells = generateMaze(size, rng)
  const start = Math.floor(rng() * cells.length)
  const steps = distances(size, cells, start)
  const stairs = steps.indexOf(Math.max(...steps))

  const contents = Array(cells.length).fill(null)
  const free = shuffle(cells.map((_, i) => i).filter(i => i !== start && i !== stairs), rng)
  for (const chest of config.chests) contents[free.pop()] = { chest }
  for (let i = 0; i < config.monsterCount; i++)
    contents[free.pop()] = { monster: config.monsters[Math.floor(rng() * config.monsters.length)] }
  if (config.guardian) contents[stairs] = { monster: config.guardian }

  const facing = [0, 1, 2, 3].find(dir => isOpen(cells, start, dir))
  state.dungeon = { floor, size, cells, contents, stairs, position: start, previous: start, facing, visited: [start] }
  addLog(state, 'text', `[${config.name}] ${config.text}`)
  describePaths(state)
}

export function dungeonActions(scenario, state) {
  const { dungeon } = state
  const actions = pathsOf(dungeon).map(({ id, label }) => ({ id, label }))
  if (dungeon.contents[dungeon.position]?.chest)
    actions.unshift({ id: 'open', label: '상자를 연다' + checkHint(CHEST.stat, CHEST.dc) })
  if (dungeon.position === dungeon.stairs) actions.unshift({ id: 'descend', label: '계단을 내려간다' })
  return [...actions, ...(state.character.hp < state.character.maxHp ? healActions(scenario, state) : [])]
}

export function dungeonAct(scenario, state, actionId, rng) {
  const { dungeon } = state
  if (actionId === 'descend') enterFloor(scenario, state, dungeon.floor + 1, rng)
  else if (actionId === 'open') openChest(scenario, state, rng)
  else if (actionId.startsWith('use:')) useItem(scenario, state, actionId, rng)
  else {
    dungeon.facing = MOVES.find(move => move.id === actionId).dir
    dungeon.previous = dungeon.position
    dungeon.position = neighbor(dungeon.size, dungeon.position, dungeon.facing)
    arrive(scenario, state, rng)
  }
}

function arrive(scenario, state, rng) {
  const { dungeon } = state
  const isNew = !dungeon.visited.includes(dungeon.position)
  if (isNew) dungeon.visited.push(dungeon.position)
  const content = dungeon.contents[dungeon.position]
  if (content?.monster) {
    const { text, ...monster } = scenario.monsters[content.monster]
    addLog(state, 'text', text)
    startCombat(state, monster, rng)
    if (content.hp) {
      state.combat.hp = content.hp
      addLog(state, 'system', `아까 그 녀석이다! 아직 지쳐 있다. (체력 ${content.hp}/${monster.hp})`)
    }
    return
  }
  if (content?.chest) addLog(state, 'text', '먼지 쌓인 보물 상자가 놓여 있다. 자물쇠에 수상한 바늘이 보인다.')
  else if (dungeon.position === dungeon.stairs) addLog(state, 'text', '아래층으로 내려가는 계단을 찾았다!')
  else if (isNew) {
    const { flavor } = floorsOf(scenario, state)[dungeon.floor]
    addLog(state, 'text', flavor[Math.floor(rng() * flavor.length)])
  }
  describePaths(state)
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
  const check = playerCheck(state, '함정 해제', penalty => rollCheck(character.stats[CHEST.stat] - penalty, CHEST.dc, rng))
  addLog(state, 'text', check.success ? '바늘을 살짝 밀어내자 상자가 얌전히 열린다.' : '따끔! 바늘에 찔렸지만 상자는 열렸다.')
  if (!check.success) hurt(state, rollDice(CHEST.damage, rng))
  if (character.hp === 0) return
  if (chest === 'relic') gainRelic(state, offerRelics(state.relics, 1, rng)[0])
  else addItem(scenario, state, chest)
}

/** 몬스터를 쓰러뜨린 뒤 처리. 마지막 층의 수호자였으면 던전의 승리 결과를, 아니면 null을 돌려준다. */
export function winDungeonFight(scenario, state, rng) {
  const { dungeon, combat } = state
  addLog(state, 'text', `${josa(combat.name, '을', '를')} 물리쳤다!`)
  dungeon.contents[dungeon.position] = null
  state.combat = null
  if (dungeon.position === dungeon.stairs && dungeon.floor === floorsOf(scenario, state).length - 1)
    return scenario.scenes[state.sceneId].dungeon.win
  gainXp(state, combat.xp, rng)
  if (dungeon.position === dungeon.stairs) {
    addLog(state, 'text', '아래층으로 내려가는 계단이 드러났다! 그 앞에 보스가 아끼던 보물이 놓여 있다.')
    rewardRelic(state, rng)
  }
  describePaths(state)
  return null
}

/** 온 길로 물러난다. 몬스터는 깎인 체력 그대로 그 자리에 남는다. */
export function fleeDungeonFight(state) {
  const { dungeon, combat } = state
  dungeon.contents[dungeon.position].hp = combat.hp
  state.combat = null
  dungeon.facing = (dungeon.facing + 2) % 4
  ;[dungeon.position, dungeon.previous] = [dungeon.previous, dungeon.position]
  addLog(state, 'text', '재빨리 왔던 길로 되돌아 나왔다.')
  describePaths(state)
}

function gainXp(state, amount, rng) {
  const { character } = state
  state.xp += amount
  addLog(state, 'system', `경험치 +${amount}`)
  while (state.xp >= xpToNext(state.level)) {
    state.xp -= xpToNext(state.level)
    state.level++
    character.maxHp += 5
    character.hp = Math.min(character.maxHp, character.hp + Math.ceil(character.maxHp / 2))
    addLog(state, 'gift', `레벨 업! 레벨 ${state.level} (최대 체력 +5, 체력 절반 회복)`)
    rewardLevel(state, rng)
  }
}
