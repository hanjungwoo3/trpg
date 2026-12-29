import { el } from './dom.js'

/** 방향 버튼의 자리. dx, dy는 스틱을 미는 방향이다. */
const DIRECTIONS = [
  { id: 'move:up', side: 'up', mark: '▲', name: '위로 간다', dx: 0, dy: -1 },
  { id: 'move:left', side: 'left', mark: '◀', name: '왼쪽으로 간다', dx: -1, dy: 0 },
  { id: 'move:right', side: 'right', mark: '▶', name: '오른쪽으로 간다', dx: 1, dy: 0 },
  { id: 'move:down', side: 'down', mark: '▼', name: '아래로 간다', dx: 0, dy: 1 },
]
/** 이보다 짧게 민 것은 실수로 보고 움직이지 않는다(픽셀). */
const THRESHOLD = 16
const REACH = 30

/**
 * 게임패드처럼 생긴 이동 버튼. 십자 버튼을 누르거나, 가운데 스틱을 밀었다 놓으면 한 칸 움직인다.
 * open은 지금 갈 수 있는 이동 id 목록이고, 나머지(벽) 방향은 눌리지 않는다.
 */
export function movePad(open, choose) {
  const buttons = Object.fromEntries(DIRECTIONS.map(({ id, side, mark, name }) => [id, el('button', {
    className: `pad-${side}`, value: id, disabled: !open.includes(id), 'aria-label': name, title: name, onclick: () => choose(id),
  }, mark)]))
  const stick = el('span', { className: 'stick', 'aria-hidden': 'true' })
  let from = null
  let aim = null

  const point = next => {
    if (aim) buttons[aim].classList.remove('aimed')
    aim = next
    if (aim) buttons[aim].classList.add('aimed')
  }
  const release = () => {
    from = null
    point(null)
    stick.style.transform = ''
  }
  stick.onpointerdown = event => {
    from = { x: event.clientX, y: event.clientY }
    stick.setPointerCapture?.(event.pointerId)
  }
  stick.onpointermove = event => {
    if (!from) return
    const [x, y] = [event.clientX - from.x, event.clientY - from.y]
    const length = Math.hypot(x, y)
    const scale = length > REACH ? REACH / length : 1
    stick.style.transform = `translate(${x * scale}px, ${y * scale}px)`
    const { id } = DIRECTIONS.reduce((best, next) => (x * next.dx + y * next.dy > x * best.dx + y * best.dy ? next : best))
    point(length >= THRESHOLD && open.includes(id) ? id : null)
  }
  stick.onpointerup = () => {
    const chosen = aim
    release()
    if (chosen) choose(chosen)
  }
  stick.onpointercancel = release

  return el('div', { className: 'pad', role: 'group', 'aria-label': '이동' }, ...Object.values(buttons), stick)
}
