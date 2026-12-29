import { el } from './dom.js'
import { rollOutcome } from './parts.js'

const TUMBLE_MS = 750
const HOLD_MS = 800

/**
 * 플레이어가 굴린 주사위를 화면 가운데에 크게 차례로 보여 주고, 다 끝나면 done을 부른다.
 * 결과는 이미 정해져 있고 여기서는 보여 주기만 한다. 돌려주는 함수를 부르면 바로 건너뛴다.
 */
export function showDice(entries, done) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  const number = el('span', { className: 'd20' })
  const label = el('strong', {})
  const result = el('p', {})
  const card = el('div', {}, label, number, result)
  // 같은 내용을 기록 영역이 읽어 주므로 화면 낭독기에는 숨긴다.
  const stage = el('div', { className: 'dice-stage', 'aria-hidden': 'true', onclick: () => finish() }, card, el('small', {}, '클릭하거나 아무 키나 누르면 넘어갑니다'))
  let timer
  let spin

  function play([entry, ...rest]) {
    if (!entry) return finish()
    const { roll } = entry
    const [title, ...detail] = entry.text.split(': ')
    label.textContent = title
    result.textContent = ''
    card.className = calm ? 'dice-card' : 'dice-card rolling'
    const faces = roll.fate ? 6 : 20
    // 연출용 숫자라서 게임의 rng를 쓰지 않는다.
    if (!calm) spin = setInterval(() => { number.textContent = Math.floor(Math.random() * faces) + 1 }, 60)
    timer = setTimeout(() => {
      clearInterval(spin)
      number.textContent = roll.die
      card.className = `dice-card roll-${rollOutcome(roll)}`
      result.textContent = detail.join(': ')
      timer = setTimeout(() => play(rest), HOLD_MS)
    }, calm ? 0 : TUMBLE_MS)
  }

  function finish() {
    clearTimeout(timer)
    clearInterval(spin)
    stage.remove()
    done()
  }

  document.body.append(stage)
  play(entries)
  return finish
}
