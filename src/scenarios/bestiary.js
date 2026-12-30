/**
 * bestiary.txt의 한 줄을 몬스터 하나로 만든다. 줄에는 이름과 등장 글만 쓰고, 수치는 층(== 1~3), 싸움법, 몸에서 나온다.
 * 이름 앞의 !는 우두머리다. 체력과 경험치가 많은 대신 드물게 나온다.
 */

/** 몸의 재질. word는 기술 이름에, attack은 기술의 공격 종류에, wrap은 글자 얼굴에 쓰인다. */
const BODIES = {
  fire: { word: '불꽃', attack: 'fire', wrap: ['~{', '}~'], resist: { fire: 200, cold: -50, slash: 30 } },
  cold: { word: '얼음', attack: 'cold', wrap: ['*(', ')*'], resist: { cold: 200, fire: -50, pierce: 30 } },
  water: { word: '물살', attack: 'cold', wrap: ['~(', ')~'], resist: { cold: 50, blunt: 50, energy: -50 } },
  air: { word: '돌풍', attack: 'slash', wrap: ['@~', '~@'], resist: { physical: 50, energy: -30, poison: 100, cold: -20 } },
  poison: { word: '맹독', attack: 'poison', wrap: ['%(', ')%'], resist: { poison: 200, fire: -40, blunt: 30 } },
  energy: { word: '번개', attack: 'energy', wrap: ['+<', '>+'], resist: { energy: 100, pierce: 30, cold: -40 } },
  stone: { word: '바위', attack: 'blunt', wrap: ['[#', '#]'], resist: { pierce: 50, slash: 30, blunt: -50, poison: 50 } },
  metal: { word: '쇳덩이', attack: 'blunt', wrap: ['[|', '|]'], resist: { magic: 100, slash: 40, blunt: -40 } },
  crystal: { word: '수정', attack: 'energy', wrap: ['<*', '*>'], resist: { blunt: -50, slash: 30, energy: 100, fire: 30 } },
  bone: { word: '뼈다귀', attack: 'pierce', wrap: ['[', ']'], resist: { blunt: -50, pierce: 50, cold: 50, poison: 100 } },
  rot: { word: '썩은', attack: 'poison', wrap: ['(', ')..'], resist: { fire: -50, slash: -20, cold: 40, poison: 100 } },
  ghost: { word: '싸늘한', attack: 'cold', wrap: ['~(', ')~'], resist: { physical: 100, energy: -50, cold: 50 } },
  blood: { word: '핏빛', attack: 'slash', wrap: ['o(', ')o'], resist: { pierce: 50, blunt: 30, cold: -50, poison: 50 } },
  plant: { word: '덩굴', attack: 'poison', wrap: ['w(', ')w'], resist: { slash: -40, fire: -40, blunt: 50, poison: 50 } },
  wood: { word: '나뭇가지', attack: 'blunt', wrap: ['Y(', ')Y'], resist: { slash: -30, fire: -60, pierce: 40, poison: 30 } },
  ooze: { word: '끈적이', attack: 'poison', wrap: ['(~', '~)'], resist: { slash: -50, blunt: 50, poison: 60 } },
  shell: { word: '껍데기', attack: 'blunt', wrap: ['/(', ')\\'], resist: { blunt: -50, slash: 40, pierce: 20, cold: -20 } },
  scale: { word: '비늘', attack: 'slash', wrap: ['<(', ')>'], resist: { pierce: -40, slash: 30, fire: 30, cold: -20 } },
  fur: { word: '털북숭이', attack: 'slash', wrap: ['{', '}'], resist: { slash: -40, fire: -20, cold: 40 } },
  wing: { word: '날갯짓', attack: 'slash', wrap: ['^(', ')^'], resist: { pierce: -50, blunt: 20, energy: -20 } },
  flesh: { word: '거친', attack: 'blunt', wrap: ['(', ')'], resist: { slash: -30, poison: -30, blunt: 20 } },
  armor: { word: '갑옷', attack: 'slash', wrap: ['[|', '|]'], resist: { slash: 40, pierce: 20, blunt: -40, energy: -30 } },
  cloth: { word: '소매', attack: 'energy', wrap: ['/|', '|\\'], resist: { blunt: -40, slash: -20, energy: 50 } },
  demon: { word: '지옥', attack: 'fire', wrap: ['}(', '){'], resist: { fire: 100, cold: -40, energy: -20, slash: 30 } },
  void: { word: '공허', attack: 'energy', wrap: [':(', '):'], resist: { physical: 40, poison: 100, energy: -40, fire: -20 } },
}

const FACES = {
  undead: 'x_x', humanoid: '>_<', elemental: 'o_o', demon: '`w´', arachnid: 'oo:oo', reptile: 'O-O', beast: '•ㅅ•', fey: '^o^', construct: '=_=',
}

