import { shuffle } from './maze.js'

/**
 * 플레이어의 스킬. 어느 직업이 쓰는지는 jobs.js에 있다. 코인 하나가 공격 한 번이고, 쓰고 나면 cooldown턴 동안 쉰다.
 * 공격 횟수(coins)마다 하나만 가질 수 있어, 가진 스킬의 공격 횟수는 언제나 서로 다르다.
 * attack은 종류별 공격력(%)이고 합은 100이다(elements.js의 ATTACKS).
 * 3연타 스킬은 쉬지 않고, 물리나 에너지로만 때린다(elements.js의 STEADY). 그래야 쓸 스킬이 없거나, 적을 치료할 수밖에 없는 턴이 생기지 않는다.
 *
 * 효과: poison(적에게 독), drain(준 피해 중 회복 비율), guard(합에 졌을 때 피해를 줄이는 비율),
 * mend(이기면 나와 동료의 체력 회복), calm(이기면 정신력 회복), terrify(이기면 적 정신력 감소), cost(쓰면 정신력 감소),
 * area(광역. 뒤의 적도 피해와 독을 받는다)
 */
export const SKILLS = {
  gamble: { name: '눈 감고 한 방', attack: { blunt: 50, fire: 50 }, base: 2, coin: 20, coins: 1, cooldown: 2 },
  slash: { name: '크게 베기', attack: { slash: 100 }, base: 4, coin: 4, coins: 2, cooldown: 1 },
  jab: { name: '재빠른 찌르기', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0 },

  lullaby: { name: '무서운 자장가', attack: { cold: 100 }, base: 6, coin: 10, coins: 1, cooldown: 2, terrify: 25 },
  heart: { name: '마음을 담은 한 방', attack: { energy: 100 }, base: 9, coin: 26, coins: 1, cooldown: 3, cost: 20 },
  bite: { name: '독니로 깨물기', attack: { pierce: 40, poison: 60 }, base: 5, coin: 5, coins: 2, cooldown: 2, drain: 0.4 },
  pan: { name: '달군 냄비로 치기', attack: { blunt: 50, fire: 50 }, base: 6, coin: 3, coins: 2, cooldown: 1, guard: 0.5 },
  needle: { name: '독침 놓기', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, poison: 3 },
  breath: { name: '숨 고르며 찌르기', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, calm: 8 },
  whirl: { name: '눈보라 돌기', attack: { slash: 40, cold: 60 }, area: true, base: 5, coin: 4, coins: 4, cooldown: 3 },
  spores: { name: '포자 뿌리기', attack: { poison: 100 }, area: true, base: 4, coin: 2, coins: 4, cooldown: 3, poison: 7 },
  comet: { name: '별똥별 소나기', attack: { energy: 60, fire: 40 }, area: true, base: 6, coin: 3, coins: 5, cooldown: 4 },
  frenzy: { name: '불꽃 난타', attack: { slash: 40, fire: 60 }, base: 6, coin: 5, coins: 5, cooldown: 4, cost: 25 },
  jelly: { name: '얼음 젤리 사격', attack: { cold: 70, energy: 30 }, base: 5, coin: 2, coins: 6, cooldown: 4 },
  bats: { name: '박쥐 떼 부르기', attack: { pierce: 60, poison: 40 }, base: 4, coin: 2, coins: 6, cooldown: 5, drain: 0.25 },

  // 전사
  bash: { name: '방패로 들이받기', attack: { blunt: 100 }, base: 8, coin: 13, coins: 1, cooldown: 2, guard: 0.6 },
  quake: { name: '땅 울리기', attack: { blunt: 50, energy: 50 }, area: true, base: 7, coin: 20, coins: 1, cooldown: 2 },
  roar: { name: '호통 연타', attack: { blunt: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, terrify: 10 },
  cleave: { name: '통나무 쪼개기', attack: { slash: 100 }, base: 6, coin: 3, coins: 4, cooldown: 3 },
  // 도적
  stab: { name: '단검 세 번', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0 },
  fang: { name: '쌍칼 긋기', attack: { slash: 50, poison: 50 }, base: 3, coin: 3, coins: 2, cooldown: 1, poison: 2 },
  ambush: { name: '뒤통수치기', attack: { blunt: 60, poison: 40 }, base: 2, coin: 16, coins: 1, cooldown: 2 },
  shadow: { name: '그림자 베기', attack: { slash: 30, cold: 70 }, base: 5, coin: 5, coins: 2, cooldown: 2, drain: 0.3 },
  smoke: { name: '연막 뒤의 일격', attack: { pierce: 40, poison: 60 }, base: 6, coin: 12, coins: 1, cooldown: 2, terrify: 20, guard: 0.4 },
  knives: { name: '단검 부채', attack: { pierce: 100 }, area: true, base: 5, coin: 3, coins: 5, cooldown: 4 },
  viper: { name: '살모사의 춤', attack: { pierce: 40, poison: 60 }, base: 5, coin: 3, coins: 4, cooldown: 3, poison: 4 },
  flurry: { name: '눈보라 칼날', attack: { slash: 40, cold: 60 }, base: 5, coin: 2, coins: 6, cooldown: 4 },
  pocket: { name: '모래 뿌리고 찌르기', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, terrify: 12 },
  // 마법사
  missile: { name: '마력 화살', attack: { energy: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0 },
  splash: { name: '얼음 방울 두 개', attack: { cold: 100 }, base: 4, coin: 4, coins: 2, cooldown: 1 },
  fireball: { name: '화염구', attack: { fire: 100 }, base: 4, coin: 18, coins: 1, cooldown: 2 },
  thorns: { name: '독가시덤불', attack: { pierce: 20, poison: 80 }, base: 5, coin: 4, coins: 4, cooldown: 3 },
  ivy: { name: '독담쟁이 채찍', attack: { slash: 20, poison: 80 }, base: 5, coin: 4, coins: 2, cooldown: 1, poison: 4 },
  flames: { name: '불꽃놀이', attack: { fire: 100 }, area: true, base: 6, coin: 3, coins: 5, cooldown: 4 },
  moon: { name: '서늘한 달그림자', attack: { cold: 100 }, base: 7, coin: 20, coins: 1, cooldown: 2 },
  sunray: { name: '번개 한 줄기', attack: { energy: 100 }, base: 7, coin: 20, coins: 1, cooldown: 2 },
  focus: { name: '집중한 화살', attack: { energy: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, calm: 8 },
  tide: { name: '얼음 파도', attack: { cold: 100 }, area: true, base: 5, coin: 4, coins: 4, cooldown: 3 },
  // 성직자
  staff: { name: '지팡이 톡톡', attack: { blunt: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, calm: 3 },
  halo: { name: '후광 두 줄기', attack: { energy: 100 }, base: 4, coin: 4, coins: 2, cooldown: 1 },
  prayer: { name: '간절한 기도', attack: { energy: 100 }, base: 5, coin: 14, coins: 1, cooldown: 2, guard: 0.5, mend: 6 },
  hymn: { name: '우렁찬 찬송', attack: { energy: 100 }, area: true, base: 5, coin: 3, coins: 4, cooldown: 3, mend: 8 },
  bell: { name: '종 두 번 치기', attack: { blunt: 100 }, base: 6, coin: 4, coins: 2, cooldown: 1, guard: 0.5 },
  dew: { name: '서리 축복', attack: { blunt: 20, cold: 80 }, base: 5, coin: 5, coins: 2, cooldown: 2, drain: 0.4 },
  judgment: { name: '별빛 심판', attack: { energy: 100 }, area: true, base: 6, coin: 4, coins: 5, cooldown: 4 },
  blessing: { name: '축복의 세 손가락', attack: { blunt: 50, energy: 50 }, base: 3, coin: 2, coins: 3, cooldown: 0, drain: 0.25 },
  seeds: { name: '독씨앗 뿌리기', attack: { poison: 100 }, base: 5, coin: 2, coins: 6, cooldown: 4 },
  candle: { name: '촛불 네 개', attack: { energy: 20, fire: 80 }, base: 5, coin: 3, coins: 4, cooldown: 3 },
  // 조련사
  crack: { name: '채찍 휘두르기', attack: { slash: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0 },
  claw: { name: '늑대의 발톱', attack: { slash: 60, cold: 40 }, base: 4, coin: 4, coins: 2, cooldown: 1 },
  charge: { name: '멧돼지 돌진', attack: { blunt: 100 }, base: 3, coin: 18, coins: 1, cooldown: 2 },
  hawk: { name: '매 날리기', attack: { pierce: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, calm: 8 },
  purr: { name: '고양이 할퀴기', attack: { slash: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, drain: 0.25 },
  serpent: { name: '뱀 휘감기', attack: { blunt: 40, poison: 60 }, base: 5, coin: 4, coins: 2, cooldown: 1, poison: 4 },
  eel: { name: '전기뱀장어 던지기', attack: { energy: 100 }, base: 5, coin: 5, coins: 2, cooldown: 2 },
  icebear: { name: '얼음곰의 앞발', attack: { blunt: 40, cold: 60 }, base: 7, coin: 20, coins: 1, cooldown: 2 },
  stampede: { name: '우르르 몰려오기', attack: { blunt: 100 }, area: true, base: 6, coin: 3, coins: 4, cooldown: 3 },
  firefox: { name: '불여우 부르기', attack: { slash: 20, fire: 80 }, base: 5, coin: 4, coins: 4, cooldown: 3 },
  chicks: { name: '병아리 떼의 부리', attack: { pierce: 100 }, base: 5, coin: 3, coins: 5, cooldown: 4 },
  swarm: { name: '벌 떼 부르기', attack: { pierce: 20, poison: 80 }, area: true, base: 4, coin: 2, coins: 6, cooldown: 4, poison: 4 },
  // 음유시인
  strum: { name: '현 튕기기', attack: { energy: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0 },
  duet: { name: '불꽃 이중주', attack: { fire: 80, energy: 20 }, base: 4, coin: 4, coins: 2, cooldown: 1 },
  drum: { name: '큰북 치기', attack: { blunt: 100 }, base: 4, coin: 16, coins: 1, cooldown: 2, terrify: 10 },
  offkey: { name: '음 이탈', attack: { energy: 100 }, base: 3, coin: 2, coins: 3, cooldown: 0, terrify: 12 },
  ballad: { name: '포근한 노래', attack: { blunt: 50, energy: 50 }, base: 3, coin: 2, coins: 3, cooldown: 0, mend: 3 },
  requiem: { name: '서늘한 장송곡', attack: { cold: 100 }, base: 6, coin: 14, coins: 1, cooldown: 2, terrify: 25 },
  lute: { name: '류트로 후려치기', attack: { blunt: 100 }, base: 6, coin: 4, coins: 2, cooldown: 1, guard: 0.5 },
  march: { name: '씩씩한 행진곡', attack: { blunt: 50, energy: 50 }, area: true, base: 5, coin: 3, coins: 4, cooldown: 3, calm: 10 },
  satire: { name: '독설 노래', attack: { poison: 100 }, base: 5, coin: 3, coins: 4, cooldown: 3, poison: 5 },
  encore: { name: '불타는 앙코르', attack: { fire: 100 }, area: true, base: 6, coin: 4, coins: 5, cooldown: 4 },
  crescendo: { name: '점점 세게', attack: { energy: 100 }, base: 6, coin: 4, coins: 5, cooldown: 4 },
  whistle: { name: '휘파람 칼바람', attack: { slash: 40, cold: 60 }, base: 5, coin: 2, coins: 6, cooldown: 4 },
}
/** 직업이 없는 모험가의 시작 스킬. */
export const START_SKILLS = ['jab', 'slash', 'gamble']

/** pool(직업이 배울 수 있는 스킬) 가운데 아직 없는 것을 무작위로 count개. */
export const offerSkills = (pool, owned, count, rng) => shuffle(pool.filter(id => !owned.includes(id)), rng).slice(0, count)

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

/** 숙련도(0~100). 기술을 쓸 때마다 오르고, 질 때 더 많이 배운다. power는 기본값에 더해진다. */
const MASTERY = [
  { at: 100, name: '그랜드마스터', power: 3 },
  { at: 60, name: '달인', power: 2 },
  { at: 30, name: '숙련', power: 1 },
  { at: 0, name: '입문', power: 0 },
]
const MASTERY_GAIN = { win: 2, lose: 3 }
export const masteryOf = (points = 0) => MASTERY.find(({ at }) => points >= at)
export const practice = (points = 0, won) => Math.min(100, points + (won ? MASTERY_GAIN.win : MASTERY_GAIN.lose))
