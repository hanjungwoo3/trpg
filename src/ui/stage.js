import { el } from './dom.js'
import { rollOutcome } from './parts.js'
import { isMuted, sounds, toggleMuted } from './sound.js'

const COIN_MS = 130
const HIT_MS = 190

/**
 * 기록에 남은 판정(roll.stage)을 화면 가운데에서 크게 차례로 보여 주고, 다 끝나면 done을 부른다.
 * 결과는 엔진이 이미 정했고 여기서는 보여 주기만 한다. 돌려주는 함수를 부르면 바로 건너뛴다.
 */
export function showStage(entries, done) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let timer
  let ended = false
  const wait = ms => new Promise(resolve => { timer = setTimeout(resolve, calm ? Math.min(ms, 300) : ms) })
  // 건너뛰면 기다리던 연출은 다시 이어지지 않는다(타이머를 지우므로 그 자리에서 멈춘다).
  const finish = () => {
    if (ended) return
    ended = true
    clearTimeout(timer)
    stage.remove()
    done()
  }
  const holder = el('div', { className: 'stage-holder' })
  const soundLabel = () => (isMuted() ? '소리 켜기' : '소리 끄기')
  const mute = el('button', {
    type: 'button',
    onclick: event => {
      event.stopPropagation()
      toggleMuted()
      mute.textContent = soundLabel()
    },
  }, soundLabel())
  // 같은 내용을 기록 영역이 읽어 주므로 화면 낭독기에는 숨긴다.
  const stage = el('div', { className: 'dice-stage', 'aria-hidden': 'true', onclick: finish },
    holder, el('small', {}, '클릭하거나 아무 키나 누르면 넘어갑니다'), mute)
  document.body.append(stage)

  const scenes = { die: showDie, move: showMove, clash: showClash, strike: showStrike }
  ;(async () => {
    for (const entry of entries) await scenes[entry.roll.kind](holder, entry, wait, calm)
    finish()
  })()
  return finish
}

async function showDie(holder, { roll, text }, wait, calm) {
  const [title, ...detail] = text.split(': ')
  const number = el('span', { className: 'd20' }, '?')
  const result = el('p', {})
  const card = el('div', { className: 'dice-card rolling' }, el('strong', {}, title), number, result)
  holder.replaceChildren(card)
  // 연출용 숫자라서 게임의 rng를 쓰지 않는다.
  if (!calm)
    for (let i = 0; i < 8; i++) {
      number.textContent = Math.floor(Math.random() * (roll.fate ? 6 : 20)) + 1
      await wait(70)
    }
  number.textContent = roll.die
  card.className = `dice-card roll-${rollOutcome(roll)}`
  result.textContent = detail.join(': ')
  sounds[roll.fate || roll.success ? 'heads' : 'tails']()
  await wait(650)
}

/** 2d6 판정: 주사위 두 개를 굴리고 보정치를 더한 합을 보여 준다. */
async function showMove(holder, { roll, text }, wait, calm) {
  const [title, ...detail] = text.split(': ')
  const cubes = roll.rolls.map(() => el('span', { className: 'd6' }, '?'))
  const result = el('p', {})
  const card = el('div', { className: 'dice-card rolling' }, el('strong', {}, title), el('div', { className: 'pair' }, ...cubes), result)
  holder.replaceChildren(card)
  if (!calm)
    for (let i = 0; i < 8; i++) {
      for (const cube of cubes) cube.textContent = Math.floor(Math.random() * 6) + 1
      await wait(70)
    }
  cubes.forEach((cube, i) => { cube.textContent = roll.rolls[i] })
  card.className = `dice-card roll-${rollOutcome(roll)}`
  result.textContent = detail.join(': ').replace(' → ', '\n')
  sounds[roll.success ? 'heads' : 'tails']()
  await wait(850)
}

const coinRow = count => Array.from({ length: count }, () => el('span', { className: 'coin' }))

function turnCoin(coin, heads) {
  coin.className = `coin ${heads ? 'heads' : 'tails'}`
  sounds[heads ? 'heads' : 'tails']()
}

/** 합: 양쪽 코인을 하나씩 뒤집어 위력을 올리고, 낮은 쪽의 코인을 하나 깨뜨린다. */
async function showClash(holder, { roll }, wait) {
  const sides = ['player', 'enemy'].map((key, i) => {
    const coins = el('div', { className: 'coins' })
    const power = el('span', { className: 'power' }, String(roll.bases[i]))
    return { key, coins, power, base: roll.bases[i], coin: roll.coins[i],
      node: el('div', { className: `fighter ${key}` }, el('strong', {}, roll.names[i]), power, coins) }
  })
  const title = el('p', { className: 'clash-title' })
  const card = el('div', { className: 'dice-card clash-card' }, title, el('div', { className: 'fighters' }, ...sides.map(side => side.node)))
  holder.replaceChildren(card)

  for (const [number, round] of roll.rounds.entries()) {
    title.textContent = `합 ${number + 1}`
    for (const side of sides) {
      side.nodes = coinRow(round[side.key].length)
      side.coins.replaceChildren(...side.nodes)
      side.now = side.base
      side.power.textContent = side.now
      side.node.classList.remove('ahead', 'behind')
    }
    await wait(140)
    for (let i = 0; i < Math.max(round.player.length, round.enemy.length); i++) {
      for (const side of sides) {
        if (i >= round[side.key].length) continue
        turnCoin(side.nodes[i], round[side.key][i])
        if (round[side.key][i]) side.now += side.coin
        side.power.textContent = side.now
      }
      await wait(COIN_MS)
    }
    if (round.loser) {
      const loser = sides.find(side => side.key === round.loser)
      const winner = sides.find(side => side !== loser)
      winner.node.classList.add('ahead')
      loser.node.classList.add('behind')
      loser.nodes.at(-1).classList.add('broken')
      sounds.crack()
    } else title.textContent = '무승부! 다시'
    await wait(380)
  }
  title.textContent = roll.success ? '합 승리!' : '합 패배...'
  card.classList.add(roll.success ? 'roll-success' : 'roll-failure')
  await wait(500)
}

/** 이긴 쪽이 남은 코인 수만큼 연달아 때린다. */
async function showStrike(holder, { roll }, wait) {
  const hits = roll.hits.map(({ damage, part }) => {
    const coin = el('span', { className: 'coin' })
    return { coin, node: el('div', { className: 'hit' }, coin, el('span', {}, String(damage)), part ? el('small', {}, part) : '') }
  })
  const power = el('span', { className: 'power' }, '0')
  const result = el('p', {}, `${roll.hits.length}연타`)
  const card = el('div', { className: `dice-card roll-${roll.success ? 'success' : 'failure'}` },
    el('strong', {}, `${roll.success || roll.heals ? '' : '적의 '}${roll.name}`), power, el('div', { className: 'hits' }, ...hits.map(hit => hit.node)), result)
  holder.replaceChildren(card)
  let total = 0
  await wait(140)
  for (const [i, { heads, damage }] of roll.hits.entries()) {
    turnCoin(hits[i].coin, heads)
    hits[i].node.classList.add('landed')
    total += damage
    power.textContent = total
    sounds.hit()
    card.classList.remove('impact')
    void card.offsetWidth // 다음 타격에서 흔들림을 처음부터 다시 재생한다.
    card.classList.add('impact')
    await wait(HIT_MS)
  }
  result.textContent = [roll.note, `${roll.heals ? '적 체력 회복' : '피해'} ${roll.damage}`].filter(Boolean).join('\n')
  await wait(550)
}
