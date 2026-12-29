/**
 * 합(合). 양쪽이 남은 코인을 모두 던져 위력(기본값 + 앞면 수 × 코인값)을 겨루고,
 * 낮은 쪽의 코인이 하나 깨진다. 코인이 먼저 다 깨진 쪽이 진다.
 * 싸우는 쪽(side)은 { base, coin, coins, chance, sure } — chance는 앞면이 나올 확률, sure면 첫 코인은 항상 앞면이다.
 */
const MAX_ROUNDS = 40

export const flipCoins = (count, { chance, sure }, rng) => Array.from({ length: count }, (_, i) => (sure && i === 0) || rng() < chance)

export const powerOf = ({ base, coin }, flips) => base + coin * flips.filter(Boolean).length

/** 합을 끝까지 겨룬다. rounds는 화면이 코인을 하나씩 보여 주는 데 쓴다. */
export function clash(player, enemy, rng) {
  const left = { player: player.coins, enemy: enemy.coins }
  const rounds = []
  while (left.player && left.enemy) {
    const mine = flipCoins(left.player, player, rng)
    const theirs = flipCoins(left.enemy, enemy, rng)
    const powers = [powerOf(player, mine), powerOf(enemy, theirs)]
    // 비기면 다시 던진다. 끝없이 비기는 일을 막기 위해 한계를 넘으면 적이 진 것으로 친다.
    const loser = powers[0] < powers[1] ? 'player' : powers[0] > powers[1] || rounds.length >= MAX_ROUNDS ? 'enemy' : null
    if (loser) left[loser]--
    rounds.push({ player: mine, enemy: theirs, powers, loser })
  }
  return { won: left.player > 0, left: left.player || left.enemy, rounds }
}

/** 코인 n개를 던졌을 때 앞면이 k개일 확률의 목록. */
function headsOdds(n, { chance, sure }) {
  let odds = sure ? [0, 1] : [1]
  for (let i = sure ? 1 : 0; i < n; i++)
    odds = Array.from({ length: odds.length + 1 }, (_, k) => (odds[k] ?? 0) * (1 - chance) + (odds[k - 1] ?? 0) * chance)
  return odds
}

/** 플레이어가 합에서 이길 확률(0~1). */
export function clashOdds(player, enemy) {
  const memo = new Map()
  const solve = (a, b) => {
    if (!a) return 0
    if (!b) return 1
    const key = a * 100 + b
    if (memo.has(key)) return memo.get(key)
    let win = 0
    let lose = 0
    const theirs = headsOdds(b, enemy)
    headsOdds(a, player).forEach((p, i) => theirs.forEach((q, j) => {
      const gap = player.base + player.coin * i - enemy.base - enemy.coin * j
      if (gap > 0) win += p * q
      else if (gap < 0) lose += p * q
    }))
    const result = win + lose ? (win * solve(a, b - 1) + lose * solve(a - 1, b)) / (win + lose) : 1
    memo.set(key, result)
    return result
  }
  return solve(player.coins, enemy.coins)
}
