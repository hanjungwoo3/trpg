import { josa } from '../josa.js'

const PHYSICAL = { pierce: '찌르기', slash: '베기', blunt: '때리기' }
const MAGIC = { fire: '화염', cold: '냉기', poison: '독', energy: '에너지' }
/** 공격의 종류. 기술의 attack(공격력 %)과 몬스터의 resist(저항 %)가 함께 쓴다. */
export const ATTACKS = { ...PHYSICAL, ...MAGIC }
/** 몬스터의 resist에서 여러 종류를 한 번에 적는 이름. */
const GROUPS = { physical: { name: '물리 공격', keys: Object.keys(PHYSICAL) }, magic: { name: '마법', keys: Object.keys(MAGIC) } }
/** 한 기술에 함께 넣을 수 없는 종류. */
const OPPOSITES = ['fire', 'cold']
/** 이 종류의 저항은 100을 넘을 수 없다. 쉬지 않는 3연타 기술은 이것만 쓰므로, 적을 치료할 수밖에 없는 턴이 생기지 않는다. */
export const STEADY = [...Object.keys(PHYSICAL), 'energy']

/**
 * 몬스터의 종류별 저항(%). 묶어 적은 값(physical, magic)을 종류별 값이 덮어쓴다.
 * 음수는 약점, 100은 면역, 100을 넘으면 맞을수록 회복한다.
 */
export function resistances({ resist = {} } = {}) {
  const result = {}
  for (const [group, { keys }] of Object.entries(GROUPS)) for (const key of keys) result[key] = resist[key] ?? resist[group] ?? 0
  return result
}

/**
 * 기술의 종류별 공격력(attack, 합이 100%)에서 상대의 저항만큼을 뺀 피해 배율(scale). 음수면 그만큼 치료(heals)한다.
 * strong은 배율이 1보다 클 때 더해지고, slay(종족 특효)는 통하는 공격에 곱해진다.
 */
export function matchup(attack = {}, target = {}, { strong = 0, slay = 0 } = {}) {
  const resist = resistances(target)
  const round = value => Math.round(value * 100) / 100
  let sum = Object.keys(attack).length ? round(Object.entries(attack).reduce((total, [key, part]) => total + (part / 100) * (1 - resist[key] / 100), 0)) : 1
  if (sum > 1) sum = round(sum + strong)
  if (sum > 0) sum = round(sum * (1 + slay))
  const scale = Math.abs(sum)
  if (sum < 0) return { scale, heals: true, note: `앗, 적을 치료한다 ×${scale}` }
  return { scale, heals: false, note: scale === 0 ? '전혀 통하지 않는다 ×0' : scale > 1 ? `효과가 굉장하다 ×${scale}` : scale < 1 ? `효과가 별로다 ×${scale}` : '' }
}

/** 배율을 곱한 한 대의 피해. 통하기만 하면 적어도 1이다. */
export const scaled = (damage, scale) => (scale === 0 ? 0 : Math.max(1, Math.round(damage * scale)))

/** 기술의 공격력에 잘못이 있으면 설명을, 없으면 null을 돌려준다. */
export function attackError(attack = {}) {
  const keys = Object.keys(attack)
  const unknown = keys.find(key => !ATTACKS[key])
  if (unknown) return `없는 공격 "${unknown}"`
  if (keys.some(key => !(attack[key] > 0)) || keys.reduce((sum, key) => sum + attack[key], 0) !== 100) return '공격력은 0보다 크고 합이 100이어야 함'
  return OPPOSITES.every(key => keys.includes(key)) ? '화염과 냉기는 함께 쓸 수 없음' : null
}

export function resistError(resist = {}) {
  const unknown = Object.keys(resist).find(key => !ATTACKS[key] && !GROUPS[key])
  if (unknown) return `없는 저항 "${unknown}"`
  const all = resistances({ resist })
  return STEADY.some(key => all[key] > 100) ? '물리와 에너지 저항은 100 이하여야 함' : null
}

export const describeAttack = (attack = {}) => Object.entries(attack).map(([key, part]) => `${ATTACKS[key]} ${part}%`).join(' ')

/** 저항을 test로 골라 이름을 잇는다. 물리나 마법이 모두 해당하면 묶어서 부른다. */
function namesOf(all, test) {
  return Object.values(GROUPS).flatMap(({ name, keys }) => {
    const found = keys.filter(key => test(all[key]))
    return found.length === keys.length ? [name] : found.map(key => ATTACKS[key])
  }).join(', ')
}

/** 처음 마주쳤을 때 겉모습에서 읽어 낸 약점과 면역. 특별한 것이 없으면 빈 글자. */
export function readWeakness(target) {
  const all = resistances(target)
  const [weak, immune, heals] = [namesOf(all, value => value < 0), namesOf(all, value => value === 100), namesOf(all, value => value > 100)]
  return [
    weak && `${weak}에 약해 보인다.`,
    immune && `${josa(immune, '은', '는')} 통하지 않을 것 같다.`,
    heals && `${josa(heals, '을', '를')} 맞으면 오히려 기운을 차릴 것 같다.`,
  ].filter(Boolean).join(' ')
}
