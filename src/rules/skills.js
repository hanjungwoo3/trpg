/**
 * 플레이어의 스킬. level부터 쓸 수 있고, 쓰고 나면 cooldown턴 동안 쉰다.
 * 코인 하나가 공격 한 번이며, 공격 횟수(coins)는 스킬마다 다르다.
 */
export const SKILLS = {
  jab: { name: '재빠른 찌르기', base: 3, coin: 2, coins: 3, level: 1, cooldown: 0 },
  slash: { name: '크게 베기', base: 4, coin: 4, coins: 2, level: 1, cooldown: 1 },
  gamble: { name: '눈 감고 한 방', base: 2, coin: 20, coins: 1, level: 1, cooldown: 2 },
  whirl: { name: '팽이 돌기', base: 4, coin: 3, coins: 4, level: 3, cooldown: 3 },
  comet: { name: '별똥별 소나기', base: 6, coin: 3, coins: 5, level: 5, cooldown: 4 },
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
