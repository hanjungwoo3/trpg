import { josa } from '../josa.js'
import { MAX_FATE_POINTS } from '../engine/game.js'
import { describeSkill } from '../engine/combat.js'
import { SANITY_MAX, agilityBonus, damageDie, followUps, headsChance } from '../rules/skills.js'
import { xpToNext } from '../engine/dungeon.js'
import { RELICS } from '../rules/relics.js'
import { isDeadEnd, isOpen, neighbor } from '../rules/maze.js'
import { STATS } from '../rules/character.js'
import { el } from './dom.js'

function hpBar(label, hp, maxHp) {
  const fill = el('span', { className: 'fill' })
  fill.style.width = `${(hp / maxHp) * 100}%`
  return el('div', { className: hp / maxHp <= 0.3 ? 'hp low' : 'hp' },
    el('span', { className: 'hp-text' }, `${label} ${hp}/${maxHp}`),
    el('div', { className: 'bar', 'aria-hidden': 'true' }, fill))
}

/** 정신력 막대. 가운데가 0이고 왼쪽은 -100, 오른쪽은 100이다. */
function sanityBar(sanity, chance) {
  const fill = el('span', { className: 'fill' })
  const width = Math.abs(sanity) / SANITY_MAX * 50
  fill.style.width = `${width}%`
  fill.style.marginLeft = `${sanity < 0 ? 50 - width : 50}%`
  return el('div', { className: sanity < 0 ? 'sanity shaken' : 'sanity' },
    el('span', { className: 'hp-text' }, `정신력 ${sanity} `, el('small', {}, `앞면 ${Math.round(chance * 100)}%`)),
    el('div', { className: 'bar', 'aria-hidden': 'true' }, fill))
}

/** 소지품 칸. 같은 아이템은 하나로 묶어 개수를 붙이고, 시작 선물은 맨 앞에 둔다. */
function itemList(scenario, items, gift, relics) {
  const chips = [...new Set(items)].map(id => {
    const { name, heal, weapon, armor } = scenario.items[id]
    const effect = heal ? ` 회복 ${heal}` : weapon ? ` 피해 +${weapon}` : armor ? ` 방어 +${armor}` : ''
    const count = items.filter(item => item === id).length
    return el('li', {}, count > 1 ? `${name} ×${count}` : name, effect && el('small', {}, effect))
  })
  chips.push(...relics.map(id => el('li', { className: 'relic' }, RELICS[id].name, el('small', {}, ` ${RELICS[id].text}`))))
  if (gift)
    chips.unshift(el('li', { className: gift.bad ? 'gift-chip bad' : 'gift-chip' }, gift.name, el('small', {}, ` ${gift.text}`)))
  return el('ul', { className: 'items', 'aria-label': '소지품' }, ...(chips.length ? chips : [el('li', { className: 'empty' }, '아직 없음')]))
}

/** 선물로 바뀐 능력치에만 붙는 변화량. */
function statChange(amount) {
  if (!amount) return ''
  return el('small', { className: amount > 0 ? 'up' : 'down' }, ` ${amount > 0 ? '▲' : '▼'}${Math.abs(amount)}`)
}

/** 몬스터 id → 그림 주소. src/assets/monsters/에 id와 같은 이름의 webp를 넣으면 쓰인다. */
const PICTURES = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/monsters/*.webp', { eager: true, query: '?url', import: 'default' }))
    .map(([path, url]) => [path.split('/').at(-1).replace('.webp', ''), url]))

/** 1인칭 화면 속 몬스터. 그림이 없으면 글자 얼굴로 그린다. scale은 가까울수록 1에 가깝다. */
function monsterFigure(scenario, id, scale) {
  const { face } = scenario.monsters[id]
  if (!PICTURES[id]) return el('span', { className: 'thing' }, face)
  const picture = el('img', { src: PICTURES[id], alt: '' })
  picture.style.height = `${scale * 88}%`
  return el('span', { className: 'thing' }, picture)
}

