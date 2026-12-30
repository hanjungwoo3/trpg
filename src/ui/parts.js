import { josa } from '../josa.js'
import { MAX_FATE_POINTS } from '../engine/game.js'
import { describeSkill } from '../engine/combat.js'
import { SANITY_MAX, agilityBonus, damageDie, followUps, headsChance, masteryOf, SKILLS } from '../rules/skills.js'
import { DANGER_PACE, eventHere, storyOf } from '../engine/master.js'
import { guardRate, wornGear } from '../engine/gear.js'
import { groupName } from '../engine/dungeon.js'
import { DEBILITIES, MAX_FOOD, headsBonus, isHungry, statOf } from '../engine/state.js'
import { relicInfo, xpToNext } from '../engine/rewards.js'
import { ATTACKS, resistances } from '../rules/elements.js'
import { SLOTS, describeGear } from '../rules/gear.js'
import { ALIGNMENTS, DEED_XP } from '../rules/alignments.js'
import { JOBS } from '../rules/jobs.js'
import { RACES } from '../rules/races.js'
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

/** 배부름 막대. 배가 고파지면 붉게 바뀐다. */
function foodBar(state) {
  const fill = el('span', { className: 'fill' })
  fill.style.width = `${state.food / MAX_FOOD * 100}%`
  return el('div', { className: isHungry(state) ? 'food hungry' : 'food' },
    el('span', { className: 'hp-text' }, `배부름 ${state.food}`, isHungry(state) ? el('small', {}, state.food ? ' 배고픔' : ' 굶주림') : ''),
    el('div', { className: 'bar', 'aria-hidden': 'true' }, fill))
}

/** 동료의 이름과 체력. */
function allyBar({ name, job, hp, maxHp }) {
  const bar = hpBar(`동료 ${name} (${JOBS[job].name})${hp ? '' : ' 쓰러짐'}`, hp, maxHp)
  bar.classList.add('ally-hp')
  return bar
}

/** 소지품 칸. 같은 아이템은 하나로 묶어 개수를 붙이고, 시작 선물은 맨 앞에 둔다. */
function itemList(scenario, state) {
  const { gift, relics, character: { items } } = state
  const chips = [...new Set(items)].map(id => {
    const { name, heal, weapon, food } = scenario.items[id]
    const effect = food ? ` 배부름 +${food}` : heal ? ` 회복 ${heal}` : weapon ? ` 피해 +${weapon}` : ''
    const count = items.filter(item => item === id).length
    return el('li', {}, count > 1 ? `${name} ×${count}` : name, effect && el('small', {}, effect))
  })
  chips.push(...relics.map(id => relicInfo(state, id)).map(({ name, text }) => el('li', { className: 'relic' }, name, el('small', {}, ` ${text}`))))
  if (gift)
    chips.unshift(el('li', { className: gift.bad ? 'gift-chip bad' : 'gift-chip' }, gift.name, el('small', {}, ` ${gift.text}`)))
  return el('ul', { className: 'items', 'aria-label': '소지품' }, ...(chips.length ? chips : [el('li', { className: 'empty' }, '아직 없음')]))
}

/** 부위마다 입은 방어구. */
function gearList(scenario, state) {
  const worn = wornGear(scenario, state)
  return el('ul', { className: 'items gear', 'aria-label': '방어구' }, ...Object.entries(SLOTS).map(([slot, label]) =>
    el('li', { className: worn[slot] ? '' : 'empty' }, `${label}: ${worn[slot]?.name ?? '맨몸'}`, worn[slot] ? el('small', {}, ` ${describeGear(worn[slot])}`) : '')))
}

/** 열쇠를 찾아야 하는 층에서만 나오는 한 줄. */
function keyLine({ hasKey, keyAt }) {
  if (hasKey) return el('p', { className: 'key-line found' }, '열쇠를 찾았다: 계단의 문을 열 수 있다')
  return keyAt == null ? '' : el('p', { className: 'key-line' }, '열쇠: 이 층 어딘가에 숨겨져 있다')
}

/** 선물로 바뀐 능력치에만 붙는 변화량. */
function statChange(amount) {
  if (!amount) return ''
  return el('small', { className: amount > 0 ? 'up' : 'down' }, ` ${amount > 0 ? '▲' : '▼'}${Math.abs(amount)}`)
}

/** 몬스터, 사건, 상자는 그림 없이 글자로 그린다. */
const monsterFigure = (scenario, id) => el('span', { className: 'thing' }, scenario.monsters[id].face)
const eventFigure = ({ face }) => el('span', { className: 'thing sign' }, face)

