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

  visit(scenario.start, 'start')
  visit(scenario.deathScene, 'deathScene')
  while (queue.length) {
    const id = queue.shift()
    const { text, choices, combat, ending } = scenario.scenes[id]
    if (!text) errors.push(`${id}: text가 없음`)
    if ([choices, combat, ending].filter(Boolean).length !== 1)
      errors.push(`${id}: choices, combat, ending 중 정확히 하나가 필요함`)
    if (combat) {
      outcome(combat.win, `${id}.win`)
      if (combat.flee) outcome(combat.flee, `${id}.flee`)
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
