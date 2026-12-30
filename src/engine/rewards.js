import { josa } from '../josa.js'
import { STATS } from '../rules/character.js'
import { JOBS } from '../rules/jobs.js'
import { RELICS, offerRelics } from '../rules/relics.js'
import { SKILLS, learnSkill, offerSkills, rivalSkill } from '../rules/skills.js'
import { growAlly } from './ally.js'
import { describeSkill } from './combat.js'
import { addLog } from './state.js'

/**
 * 전투 뒤에 고르는 보상. state.rewards에 쌓이고 앞에서부터 하나씩 고른다.
 * { kind: 'stat' } | { kind: 'skill', options } | { kind: 'relic', options }
 */
const CHOICES = 3

export const xpToNext = level => level * 6

function rewardLevel(state, rng) {
  state.rewards.push({ kind: 'stat' })
  if (state.level % 2 === 0) state.rewards.push({ kind: 'skill', options: offerSkills(JOBS[state.character.job]?.learn ?? Object.keys(SKILLS), state.skills, CHOICES, rng) })
}

/** why는 경험치를 얻은 까닭을 앞에 붙일 때 쓴다. */
export function gainXp(state, amount, rng, why = '') {
  const { character } = state
  state.xp += amount
  addLog(state, 'system', `${why}경험치 +${amount}`)
  while (state.xp >= xpToNext(state.level)) {
    state.xp -= xpToNext(state.level)
    state.level++
    character.maxHp += 5
    character.hp = Math.min(character.maxHp, character.hp + Math.ceil(character.maxHp / 2))
    addLog(state, 'gift', `레벨 업! 레벨 ${state.level} (최대 체력 +5, 체력 절반 회복)`)
    growAlly(state)
    rewardLevel(state, rng)
  }
}

export const rewardRelic = (state, rng) => state.rewards.push({ kind: 'relic', options: offerRelics(state.relics, CHOICES, rng) })

export function gainRelic(state, id) {
  state.relics.push(id)
  addLog(state, 'gift', `유물 획득: ${RELICS[id].name} (${RELICS[id].text})`)
}

export function rewardActions({ rewards: [{ kind, options }], skills }) {
  if (kind === 'stat') return Object.entries(STATS).map(([key, label]) => ({ id: `level:${key}`, label: `${josa(label, '을', '를')} 1 올린다` }))
  if (kind === 'relic') return options.map(id => ({ id: `relic:${id}`, label: `유물 「${RELICS[id].name}」: ${RELICS[id].text}` }))
  const learn = options.map(id => {
    const rival = rivalSkill(skills, id)
    return { id: `learn:${id}`, label: `「${SKILLS[id].name}」 배우기 [${describeSkill(SKILLS[id])}]${rival ? ` ↔ ${SKILLS[rival].name}` : ''}` }
  })
  return [...learn, { id: 'learn:none', label: '지금 스킬을 그대로 쓴다' }]
}

/** 고른 보상을 준다. 능력치는 최대 체력도 바꾸므로 raiseStat을 받아서 쓴다. */
export function takeReward(state, actionId, raiseStat) {
  const [kind, id] = actionId.split(':')
  state.rewards.shift()
  if (kind === 'level') raiseStat(state.character, id, 1)
  else if (kind === 'relic') gainRelic(state, id)
  else if (id !== 'none') {
    state.skills = learnSkill(state.skills, id)
    addLog(state, 'gift', `새 스킬: ${SKILLS[id].name}`)
  }
}
