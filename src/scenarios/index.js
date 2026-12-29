import lighthouse from './lighthouse.json'

export const scenarios = [lighthouse]

export const findScenario = id => scenarios.find(scenario => scenario.id === id)
