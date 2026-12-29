import { STATS, STAT_MAX } from './character.js'

/**
 * 능력치를 주사위에 맡긴 모험가가 받는 선물. bad는 나쁜 선물이다.
 * anyStat은 무작위 능력치 하나를 그만큼 바꾼다. curse는 처음 몇 번의 내 판정에 벌점을 준다.
 */
export const GIFTS = [
  { name: '행운의 동전', text: '운명점 +1', fatePoints: 1 },
  { name: '튼튼한 부적', text: '최대 체력 +3', maxHp: 3 },
  { name: '별빛 물약', anyStat: 1 },
  { name: '빠른 모래시계', text: '운명의 주사위를 바로 쓸 수 있음', fateReady: true },
  { name: '구멍 난 신발', text: '최대 체력 -3', maxHp: -3, bad: true },
  { name: '김빠진 물약', anyStat: -1, bad: true },
  { name: '검은 고양이의 하품', text: '처음 3번의 내 판정 -2', curse: { checks: 3, penalty: 2 }, bad: true },
]

/** 선물 하나를 뽑는다. 능력치 선물은 바꿀 수 있는 능력치 중에서 대상까지 정해 돌려준다. */
export function randomGift(stats, rng = Math.random) {
  const { anyStat, ...gift } = GIFTS[Math.floor(rng() * GIFTS.length)]
  if (!anyStat) return gift
  const keys = Object.keys(STATS).filter(key => (anyStat > 0 ? stats[key] < STAT_MAX : stats[key] > 0))
  const key = keys[Math.floor(rng() * keys.length)]
  return { ...gift, text: `${STATS[key]} ${anyStat > 0 ? '+' : ''}${anyStat}`, stats: { [key]: anyStat } }
}
