export const STATS = { might: '힘', agility: '민첩', wits: '지혜' }
export const STAT_POINTS = 6
export const STAT_MAX = 4

export function validateCharacter({ name, stats }) {
  if (!name?.trim()) return '이름을 입력하세요.'
  const values = Object.keys(STATS).map(key => stats[key])
  if (values.some(v => !Number.isInteger(v) || v < 0 || v > STAT_MAX))
    return `능력치는 0부터 ${STAT_MAX}까지입니다.`
  if (values.reduce((a, b) => a + b, 0) !== STAT_POINTS)
    return `능력치 합계는 ${STAT_POINTS}이어야 합니다.`
  return null
}

export function createCharacter({ name, stats }) {
  const error = validateCharacter({ name, stats })
  if (error) throw new Error(error)
  const maxHp = 14 + stats.might * 2
  return { name: name.trim(), stats: { ...stats }, hp: maxHp, maxHp, items: [] }
}