/** 싸울 때 지도 대신 보여 주는 글자 그림: 뒤의 적, 마주 보는 적, 우리 편의 차례로 선다. */
function battleView(scenario, { dungeon, combat, character, ally, pet }) {
  const faceOf = id => scenario.monsters[id].face
  const party = [`나${JOBS[character?.job] ? `(${JOBS[character.job].name})` : ''}`, ally && `${ally.name}${ally.hp ? '' : '(쓰러짐)'}`, pet?.name].filter(Boolean)
  return el('div', { className: 'view fighting', role: 'img', 'aria-label': `${josa(combat.name, '이', '가')} 앞을 막고 있음` },
    combat.others?.length ? el('div', { className: 'behind' }, combat.others.map(({ id }) => faceOf(id)).join('  ')) : '',
    el('div', { className: 'foe' }, faceOf(combat.id ?? dungeon.contents[dungeon.position].monster)),
    el('div', { className: 'party' }, party.join(' · ')))
}

/** 입체 지도에 그릴 거리(칸). 이보다 먼 칸은 어둠에 묻힌다. */
const SIGHT = 3
const DIR_NAMES = ['위', '오른쪽', '아래', '왼쪽']

/** 서 있는 칸에서 네 방향으로, 벽에 막힐 때까지 보이는 칸 → 방향. */
function lineOfSight({ size, cells, position }) {
  const seen = new Map()
  for (let dir = 0; dir < 4; dir++)
    for (let index = position, i = 0; i < SIGHT && isOpen(cells, index, dir); i++) {
      index = neighbor(size, index, dir)
      seen.set(index, dir)
    }
  return seen
}

let lastStep = null // 바로 앞에 그린 위치. 한 칸 움직였을 때만 지도를 미끄러뜨린다.

/**
 * 비스듬히 내려다본 입체 지도. 시점이 돌지 않아서 화면의 위아래 좌우가 이동 패드, 작은 지도와 언제나 같다.
 * 벽과 바닥은 CSS 3D 도형이고, 몬스터와 상자는 글자로 그 칸 위에 세운다. 싸울 때는 battleView를 보여 준다.
 */
export function dungeonView(scenario, state) {
  const { dungeon, combat, ally } = state
  const { floor, size, cells, contents, stairs, position, visited } = dungeon
  const sight = lineOfSight(dungeon)
  const lit = new Set([...visited, ...sight.keys()])
  const [column, row] = [position % size, Math.floor(position / size)]
  const notes = []
  const moved = lastStep?.floor === floor && lastStep.position !== position
  if (combat) {
    lastStep = { floor, position }
    return battleView(scenario, state)
  }

  const standing = index => {
    const content = contents[index]
    const event = eventHere(scenario, { contents, position: index, dilemma: index === position ? dungeon.dilemma : null })
    if (content?.monster) {
      const figure = monsterFigure(scenario, content.monster)
      if (moved && content.step !== undefined) {
        figure.classList.add('walk')
        figure.style.setProperty('--dx', [0, 1, 0, -1][content.step])
        figure.style.setProperty('--dy', [-1, 0, 1, 0][content.step])
      }
      const mates = (content.group ?? []).map(({ monster }, i) => {
        const mate = monsterFigure(scenario, monster)
        mate.classList.add('mate', i ? 'right' : 'left')
        return mate
      })
      return [figure, groupName(scenario, content), mates]
    }
    if (content?.chest) return [el('span', { className: 'thing box' }, '[상자]'), '상자']
    if (event) return [eventFigure(event), event.name]
    return null
  }
  const tiles = [...lit].flatMap(index => {
    const [x, y] = [(index % size) - column, Math.floor(index / size) - row]
    if (Math.abs(x) > SIGHT || Math.abs(y) > SIGHT) return []
    // 이웃 칸과 함께 쓰는 벽은 위쪽과 왼쪽 벽으로 한 번만 그린다.
    const walls = [0, 1, 2, 3].filter(dir => !isOpen(cells, index, dir) && !((dir === 1 || dir === 2) && hasTile(index, dir)))
    const parts = walls.map(dir => el('span', { className: `wall ${'nesw'[dir]}` }))
    if (index === stairs) parts.push(el('span', { className: 'steps' }))
    const [figure, name, mates = []] = standing(index) ?? []
    if (index === position) figure?.classList.add('here')
    if (figure) parts.push(...mates, figure)
    if (name && sight.has(index)) notes.push(`${DIR_NAMES[sight.get(index)]}에 ${name}`)
    if (index === position && ally) parts.push(el('span', { className: 'hero ally' }, ally.name[0]))
    if (index === position) parts.push(el('span', { className: figure ? 'hero beside' : 'hero' }, '나'))
    const tile = el('span', { className: visited.includes(index) ? 'tile' : 'tile dim' }, ...parts)
    tile.style.setProperty('--x', x)
    tile.style.setProperty('--y', y)
    return [tile]
  })
  function hasTile(index, dir) {
    const edge = dir === 1 ? index % size === size - 1 : index >= size * (size - 1)
    return !edge && lit.has(neighbor(size, index, dir))
  }

  const ground = el('div', { className: 'ground' }, ...tiles)
  if (moved) {
    const [dx, dy] = [column - (lastStep.position % size), row - Math.floor(lastStep.position / size)]
    if (Math.abs(dx) + Math.abs(dy) === 1) {
      ground.classList.add('slide')
      ground.style.setProperty('--dx', dx)
      ground.style.setProperty('--dy', dy)
    }
  }
  lastStep = { floor, position }

  return el('div', { className: 'view', role: 'img', 'aria-label': notes.join(', ') || '보이는 것이 없음' }, ground)
}

