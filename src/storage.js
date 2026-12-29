import { STATE_VERSION } from './engine/game.js'
import { findScenario } from './scenarios/index.js'

const KEY = 'trpg:save'

/** 저장할 수 없는 환경(사생활 보호 모드 등)에서도 게임은 계속되어야 하므로 성공 여부만 알린다. */
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}

/** 버전이 다르거나 시나리오·장면이 사라진 저장은 이어 할 수 없으므로 null. */
export function load() {
  try {
    const state = JSON.parse(localStorage.getItem(KEY))
    if (state?.version !== STATE_VERSION) return null
    return findScenario(state.scenarioId)?.scenes[state.sceneId] ? state : null
  } catch {
    return null
  }
}

export function clearSave() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // 저장소를 쓸 수 없으면 지울 것도 없다.
  }
}
