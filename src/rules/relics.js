import { shuffle } from './maze.js'

/**
 * 유물. 갖고 있으면 전투 규칙이 바뀐다. effect의 값은 relicPower로 모두 더해서 쓴다.
 * 새 효과 이름을 만들면 engine/combat.js에서 읽어야 한다.
 */
export const RELICS = {
  clover: { name: '네잎클로버 동전', text: '내 첫 코인은 항상 앞면', effect: { sureHeads: 1 } },
  mirror: { name: '금 간 거울', text: '정신력이 음수면 피해 +50%', effect: { shakenDamage: 0.5 } },
  whetstone: { name: '낡은 숫돌', text: '한 번 때릴 때마다 피해 +1', effect: { weapon: 1 } },
  cloak: { name: '솜사탕 망토', text: '한 번 맞을 때마다 피해 -1', effect: { armor: 1 } },
  lantern: { name: '꼬마 유령 랜턴', text: '합에서 이기면 정신력 +6 더', effect: { sanityWin: 6 } },
  shell: { name: '거북이 등껍질', text: '합에서 져도 정신력이 6 덜 깎임', effect: { sanityLose: 6 } },
  hourglass: { name: '모래시계 목걸이', text: '스킬이 쉬는 턴 -1', effect: { cooldown: 1 } },
  honey: { name: '벌꿀 단지', text: '전투에서 이기면 체력 6 회복', effect: { victoryHeal: 6 } },
  censer: { name: '독버섯 향로', text: '전투 시작 때 적에게 독 4', effect: { startPoison: 4 } },
  conch: { name: '메아리 조개', text: '추가 공격 +1회', effect: { followUp: 1 } },
  medal: { name: '도박사의 메달', text: '내 코인값 +1', effect: { coin: 1 } },
  pillow: { name: '졸음 베개', text: '적이 정신력 -20으로 시작', effect: { drowsy: 20 } },
  // 종족 특효. 그 종족에게 주는 피해가 커지지만, 천적인 종족(races.js의 foe)에게는 더 아프게 맞는다.
  holywater: { name: '성수 묻힌 손수건', text: '언데드에게 피해 +50%, 인간형에게 받는 피해 +30%', effect: { 'slay:undead': 0.5 } },
  badge: { name: '보안관 배지', text: '인간형에게 피해 +50%, 언데드에게 받는 피해 +30%', effect: { 'slay:humanoid': 0.5 } },
  tuningfork: { name: '정령의 소리굽쇠', text: '정령에게 피해 +50%, 악마에게 받는 피해 +30%', effect: { 'slay:elemental': 0.5 } },
  saltpouch: { name: '굵은소금 주머니', text: '악마에게 피해 +50%, 정령에게 받는 피해 +30%', effect: { 'slay:demon': 0.5 } },
  slipper: { name: '벌레 잡는 슬리퍼', text: '거미·벌레에게 피해 +50%, 파충류에게 받는 피해 +30%', effect: { 'slay:arachnid': 0.5 } },
  dragontooth: { name: '용의 젖니', text: '파충류에게 피해 +50%, 거미·벌레에게 받는 피해 +30%', effect: { 'slay:reptile': 0.5 } },
}

export const relicPower = (relics, key) => relics.reduce((sum, id) => sum + (RELICS[id].effect[key] ?? 0), 0)

/** 아직 없는 유물 가운데 무작위로 count개. */
export const offerRelics = (owned, count, rng) => shuffle(Object.keys(RELICS).filter(id => !owned.includes(id)), rng).slice(0, count)
