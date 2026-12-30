import { shuffle } from './maze.js'

/** 운명의 주사위 뒤에 굴리는 d6 한 개의 길흉. luck은 효과의 세기(-2 ~ 2)이고, 좋을 확률과 나쁠 확률이 같다. */
const FORTUNES = [
  { from: 6, luck: 2, name: '대길' },
  { from: 4, luck: 1, name: '길' },
  { from: 2, luck: -1, name: '흉' },
  { from: 1, luck: -2, name: '대흉' },
]
export const fortuneOf = die => FORTUNES.find(({ from }) => die >= from)

/** 길흉이 유물에 덧붙이는 속성. effect는 relics.js의 유물과 같은 이름을 쓴다. */
export const AFFIXES = {
  sharp: { name: '날 선', text: '피해 +1', effect: { weapon: 1 } },
  sturdy: { name: '단단한', text: '맞을 때 피해 -1', effect: { armor: 1 } },
  lucky: { name: '행운의', text: '코인 앞면 +4%', effect: { heads: 0.04 } },
  warm: { name: '따뜻한', text: '이기면 체력 3 회복', effect: { victoryHeal: 3 } },
  brave: { name: '용감한', text: '합에서 이기면 정신력 +4 더', effect: { sanityWin: 4 } },
  venomous: { name: '독 묻은', text: '전투 시작 때 적에게 독 2', effect: { startPoison: 2 } },
  dull: { name: '무딘', text: '피해 -1', effect: { weapon: -1 }, bad: true },
  brittle: { name: '금 간', text: '맞을 때 피해 +1', effect: { armor: -1 }, bad: true },
  unlucky: { name: '재수 없는', text: '코인 앞면 -4%', effect: { heads: -0.04 }, bad: true },
  gloomy: { name: '우울한', text: '합에서 지면 정신력이 4 더 깎임', effect: { sanityLose: -4 }, bad: true },
}

/** luck의 세기만큼 서로 다른 속성을 뽑는다. 좋으면 좋은 것만, 나쁘면 나쁜 것만 나온다. */
export const drawAffixes = (luck, rng) => shuffle(Object.keys(AFFIXES).filter(id => !!AFFIXES[id].bad === luck < 0), rng).slice(0, Math.abs(luck))

export const affixPower = (affixes, key) => Object.values(affixes).flat().reduce((sum, id) => sum + (AFFIXES[id].effect[key] ?? 0), 0)

/** 방어구는 luck 1마다 방어력이 이만큼(%) 달라진다. */
export const FORGE_STEP = 5
