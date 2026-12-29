/** 방향 번호는 0 북, 1 동, 2 남, 3 서. 칸의 값은 뚫린 방향의 비트 합(1 << 방향)이다. */
const STEPS = [[0, -1], [1, 0], [0, 1], [-1, 0]]

export const isOpen = (cells, index, dir) => (cells[index] & (1 << dir)) !== 0

/** 드나드는 길이 하나뿐인 칸. */
export const isDeadEnd = (cells, index) => [0, 1, 2, 3].filter(dir => isOpen(cells, index, dir)).length === 1

/** 그 방향의 이웃 칸 번호. 미로 바깥이면 -1. */
export function neighbor(size, index, dir) {
  const x = (index % size) + STEPS[dir][0]
  const y = Math.floor(index / size) + STEPS[dir][1]
  return x < 0 || y < 0 || x >= size || y >= size ? -1 : y * size + x
}

export function shuffle(list, rng) {
  const result = [...list]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

/** 모든 칸이 이어진 size×size 미로. 막다른 길이 너무 많지 않게 벽을 몇 개 더 뚫는다. */
export function generateMaze(size, rng) {
  const cells = Array(size * size).fill(0)
  const open = (index, dir) => {
    cells[index] |= 1 << dir
    cells[neighbor(size, index, dir)] |= 1 << ((dir + 2) % 4)
  }
  const seen = new Set([0])
  const stack = [0]
  while (stack.length) {
    const index = stack.at(-1)
    const dir = shuffle([0, 1, 2, 3], rng).find(d => {
      const next = neighbor(size, index, d)
      return next >= 0 && !seen.has(next)
    })
    if (dir === undefined) stack.pop()
    else {
      open(index, dir)
      seen.add(neighbor(size, index, dir))
      stack.push(neighbor(size, index, dir))
    }
  }
  for (let i = 0; i < cells.length / 6; i++) {
    const index = Math.floor(rng() * cells.length)
    const dir = Math.floor(rng() * 4)
    if (neighbor(size, index, dir) >= 0) open(index, dir)
  }
  return cells
}

/** from에서 각 칸까지의 걸음 수. */
export function distances(size, cells, from) {
  const result = Array(cells.length).fill(Infinity)
  result[from] = 0
  const queue = [from]
  for (const index of queue)
    for (let dir = 0; dir < 4; dir++) {
      const next = neighbor(size, index, dir)
      if (isOpen(cells, index, dir) && result[next] === Infinity) {
        result[next] = result[index] + 1
        queue.push(next)
      }
    }
  return result
}
