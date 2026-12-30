import { isOpen, neighbor } from '../src/rules/maze.js'

/** d20 등에서 원하는 눈이 차례로 나오는 rng. dice(20, 15, 6, 3) → d20=15, d6=3 */
export function dice(...pairs) {
  const values = []
  for (let i = 0; i < pairs.length; i += 2) values.push((pairs[i + 1] - 0.5) / pairs[i])
  return () => {
    if (!values.length) throw new Error('준비한 주사위보다 많이 굴렸음')
    return values.shift()
  }
}

/** 코인 던지기용 rng. 'HT'처럼 앞면 H와 뒷면 T를 차례로 내고, 숫자 쌍은 dice와 같다. */
export function coins(faces, ...pairs) {
  const values = [...faces].map(face => (face === 'H' ? 0 : 0.99))
  const rest = dice(...pairs)
  return () => (values.length ? values.shift() : rest())
}

/** 처음 count번은 first로, 그 뒤로는 rest로 굴리는 rng. */
export function chain(count, first, rest) {
  let used = 0
  return () => (used++ < count ? first() : rest())
}

/** 시드가 같으면 같은 순서로 나오는 난수(mulberry32). */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** 던전을 웬만큼 하는 자동 플레이어. 난이도 확인용으로 다음 행동의 id를 돌려준다. */
export function dungeonBot(actions, state) {
  const has = prefix => actions.find(action => action.id.startsWith(prefix))?.id
  const { hp, maxHp } = state.character
  if (has('bargain:')) return 'bargain:accept'
  if (hp <= maxHp * 0.4 && has('use:potion')) return 'use:potion'
  const meal = actions.find(action => / 먹기 /.test(action.label))
  if (state.food <= 30 && meal) return meal.id
  if (state.combat) return actions.filter(a => a.odds !== undefined && !a.disabled).sort((a, b) => b.odds * b.effect - a.odds * a.effect)[0].id
  if (has('level:')) return ['level:might', 'level:agility', 'level:wits'][state.level % 3]
  if (state.rewards.length) return actions[0].id // 무작위로 나온 첫 번째 스킬이나 유물
  if (has('choose:')) return 'choose:0'
  if (hp <= maxHp * 0.5 && has('camp')) return 'camp'
  if (has('open')) return 'open'
  if (has('event:')) return actions.filter(a => a.id.startsWith('event:')).sort((a, b) => b.success - a.success)[0].id
  return (
    toward(state.dungeon, index => state.dungeon.contents[index]?.chest) ??
    toward(state.dungeon, index => !state.dungeon.visited.includes(index)) ??
    has('descend') ??
    toward(state.dungeon, index => index === state.dungeon.stairs)
  )
}

/** 조건에 맞는 가장 가까운 칸으로 가는 첫 이동의 id. 없으면 undefined. */
function toward({ size, cells, position }, isTarget) {
  const queue = [{ index: position, first: null }]
  const seen = new Set([position])
  for (const { index, first } of queue) {
    if (first !== null && isTarget(index))
      return ['move:up', 'move:right', 'move:down', 'move:left'][first]
    for (let dir = 0; dir < 4; dir++) {
      const next = neighbor(size, index, dir)
      if (!isOpen(cells, index, dir) || seen.has(next)) continue
      seen.add(next)
      queue.push({ index: next, first: first ?? dir })
    }
  }
}
