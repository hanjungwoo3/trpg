export const NAMES = [
  '가온', '나래', '다온', '라온', '마루', '바람', '새벽', '아라', '이든', '하람', '한별', '해솔',
  '로웬', '미라', '벨라', '세라', '아린', '에단', '엘라', '카일', '테오', '핀', '브란', '이졸데',
]

/** 무작위 이름. current를 주면 그 이름은 다시 나오지 않는다. */
export function randomName(rng = Math.random, current) {
  const names = NAMES.filter(name => name !== current)
  return names[Math.floor(rng() * names.length)]
}
