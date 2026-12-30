import { EFFECT_KEYS } from '../engine/effects.js'
import { MASTER_EFFECT_KEYS } from '../engine/master.js'
import { attackError, resistError } from '../rules/elements.js'
import { SLOTS } from '../rules/gear.js'
import { RACES } from '../rules/races.js'
import { STATS } from '../rules/character.js'

/** 시나리오의 끊어진 연결과 오타를 찾아 오류 문장 목록으로 돌려준다. */
export function validateScenario(scenario) {
  const errors = []
  const reached = new Set()
  const queue = []

  const visit = (id, where) => {
    if (!scenario.scenes[id]) errors.push(`${where}: 없는 장면 "${id}"`)
    else if (!reached.has(id)) {
      reached.add(id)
      queue.push(id)
    }
  }
  const item = (id, where) => {
    if (id && !scenario.items[id]) errors.push(`${where}: 없는 아이템 "${id}"`)
  }
  const outcome = (value, where) => {
    if (!value) return errors.push(`${where}: 결과가 없음`)
    visit(value.next, where)
    for (const effect of value.effects ?? []) {
      item(effect.addItem, where)
      item(effect.removeItem, where)
    }
  }

  const skills = (enemy, where) => {
    const wrong = resistError(enemy.resist) ?? (enemy.race && !RACES[enemy.race] ? `없는 종족 "${enemy.race}"` : null)
    if (wrong) errors.push(`${where}: ${wrong}`)
    if (!enemy.skills?.length) errors.push(`${where}: skills가 없음`)
    for (const { name, attack, aim, area } of enemy.skills ?? []) {
      const mistake = (attack && attackError(attack)) ?? (aim?.some(part => !SLOTS[part]) ? '없는 부위' : aim && area ? 'aim과 area는 함께 쓸 수 없음' : null)
      if (mistake) errors.push(`${where}: "${name}" ${mistake}`)
    }
    for (const { name, base, coin, coins } of enemy.skills ?? [])
      if (!name || !(base >= 0) || !(coin > 0) || !(coins >= 1)) errors.push(`${where}: 잘못된 스킬 "${name}"`)
    if (new Set(enemy.skills?.map(skill => skill.coins)).size !== (enemy.skills?.length ?? 0)) errors.push(`${where}: 공격 횟수(coins)가 같은 스킬이 있음`)
  }

  for (const [id, { slot, defense, resist }] of Object.entries(scenario.items)) {
    if (!slot) continue
    const mistake = !SLOTS[slot] ? `없는 부위 "${slot}"` : !(defense >= 0) ? 'defense가 없음' : resistError(resist)
    if (mistake) errors.push(`items.${id}: ${mistake}`)
  }
  for (const [id, monster] of Object.entries(scenario.monsters ?? {})) skills(monster, `monsters.${id}`)
  const effects = (list, where) => {
    for (const effect of list ?? []) {
      item(effect.addItem, where)
      item(effect.removeItem, where)
      if (effect.fight && !scenario.monsters[effect.fight]) errors.push(`${where}: 없는 몬스터 "${effect.fight}"`)
      for (const key of Object.keys(effect)) if (![...EFFECT_KEYS, ...MASTER_EFFECT_KEYS].includes(key)) errors.push(`${where}: 없는 효과 "${key}"`)
    }
  }
  for (const [id, { options }] of Object.entries(scenario.events ?? {})) {
    if (!options.some(option => option.stat)) errors.push(`events.${id}: 아이템 없이 할 수 있는 행동이 없음`)
    options.forEach((option, i) => {
      const where = `events.${id}[${i}]`
      item(option.item, where)
      if (option.stat && !STATS[option.stat]) errors.push(`${where}: 없는 능력치 "${option.stat}"`)
      for (const tier of option.stat ? ['full', 'partial', 'miss'] : ['done']) {
        const result = option[tier]
        if (!result?.text) errors.push(`${where}.${tier}: 결과가 없음`)
        effects(result?.effects, `${where}.${tier}`)
        if (result?.choose && tier !== 'partial') errors.push(`${where}.${tier}: choose는 partial에만 쓸 수 있음`)
        for (const choice of result?.choose ?? []) effects(choice.effects, `${where}.${tier}.choose`)
      }
    })
  }
  for (const [id, story] of Object.entries(scenario.stories ?? {})) {
    for (const event of story.events) if (!scenario.events?.[event]) errors.push(`stories.${id}: 없는 사건 "${event}"`)
    for (const guardian of Object.keys(story.guardians)) if (!scenario.monsters[guardian]) errors.push(`stories.${id}: 없는 몬스터 "${guardian}"`)
    for (const step of story.steps) effects(step.effects, `stories.${id}.steps`)
  }
  visit(scenario.start, 'start')
  visit(scenario.deathScene, 'deathScene')
  while (queue.length) {
    const id = queue.shift()
    const { text, choices, combat, dungeon, ending } = scenario.scenes[id]
    if (!text) errors.push(`${id}: text가 없음`)
    if ([choices, combat, dungeon, ending].filter(Boolean).length !== 1)
      errors.push(`${id}: choices, combat, dungeon, ending 중 정확히 하나가 필요함`)
    if (combat) {
      skills(combat.enemy, id)
      outcome(combat.win, `${id}.win`)
      if (combat.flee) outcome(combat.flee, `${id}.flee`)
    }
    if (dungeon) {
      outcome(dungeon.win, `${id}.win`)
      for (const snack of dungeon.snacks ?? []) item(snack, `${id}.snacks`)
      dungeon.floors.forEach((floor, i) => {
        const where = `${id}.floors[${i}]`
        for (const chest of floor.chests) if (!['relic', 'gear'].includes(chest)) item(chest, where)
        if (floor.chests.includes('gear') && !floor.gear?.length) errors.push(`${where}: gear 상자가 있는데 gear 목록이 없음`)
        for (const id of floor.gear ?? []) if (!scenario.items[id]?.slot) errors.push(`${where}: 방어구가 아님 "${id}"`)
        for (const monster of [...floor.monsters, floor.guardian])
          if (monster && !scenario.monsters[monster]) errors.push(`${where}: 없는 몬스터 "${monster}"`)
        if (floor.monsterCount + floor.chests.length + (floor.eventCount ?? 0) + 2 > floor.size ** 2 - 2) errors.push(`${where}: 칸이 모자람`)
        if (!floor.flavor.length) errors.push(`${where}: flavor가 없음`)
      })
      if (!dungeon.floors.at(-1).guardian) errors.push(`${id}: 마지막 층에 guardian이 없으면 끝낼 수 없음`)
    }
    if (choices && !choices.some(c => !c.requires))
      errors.push(`${id}: 조건 없는 선택지가 하나는 있어야 함`)
    choices?.forEach((choice, i) => {
      const where = `${id}.choices[${i}]`
      item(choice.requires?.item, where)
      if (choice.check) {
        if (!STATS[choice.check.stat]) errors.push(`${where}: 없는 능력치 "${choice.check.stat}"`)
        outcome(choice.check.success, `${where}.success`)
        outcome(choice.check.failure, `${where}.failure`)
      } else outcome(choice, where)
    })
  }
  for (const id of Object.keys(scenario.scenes))
    if (!reached.has(id)) errors.push(`${id}: 도달할 수 없는 장면`)
  return errors
}