/**
 * 싸움법. 층마다 다른 값은 [1층, 2층, 3층]이고, 스킬 이름의 @는 몸의 낱말로 바뀐다.
 * 스킬은 [이름, 연타, 기본값, 코인값, 공격 종류(@는 몸의 종류), 노리는 부위(area면 광역), 정신력 피해]의 차례다.
 */
const STYLES = {
  brute: { hp: 1.2, quick: -1, skills: [['@ 박치기', 1, [3, 7, 9], [3, 7, 8], '@', 'body'], ['묵직한 내려치기', 2, [3, 5, 8], [2, 4, 5], 'blunt', 'head arms']] },
  blade: { hp: 1, quick: 0, skills: [['@ 베기', 2, [3, 5, 7], [2, 4, 5], 'slash', 'arms body'], ['연달아 찌르기', 3, [2, 4, 6], [2, 3, 4], 'pierce', 'legs body']] },
  mage: { hp: 0.85, quick: 0, skills: [['@ 마법탄', 4, [2, 4, 6], [1, 2, 3], '@', 'area'], ['중얼중얼 저주', 1, [3, 6, 7], [4, 6, 6], 'cold', 'head', [5, 8, 12]]] },
  quick: { hp: 0.8, quick: 1, skills: [['@ 할퀴기', 5, [2, 4, 6], [1, 1, 2], 'slash', 'legs arms'], ['날쌘 덮치기', 2, [2, 5, 7], [2, 4, 4], 'pierce', 'head body']] },
  siren: { hp: 0.85, quick: 0, skills: [['@ 비명', 1, [3, 5, 7], [3, 5, 5], 'energy', 'area', [8, 12, 15]], ['스산한 손길', 3, [2, 3, 6], [1, 2, 3], 'cold', 'arms head', [3, 5, 6]]] },
  venom: { hp: 0.95, quick: 0, skills: [['@ 독니', 2, [3, 5, 7], [2, 4, 5], 'pierce', 'legs'], ['독 뿌리기', 4, [2, 4, 6], [1, 2, 3], 'poison', 'area']] },
}
const TIERS = { hp: [19, 38, 56], defense: [10, 12, 13], xp: [3, 4, 6] }
const CHIEF = { hp: 1.3, xp: 2 }
/** 층의 후보 목록에 들어가는 횟수. 많을수록 자주 나온다. */
const WEIGHT = { core: 6, common: 2, chief: 1 }

function createMonster(name, traits, text, tier, chief) {
  const [race, style, body] = traits.split(' ')
  const { word, wrap, resist, attack } = BODIES[body]
  const { hp, quick, skills } = STYLES[style]
  return {
    race, resist, name, face: wrap.join(` ${FACES[race]} `), text,
    hp: Math.round(TIERS.hp[tier] * hp * (chief ? CHIEF.hp : 1)),
    defense: TIERS.defense[tier] + quick,
    xp: TIERS.xp[tier] + (chief ? CHIEF.xp : 0),
    flee: 10 + quick,
    skills: skills.map(([skill, coins, base, coin, kind, aim, fear]) => ({
      name: skill.replace('@', word), attack: { [kind === '@' ? attack : kind]: 100 }, ...(aim === 'area' ? { area: true } : { aim: aim.split(' ') }),
      base: base[tier], coin: coin[tier], coins, ...(fear && { fear: fear[tier] }),
    })),
  }
}

/** 도감의 몬스터를 시나리오에 더하고, 던전의 층마다 어울리는 몬스터를 후보에 넣는다. 받은 시나리오는 바꾸지 않는다. */
export function withBestiary(scenario, source) {
  const monsters = { ...scenario.monsters }
  const pools = [[], [], []]
  let tier = 0
  for (const line of source.split('\n')) {
    if (line.startsWith('== ')) tier = Number(line.slice(3)) - 1
    if (line.startsWith('#') || !line.includes('|')) continue
    const [mark, name, traits, text] = line.split('|')
    const chief = mark.startsWith('!')
    const id = `b-${mark.replace('!', '')}` // 원래 있던 몬스터와 id가 겹치지 않게 한다.
    monsters[id] = createMonster(name, traits, text, tier, chief)
    pools[tier].push(...Array(chief ? WEIGHT.chief : WEIGHT.common).fill(id))
  }
  const addPool = scene => scene.dungeon ? { ...scene, dungeon: { ...scene.dungeon, floors: scene.dungeon.floors.map((floor, i) =>
    ({ ...floor, monsters: [...Array(WEIGHT.core).fill(floor.monsters).flat(), ...(pools[i] ?? [])] })) } } : scene
  return { ...scenario, monsters, scenes: Object.fromEntries(Object.entries(scenario.scenes).map(([id, scene]) => [id, addPool(scene)])) }
}
