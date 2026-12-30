import { ATTACKS, resistances } from './elements.js'

/** 방어구를 입는 부위. 부위마다 하나만 입는다. */
export const SLOTS = { head: '머리', body: '몸통', arms: '팔', legs: '다리' }

/** 부위 하나가 막을 수 있는 피해의 한계(%). */
const MAX_BLOCK = 75

/**
 * 방어구가 막는 피해의 비율(%). 방어력(defense)은 모든 공격에, 저항(resist)은 그 종류의 공격에만 더해진다.
 * attack은 종류별 공격력(%)이고, 없으면 방어력만 센다.
 */
function blockOf(gear, attack) {
  if (!gear) return 0
  const resist = resistances(gear)
  const parts = Object.entries(attack ?? {})
  const block = extra => Math.min(MAX_BLOCK, (gear.defense ?? 0) + extra)
  return parts.length ? parts.reduce((sum, [key, part]) => sum + (part / 100) * block(resist[key]), 0) : block(0)
}

/** 맞은 부위(part)가 막는 비율(%). part가 없으면 온몸에 맞는 광역 공격이라 네 부위의 평균이다. worn은 부위 → 방어구. */
export function blockRate(worn, attack, part) {
  const parts = part ? [part] : Object.keys(SLOTS)
  return Math.round(parts.reduce((sum, key) => sum + blockOf(worn[key], attack), 0) / parts.length)
}

/** '방어 15% · 화염 +20%' */
export const describeGear = ({ defense, resist = {} }) =>
  [`방어 ${defense}%`, ...Object.entries(resist).map(([key, value]) => `${ATTACKS[key] ?? { physical: '물리', magic: '마법' }[key]} ${value > 0 ? '+' : ''}${value}%`)].join(' · ')
