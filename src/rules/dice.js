/** rng는 0 이상 1 미만의 수를 돌려주는 함수. 테스트에서는 고정된 값을 넣는다. */
export function rollDie(sides, rng = Math.random) {
  return Math.floor(rng() * sides) + 1
}

/** "2d6", "1d8+2" 형식의 주사위 식을 굴린다. */
export function rollDice(notation, rng = Math.random) {
  const match = /^(\d+)d(\d+)([+-]\d+)?$/.exec(notation)
  if (!match) throw new Error(`잘못된 주사위 식: ${notation}`)
  let total = Number(match[3] ?? 0)
  for (let i = 0; i < Number(match[1]); i++) total += rollDie(Number(match[2]), rng)
  return total
}
