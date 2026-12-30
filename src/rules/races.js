/** 몬스터의 종족. foe는 서로 천적인 종족이다: 한쪽의 특효 유물을 지니면 다른 쪽에게 더 아프게 맞는다. */
export const RACES = {
  undead: { name: '언데드', foe: 'humanoid' },
  humanoid: { name: '인간형', foe: 'undead' },
  elemental: { name: '정령', foe: 'demon' },
  demon: { name: '악마', foe: 'elemental' },
  arachnid: { name: '거미·벌레', foe: 'reptile' },
  reptile: { name: '파충류', foe: 'arachnid' },
  beast: { name: '짐승' },
  fey: { name: '요정·식물' },
  construct: { name: '기계·골렘' },
}
/** 천적의 특효 유물을 지녔을 때 더 받는 피해. */
export const GRUDGE = 0.3