/** 1인칭 화면에서 칸 경계가 화면 가운데로 모이는 비율. n번째 값이 n칸 앞의 경계다. */
const PLANES = [1, 0.6, 0.34, 0.19]

function wallShape(kind, depth, points) {
  const shape = el('span', { className: `wall ${kind}` })
  shape.style.clipPath = `polygon(${points.map(([x, y]) => `${50 + x * 50}% ${50 + y * 50}%`).join(', ')})`
  shape.style.setProperty('--depth', depth)
  return shape
}

/** 바라보는 쪽의 통로를 이미지 없이 CSS 도형으로 그린 1인칭 화면. */
export function dungeonView(scenario, { dungeon, combat }) {
  const { size, cells, contents, stairs, position, facing } = dungeon
  const shapes = []
  const things = [] // 벽에 가려지지 않게 마지막에 그린다.
  let label = '어둠 속으로 길게 이어진 통로'
  let index = position
  for (let depth = 0; depth < PLANES.length - 1; depth++) {
    const [near, far] = [PLANES[depth], PLANES[depth + 1]]
    for (const [side, turn] of [[-1, 3], [1, 1]]) {
      const open = isOpen(cells, index, (facing + turn) % 4)
      const outer = open ? far : near
      shapes.push(wallShape(open ? 'opening' : 'side', depth,
        [[side * near, -outer], [side * far, -far], [side * far, far], [side * near, outer]]))
    }
    if (depth > 0) {
      const content = contents[index]
      const mark = content?.chest ? '[■]' : index === stairs ? '≡' : ''
      if (content?.monster) things.unshift(monsterFigure(scenario, content.monster, near))
      else if (mark) {
        const thing = el('span', { className: 'thing' }, mark)
        thing.style.fontSize = `${near * 1.6}rem`
        things.unshift(thing)
      }
    }
    if (!isOpen(cells, index, facing)) {
      shapes.push(wallShape('front', depth, [[-far, -far], [far, -far], [far, far], [-far, far]]))
      label = depth === 0 ? '바로 앞이 벽' : `${depth}칸 앞이 벽`
      break
    }
    index = neighbor(size, index, facing)
  }
  if (combat) {
    const foe = monsterFigure(scenario, contents[position].monster, 1)
    foe.classList.add('foe')
    things.splice(0, things.length, foe)
  }
  return el('div', { className: 'view', role: 'img', 'aria-label': combat ? `${josa(combat.name, '이', '가')} 앞을 막고 있음` : label }, ...shapes, ...things)
}

/** 가 본 칸과, 거기서 보이는 아직 안 가 본 칸(?)만 그리는 지도. 위쪽이 언제나 북쪽이다. */
export function dungeonMap({ size, cells, contents, stairs, position, facing, visited }) {
  const seen = new Set(visited)
  const glimpsed = new Set(visited.flatMap(index =>
    [0, 1, 2, 3].filter(dir => isOpen(cells, index, dir)).map(dir => neighbor(size, index, dir))))
  const nodes = cells.map((_, index) => {
    if (!seen.has(index)) return el('span', { className: glimpsed.has(index) ? 'cell unknown' : 'cell' }, glimpsed.has(index) ? '?' : '')
    const walls = ['n', 'e', 's', 'w'].filter((_, dir) => !isOpen(cells, index, dir)).map(side => `wall-${side}`)
    const [kind, mark] =
      index === position ? ['here', '▲▶▼◀'[facing]]
      : contents[index]?.monster ? ['foe', '!']
      : contents[index]?.chest ? ['chest', '■']
      : index === stairs ? ['stairs', '≡']
      : isDeadEnd(cells, index) ? ['dead-end', '×']
      : ['', '']
    return el('span', { className: ['cell', 'seen', kind, ...walls].filter(Boolean).join(' ') }, mark)
  })
  const grid = el('div', { className: 'map-grid', role: 'img', 'aria-label': `지도: ${cells.length}칸 중 ${visited.length}칸 탐험` }, ...nodes)
  grid.style.setProperty('--size', size)
  return el('div', { className: 'map' }, grid,
    el('small', {}, '× 막다른 골목 · ? 안 가 본 길 · ! 몬스터 · ■ 상자 · ≡ 계단'))
}