/** 가 본 칸과, 거기서 보이는 아직 안 가 본 칸(?)만 그리는 지도. 위쪽이 언제나 북쪽이다. */
export function dungeonMap({ size, cells, contents, stairs, position, facing, visited, known = [], keyAt }) {
  const seen = new Set(visited)
  const glimpsed = new Set(visited.flatMap(index =>
    [0, 1, 2, 3].filter(dir => isOpen(cells, index, dir)).map(dir => neighbor(size, index, dir))))
  const landmark = index =>
    known.includes(index) && index === keyAt ? ['key', '¶'] : contents[index]?.chest ? ['chest', '■'] : contents[index]?.event ? ['event', '★'] : index === stairs ? ['stairs', '≡'] : null
  const nodes = cells.map((_, index) => {
    if (!seen.has(index) && known.includes(index)) return el('span', { className: `cell ${landmark(index)[0]}` }, landmark(index)[1])
    if (!seen.has(index)) return el('span', { className: glimpsed.has(index) ? 'cell unknown' : 'cell' }, glimpsed.has(index) ? '?' : '')
    const walls = ['n', 'e', 's', 'w'].filter((_, dir) => !isOpen(cells, index, dir)).map(side => `wall-${side}`)
    const [kind, mark] =
      index === position ? ['here', '▲▶▼◀'[facing]]
      : contents[index]?.monster ? ['foe', '!']
      : landmark(index) ?? (isDeadEnd(cells, index) ? ['dead-end', '×'] : ['', ''])
    return el('span', { className: ['cell', 'seen', kind, ...walls].filter(Boolean).join(' ') }, mark)
  })
  const grid = el('div', { className: 'map-grid', role: 'img', 'aria-label': `지도: ${cells.length}칸 중 ${visited.length}칸 탐험` }, ...nodes)
  grid.style.setProperty('--size', size)
  return el('div', { className: 'map' }, grid,
    el('small', {}, '× 막다른 골목 · ? 안 가 본 길 · ! 몬스터 · ■ 상자 · ★ 사건 · ≡ 계단 · ¶ 열쇠'))
}

/** 적의 종족과, 공격 종류별 저항(%). 저항이 0인 종류는 적지 않는다. */
function elementLine(enemy) {
  const list = Object.entries(resistances(enemy)).map(([key, value]) => ({ name: ATTACKS[key], value }))
  const row = (label, className, test, show) => {
    const found = list.filter(({ value }) => test(value))
    return found.length ? el('span', { className }, el('b', {}, label), ' ', found.map(show).join(', ')) : ''
  }
  return el('p', { className: 'element' },
    enemy.race ? el('strong', {}, RACES[enemy.race].name) : '', ' ',
    row('약점', 'weak', value => value < 0, ({ name, value }) => `${name} ${value}%`), ' ',
    row('저항', 'tough', value => value > 0 && value < 100, ({ name, value }) => `${name} ${value}%`), ' ',
    row('면역', 'immune', value => value === 100, ({ name }) => name), ' ',
    row('치료됨', 'immune', value => value > 100, ({ name, value }) => `${name} ${value}%`))
}

/** 다가오는 위험의 단계. 끝까지 차면 보스가 가장 강해지고 뒷이야기가 달라진다. */
function dangerLine(scenario, state) {
  const { danger, steps } = storyOf(scenario, state)
  const { stage, clock } = state.story
  const over = stage >= steps.length
  return el('p', { className: 'danger-line' }, el('strong', {}, `${danger} `),
    el('span', { role: 'img', 'aria-label': `${steps.length}단계 중 ${stage}단계` }, '●'.repeat(stage) + '○'.repeat(steps.length - stage)),
    el('small', {}, over ? ' 이미 벌어진 일' : ` 다음까지 ${DANGER_PACE - clock}걸음`))
}

