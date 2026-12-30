/**
 * 직업. start는 시작 스킬, learn은 레벨이 오를 때 배울 수 있는 스킬(skills.js의 id)이고 직업끼리 겹치지 않는다.
 * weapon은 추가 공격의 종류다. effect는 유물과 같은 방식으로 전투에서 더해진다(engine/state.js의 perkPower). stats는 처음에 추천하는 능력치다.
 */
export const JOBS = {
  warrior: {
    weapon: 'slash', name: '전사', text: '최대 체력 +8, 한 번 맞을 때마다 피해 -2', maxHp: 8, effect: { armor: 2 },
    stats: { might: 3, agility: 2, wits: 1 },
    start: ['jab', 'slash', 'gamble'],
    learn: ['pan', 'whirl', 'frenzy', 'bite', 'breath', 'bash', 'quake', 'roar', 'cleave'],
  },
  rogue: {
    weapon: 'pierce', name: '도적', text: '코인 앞면 확률 +3%, 최대 체력 -6', maxHp: -6, effect: { heads: 0.03 },
    stats: { might: 1, agility: 4, wits: 1 },
    start: ['stab', 'fang', 'ambush'],
    learn: ['needle', 'spores', 'bats', 'shadow', 'smoke', 'knives', 'viper', 'flurry', 'pocket'],
  },
  mage: {
    weapon: 'blunt', name: '마법사', text: '약점을 찌르면 피해 +40%, 최대 체력 +8', maxHp: 8, effect: { strong: 0.4 },
    stats: { might: 1, agility: 1, wits: 4 },
    start: ['missile', 'splash', 'fireball'],
    learn: ['comet', 'jelly', 'thorns', 'ivy', 'flames', 'moon', 'sunray', 'focus', 'tide'],
  },
  priest: {
    weapon: 'blunt', name: '성직자', text: '전투에서 이길 때마다 체력 3 회복', effect: { victoryHeal: 3 },
    stats: { might: 2, agility: 2, wits: 2 },
    start: ['staff', 'halo', 'prayer'],
    learn: ['heart', 'lullaby', 'hymn', 'bell', 'dew', 'judgment', 'blessing', 'seeds', 'candle'],
  },
  tamer: {
    weapon: 'slash', name: '조련사', text: '애완동물이 턴마다 함께 문다. 협상에 크게 성공한 몬스터는 새 애완동물이 된다', effect: {},
    stats: { might: 2, agility: 3, wits: 1 },
    start: ['crack', 'claw', 'charge'],
    learn: ['hawk', 'purr', 'serpent', 'eel', 'icebear', 'stampede', 'firefox', 'chicks', 'swarm'],
  },
  bard: {
    weapon: 'blunt', name: '음유시인', text: '적이 정신력 -15로 시작하고, 뒤의 적이 거들 때 절반은 자기편을 때린다', effect: { drowsy: 15, provoke: 0.5 },
    stats: { might: 2, agility: 2, wits: 2 },
    start: ['strum', 'duet', 'drum'],
    learn: ['offkey', 'ballad', 'requiem', 'lute', 'march', 'satire', 'encore', 'crescendo', 'whistle'],
  },
}
