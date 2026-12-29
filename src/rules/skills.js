import { shuffle } from './maze.js'

/**
 * 플레이어의 스킬. 코인 하나가 공격 한 번이고, 쓰고 나면 cooldown턴 동안 쉰다.
 * 공격 횟수(coins)마다 하나만 가질 수 있어, 가진 스킬의 공격 횟수는 언제나 서로 다르다.
 * 3연타 스킬은 쉬지 않는다. 그래야 쓸 스킬이 없는 턴이 생기지 않는다.
 *
 * 효과: poison(적에게 독), drain(준 피해 중 회복 비율), guard(합에 졌을 때 피해를 줄이는 비율),
 * calm(이기면 정신력 회복), terrify(이기면 적 정신력 감소), cost(쓰면 정신력 감소)
 */
export const SKILLS = {
  gamble: { name: '눈 감고 한 방', base: 2, coin: 20, coins: 1, cooldown: 2 },
  slash: { name: '크게 베기', base: 4, coin: 4, coins: 2, cooldown: 1 },
  jab: { name: '재빠른 찌르기', base: 3, coin: 2, coins: 3, cooldown: 0 },

  lullaby: { name: '무서운 자장가', base: 6, coin: 10, coins: 1, cooldown: 2, terrify: 25 },
  heart: { name: '마음을 담은 한 방', base: 9, coin: 26, coins: 1, cooldown: 3, cost: 20 },
  bite: { name: '와작 깨물기', base: 5, coin: 5, coins: 2, cooldown: 2, drain: 0.4 },
  pan: { name: '냄비로 막고 치기', base: 6, coin: 3, coins: 2, cooldown: 1, guard: 0.5 },
  needle: { name: '독침 놓기', base: 3, coin: 2, coins: 3, cooldown: 0, poison: 3 },
  breath: { name: '숨 고르며 찌르기', base: 3, coin: 2, coins: 3, cooldown: 0, calm: 8 },
  whirl: { name: '팽이 돌기', base: 5, coin: 4, coins: 4, cooldown: 3 },
  spores: { name: '포자 뿌리기', base: 4, coin: 2, coins: 4, cooldown: 3, poison: 7 },
  comet: { name: '별똥별 소나기', base: 6, coin: 3, coins: 5, cooldown: 4 },
  frenzy: { name: '폭주 난타', base: 6, coin: 5, coins: 5, cooldown: 4, cost: 25 },
  jelly: { name: '젤리 연발 사격', base: 5, coin: 2, coins: 6, cooldown: 4 },
  bats: { name: '박쥐 떼 부르기', base: 4, coin: 2, coins: 6, cooldown: 5, drain: 0.25 },
}
export const START_SKILLS = ['jab', 'slash', 'gamble']

/** 배우지 않은 스킬 가운데 무작위로 count개. */
export const offerSkills = (owned, count, rng) => shuffle(Object.keys(SKILLS).filter(id => !owned.includes(id)), rng).slice(0, count)

/** 새로 배우면 밀려날, 공격 횟수가 같은 스킬. 없으면 undefined. */
export const rivalSkill = (owned, id) => owned.find(other => SKILLS[other].coins === SKILLS[id].coins)

export function learnSkill(owned, id) {
  const rival = rivalSkill(owned, id)
  return rival ? owned.map(other => (other === rival ? id : other)) : [...owned, id]
}

export const SANITY_MAX = 100
export const clampSanity = value => Math.min(SANITY_MAX, Math.max(-SANITY_MAX, value))

/** 민첩과 저주가 앞면 확률을 바꾸는 양. */
export const agilityBonus = (agility, penalty = 0) => Math.min(0.3, Math.max(-0.3, agility * 0.03 - penalty * 0.05))

/**
 * 코인 앞면 확률. 정신력 -100은 4%, 0은 50%, 100은 96%다.
 * bonus는 정신력이 양 끝에 가까울수록 줄어들어, 끝에서는 정신력만으로 정해진다.
 */
export const headsChance = (sanity, bonus = 0) => 0.5 + sanity * 0.0046 + bonus * (1 - Math.abs(sanity) / SANITY_MAX)

/** 힘이 높을수록 피해 주사위가 커진다: 0~1 d4, 2~3 d6, 4~5 d8, 6~7 d10, 8 이상 d12 */
export const damageDie = might => Math.min(12, 4 + 2 * Math.floor(might / 2))

/** 합에서 이긴 뒤의 추가 공격 횟수. 지혜 3과 6에서 하나씩 늘어난다. */
export const followUps = wits => 1 + (wits >= 3 ? 1 : 0) + (wits >= 6 ? 1 : 0)

/** 레벨이 두 번 오를 때마다 스킬의 기본값이 1 오른다. */
export const levelPower = level => Math.floor((level - 1) / 2)
