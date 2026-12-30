import { JOBS } from './jobs.js'

export const STATS = { might: '힘', agility: '민첩', wits: '지혜' }
export const STAT_POINTS = 6
export const STAT_MAX = 4

/** 능력치 점수를 1점씩 무작위로 나눈다. 최대치에 이른 능력치는 건너뛴다. */
export function randomStats(rng = Math.random) {
  const stats = Object.fromEntries(Object.keys(STATS).map(key => [key, 0]))
  for (let i = 0; i < STAT_POINTS; i++) {
    const open = Object.keys(stats).filter(key => stats[key] < STAT_MAX)
    stats[open[Math.floor(rng() * open.length)]]++
  }
  return stats
}

export function validateCharacter({ name, stats }) {
  if (!name?.trim()) return '이름을 입력하세요.'
  const values = Object.keys(STATS).map(key => stats[key])
  if (values.some(v => !Number.isInteger(v) || v < 0 || v > STAT_MAX))
    return `능력치는 0부터 ${STAT_MAX}까지입니다.`
  if (values.reduce((a, b) => a + b, 0) !== STAT_POINTS)
    return `능력치 합계는 ${STAT_POINTS}이어야 합니다.`
  return null
}

export const maxHpFor = stats => 26 + stats.might * 2

/** job은 JOBS의 id. 없으면 특기도 직업 스킬도 없는 모험가다. */
export function createCharacter({ name, stats, job = null, alignment = null }) {
  const error = validateCharacter({ name, stats })
  if (error) throw new Error(error)
  const maxHp = maxHpFor(stats) + (JOBS[job]?.maxHp ?? 0)
  return { name: name.trim(), job, alignment, stats: { ...stats }, hp: maxHp, maxHp, items: [] }
}
