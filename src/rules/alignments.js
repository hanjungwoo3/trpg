/** 성향. deed에 적힌 일을 하면 층마다 한 번 경험치를 받는다. deed의 이름은 engine/moves.js의 fulfill이 쓴다. */
export const ALIGNMENTS = {
  good: { name: '선', text: '협상으로 싸움을 끝내면', deed: 'parley' },
  lawful: { name: '질서', text: '방어로 공격을 버텨 내면', deed: 'defend' },
  neutral: { name: '중립', text: '살펴보기로 숨은 것을 알아내면', deed: 'survey' },
  chaotic: { name: '혼돈', text: '운명의 주사위에 몸을 맡기면', deed: 'fate' },
}
export const DEED_XP = 3