/** 상태창에 들어갈 요소 목록. 전투 중이면 적의 상태도 붙는다. */
export function sheet(scenario, { character, combat, dungeon, level, xp, fatePoints, curse, gift, sanity, relics }) {
  const { name, stats, hp, maxHp, items } = character
  const perks = {
    might: `한 대에 d${damageDie(stats.might)}`,
    agility: `앞면 +${Math.round(agilityBonus(stats.agility) * 100)}%`,
    wits: `추가 공격 ${followUps(stats.wits)}회`,
  }
  const parts = [
    el('h2', {}, el('small', {}, `상태창 · 레벨 ${level} (경험치 ${xp}/${xpToNext(level)}) `), name),
    hpBar('♥ 체력', hp, maxHp),
    sanityBar(sanity, headsChance(sanity, agilityBonus(stats.agility, curse?.penalty))),
    el('div', { className: 'stats' }, ...Object.entries(STATS).map(([key, label]) =>
      el('div', { className: 'stat-box' }, el('span', {}, label), ' ', el('strong', {}, String(stats[key])), statChange(gift?.stats[key]),
        el('small', { className: 'perk' }, perks[key])))),
    el('div', { className: 'bag' }, el('strong', {}, '소지품'), itemList(scenario, items, gift, relics)),
  ]
  parts.push(el('p', { className: 'fate-points', title: '합에서 지면 코인 하나를 되살리고, 판정에 실패하면 다시 굴립니다. 자동으로 1점을 씁니다.' },
    el('strong', {}, '운명점 '),
    el('span', { role: 'img', 'aria-label': `${MAX_FATE_POINTS}점 중 ${fatePoints}점` },
      '◆'.repeat(fatePoints) + '◇'.repeat(MAX_FATE_POINTS - fatePoints)),
    el('small', {}, ' 합 패배·판정 실패를 만회')))
  if (curse)
    parts.push(el('p', { className: 'curse' }, `불운: 내 판정 -${curse.penalty} (남은 ${curse.checks}번)`))
  const enemy = combat && el('div', { className: 'enemy' }, el('h2', {}, combat.name), hpBar('적 체력', combat.hp, combat.maxHp), sanityBar(combat.sanity, headsChance(combat.sanity)),
    combat.poison ? el('p', { className: 'poison' }, `독 ${combat.poison} (턴마다 피해)`) : '',
    el('p', { className: 'intent' }, el('strong', {}, `준비: ${combat.skills[combat.next].name} `), describeSkill(combat.skills[combat.next])))
  if (dungeon)
    parts.push(el('div', { className: 'explore' }, dungeonView(scenario, { dungeon, combat }),
      el('div', { className: 'side' }, enemy ?? '', dungeonMap(dungeon))))
  else if (enemy) parts.push(enemy)
  return parts
}

export const rollOutcome = roll =>
  roll.fate ? 'fate' : roll.critical ? 'critical' : roll.die === 1 ? 'fumble' : roll.success ? 'success' : 'failure'

export function logEntry({ type, text, roll }) {
  if (type === 'action') return el('p', { className: type }, `> ${text}`)
  if (!roll) return el('p', { className: type }, text)
  const badge = roll.kind === 'clash' ? '合' : roll.kind === 'strike' ? String(roll.damage) : String(roll.die)
  return el('div', { className: `roll ${rollOutcome(roll)}${roll.stage ? ' staged' : ''}` },
    el('span', { className: 'd20', 'aria-hidden': 'true' }, badge), el('p', {}, text))
}

/** 새 기록을 차례로 보여 준다. 가운데에 크게 보여 준 판정(staged)은 기다리지 않는다. */
export function animateEntries(entries) {
  let delay = 0
  for (const entry of entries) {
    entry.style.setProperty('--delay', `${delay}ms`)
    entry.classList.add('new')
    if (entry.classList.contains('roll') && !entry.classList.contains('staged')) delay += 700
  }
}
