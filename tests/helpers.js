/** d20 등에서 원하는 눈이 차례로 나오는 rng. dice(20, 15, 6, 3) → d20=15, d6=3 */
export function dice(...pairs) {
  const values = []
  for (let i = 0; i < pairs.length; i += 2) values.push((pairs[i + 1] - 0.5) / pairs[i])
  return () => {
    if (!values.length) throw new Error('준비한 주사위보다 많이 굴렸음')
    return values.shift()
  }
}

/** 시드가 같으면 같은 순서로 나오는 난수(mulberry32). */
export function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
