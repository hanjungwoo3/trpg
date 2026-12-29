import dungeon from './dungeon.json'

export const scenarios = [dungeon]

export const findScenario = id => scenarios.find(scenario => scenario.id === id)
