/**
 * 스스로 싸우는 동료. 직업마다 하는 일이 다르다.
 * moves는 쓸 수 있는 공격이고 상성이 가장 유리한 것을 고른다. hits는 한 턴에 때리는 횟수,
 * heals는 체력이 절반 이하인 사람을 치료하는 양, shield는 주인공이 맞을 피해를 대신 맞는 비율이다.
 * venom은 때린 적에게 남기는 독, cheer는 턴마다 오르는 주인공의 정신력이다.
 */
export const ALLIES = {
  warrior: { text: '내가 맞을 피해의 30%를 대신 맞음', hp: 34, hits: 1, base: 4, coin: 3, shield: 0.3, moves: [{ name: '방패 밀치기', attack: { blunt: 100 } }] },
  rogue: { text: '한 턴에 두 번 공격', hp: 24, hits: 2, base: 2, coin: 2, moves: [{ name: '단검 던지기', attack: { pierce: 100 } }, { name: '그림자 단검', attack: { pierce: 40, cold: 60 } }] },
  mage: {
    text: '약점을 골라 공격', hp: 22, hits: 1, base: 4, coin: 3,
    moves: [{ name: '마력 화살', attack: { energy: 100 } }, { name: '꼬마 화염구', attack: { fire: 100 } }, { name: '얼음 방울', attack: { cold: 100 } }, { name: '독가시 씨앗', attack: { poison: 100 } }],
  },
  priest: { text: '체력이 절반 이하인 사람을 치료', hp: 26, hits: 1, base: 3, coin: 2, heals: 6, moves: [{ name: '지팡이 톡', attack: { blunt: 100 } }, { name: '작은 후광', attack: { energy: 100 } }] },
  tamer: { text: '늑대와 함께 물어 독 2를 남김', hp: 26, hits: 1, base: 3, coin: 2, venom: 2, moves: [{ name: '늑대 부르기', attack: { slash: 100 } }, { name: '독뱀 던지기', attack: { poison: 100 } }] },
  bard: { text: '턴마다 내 정신력 +4', hp: 24, hits: 1, base: 3, coin: 2, cheer: 4, moves: [{ name: '북채 던지기', attack: { blunt: 100 } }, { name: '찌릿한 화음', attack: { energy: 100 } }] },
}

export const allyMaxHp = (job, level) => ALLIES[job].hp + (level - 1) * 4

/** bond(유대)는 도와줄 때 더하는 값이고, 보스를 함께 이길 때마다 오른다. */
export const MAX_BOND = 3

export const createAlly = ({ name, job }) => ({ name, job, hp: allyMaxHp(job, 1), maxHp: allyMaxHp(job, 1), bond: 1 })
