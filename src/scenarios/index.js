import { withBestiary } from './bestiary.js'
import bestiary from './bestiary.txt?raw'
import dungeon from './dungeon.json'
import master from './master.json'

export const scenarios = [withBestiary({ ...dungeon, ...master }, bestiary)]

export const findScenario = id => scenarios.find(scenario => scenario.id === id)