/** 상태창의 두 묶음. 휴대폰에서는 vitals만 위에 고정되고 details는 본문 아래로 간다. */
export function sheet(scenario, state) {
  const { character, combat, dungeon, level, xp, fatePoints, curse, gift, sanity } = state
  const { name, job, stats, hp, maxHp } = character
  const perks = {
    might: `한 대에 d${damageDie(statOf(state, 'might'))}`,
    agility: `앞면 +${Math.round(agilityBonus(statOf(state, 'agility')) * 100)}%`,
    wits: `추가 공격 ${followUps(statOf(state, 'wits'))}회`,
  }
  const enemy = combat && el('div', { className: 'enemy' }, el('h2', {}, combat.name), elementLine(combat), hpBar('적 체력', combat.hp, combat.maxHp), sanityBar(combat.sanity, headsChance(combat.sanity)),
    combat.poison ? el('p', { className: 'poison' }, `독 ${combat.poison} (턴마다 피해)`) : '',
    el('p', { className: 'intent' }, el('strong', {}, `준비: ${combat.skills[combat.next].name} `), describeSkill(combat.skills[combat.next]), Object.keys(state.gear).length ? ` → 방어구가 ${guardRate(scenario, state, combat.skills[combat.next])}% 막음` : ''),
    combat.others?.length ? el('p', { className: 'others' }, el('strong', {}, '뒤에: '), combat.others.map(({ name, hp, maxHp }) => `${name} ${hp}/${maxHp}`).join(', ')) : '')
  const scene = dungeon
    ? el('div', { className: 'explore' }, dungeonView(scenario, state), el('div', { className: 'side' }, enemy ?? '', dungeonMap(dungeon)))
    : enemy ?? ''

  const vitals = el('div', { className: 'vitals' },
    el('h2', {}, el('small', {}, el('span', { className: 'wide' }, '상태창 · '), `${JOBS[job] ? `${JOBS[job].name} ` : ''}레벨 ${level} (경험치 ${xp}/${xpToNext(level)}) `), name),
    hpBar('♥ 체력', hp, maxHp),
    sanityBar(sanity, headsChance(sanity, headsBonus(state))),
    foodBar(state),
    state.ally ? allyBar(state.ally) : '',
    scene,
    state.story ? dangerLine(scenario, state) : '',
    dungeon ? keyLine(dungeon) : '')
  const details = el('div', { className: 'details' },
    el('div', { className: 'stats' }, ...Object.entries(STATS).map(([key, label]) =>
      el('div', { className: 'stat-box' }, el('span', {}, label), ' ', el('strong', {}, String(statOf(state, key))), statChange(gift?.stats[key]),
        state.debilities.includes(key) ? el('small', { className: 'down' }, ` ${DEBILITIES[key]}`) : '',
        el('small', { className: 'perk' }, perks[key])))),
    JOBS[job] ? el('p', { className: 'job' }, el('strong', {}, `${JOBS[job].name} `), JOBS[job].text) : '',
    ALIGNMENTS[character.alignment] ? el('p', { className: 'job' }, el('strong', {}, `${ALIGNMENTS[character.alignment].name} 성향 `), `${ALIGNMENTS[character.alignment].text} 층마다 한 번 경험치 +${DEED_XP}`) : '',
    state.ally ? el('p', { className: 'job' }, el('strong', {}, `${josa(state.ally.name, '과', '와')}의 유대 ${state.ally.bond} `), '판정이 1만 모자라면 도와준다') : '',
    state.pet ? el('p', { className: 'job' }, el('strong', {}, `애완동물 ${state.pet.name} `), `턴마다 d4${state.pet.bonus ? ` +${state.pet.bonus}` : ''} 피해`) : '',
    el('p', { className: 'job' }, el('strong', {}, '숙련도 '), state.skills.map(id => `${SKILLS[id].name} ${state.mastery[id] ?? 0}% ${masteryOf(state.mastery[id]).name}`).join(' · ')),
    el('div', { className: 'bag' }, el('strong', {}, '방어구'), gearList(scenario, state)),
    el('div', { className: 'bag' }, el('strong', {}, '소지품'), itemList(scenario, state)),
    el('p', { className: 'fate-points', title: '합에서 지면 코인 하나를 되살리고, 판정에 실패하면 다시 굴립니다. 자동으로 1점을 씁니다.' },
      el('strong', {}, '운명점 '),
      el('span', { role: 'img', 'aria-label': `${MAX_FATE_POINTS}점 중 ${fatePoints}점` },
        '◆'.repeat(fatePoints) + '◇'.repeat(MAX_FATE_POINTS - fatePoints)),
      el('small', {}, ' 합 패배·판정 실패를 만회')),
    curse ? el('p', { className: 'curse' }, `불운: 내 판정 -${curse.penalty} (남은 ${curse.checks}번)`) : '')
  return [vitals, details]
}

export const rollOutcome = roll =>
  roll.tier === 'partial' ? 'partial' : roll.fate ? 'fate' : roll.critical ? 'critical' : roll.kind !== 'move' && roll.die === 1 ? 'fumble' : roll.success ? 'success' : 'failure'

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
