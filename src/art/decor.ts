import type { Sprite } from './pixels'

/**
 * Shop decor art. Each decor tier picks pieces from here; see src/render/decor.ts
 * for where they stand. Same palette keys and outline color as the rest of the art, and
 * sized against the 24×32 characters (a stool reaches their knee, a parasol clears their head).
 */

function sprite(rows: readonly string[]): Sprite {
  return { w: rows[0].length, h: rows.length, rows }
}

/** Bulbs hung on a sagging wire, `w` wide, colors cycling. */
function stringLights(w: number): Sprite {
  const colors = ['y', 'r', 'n', 'o', 'g']
  const rows = Array.from({ length: 5 }, () => [...'.'.repeat(w)])
  const span = 16
  for (let x = 0; x < w; x++) {
    const t = (x % span) / span
    const sag = Math.round(Math.sin(t * Math.PI) * 1.5)
    rows[sag][x] = 'k'
    if (x % span === span / 2) {
      rows[sag + 1][x] = 'k'
      rows[sag + 2][x] = colors[Math.floor(x / span) % colors.length]
    }
  }
  return sprite(rows.map((r) => r.join('')))
}

/** Little triangle flags strung along the top of the roof sign. */
function bunting(w: number): Sprite {
  const colors = ['r', 'y', 'n', 'w']
  const top = 'k'.repeat(w)
  const a: string[] = []
  const b: string[] = []
  for (let x = 0; x < w; x++) {
    const i = Math.floor(x / 4)
    const k = x % 4
    const c = colors[i % colors.length]
    a.push(k === 3 ? '.' : c)
    b.push(k === 1 ? c : '.')
  }
  return sprite([top, a.join(''), b.join('')])
}

export const DECOR = {
  stool: sprite([
    '.kkkkkkkk.',
    'krrrrrrrrk',
    'krwrrrrrRk',
    'kRRRRRRRRk',
    '.kkkkkkkk.',
    '.kR....Rk.',
    '.kR....Rk.',
    '.kRkkkkRk.',
    '.kR....Rk.',
    '.kk....kk.',
  ]),
  table: sprite([
    'kkkkkkkkkkkkkkkkkkkkkkkk',
    'kwwwwwwwwwwwwwwwwwwwwwwk',
    'kpppppppppppppppppppppPk',
    'kPPPPPPPPPPPPPPPPPPPPPPk',
    'kkkkkkkkkkkkkkkkkkkkkkkk',
    '..ke................ek..',
    '...ke..............ek...',
    '....ke............ek....',
    '.....ke..........ek.....',
    '.....keekkkkkkkkeek.....',
    '.....ke..........ek.....',
    '....ke............ek....',
    '...ke..............ek...',
    '..kk................kk..',
  ]),
  plant: sprite([
    '....g.g....',
    '..g.gGg.g..',
    '.gGgGgGgGg.',
    'gGgGgGgGgGg',
    '.gGgGgGgGG.',
    'gGgGGgGGgGg',
    '.gGGgGgGGg.',
    '..gGgGgGg..',
    '....kGk....',
    'kkkkkkkkkkk',
    'kooooooooOk',
    'kOOOOOOOOOk',
    '.kooooooOk.',
    '.koooooOOk.',
    '..kOOOOOk..',
    '...kkkkk...',
  ]),
  flag: sprite([
    'kkkkkkkkk',
    'kyyyyyyyk',
    'kyrrrrryk',
    'kyrwwwryk',
    'kyrrrrryk',
    'kyyyyyyyk',
    'kyrrrrryk',
    'kyrrrrryk',
    'kyyyyyyyk',
    'kkkkkkkkk',
    '....kE...',
    '....kE...',
    '....kE...',
    '....kE...',
    '....kE...',
    '....kE...',
    '....kE...',
    '...kkkk..',
  ]),
  lightbox: sprite([
    'kkkkkkkkkkkkkkkkkk',
    'kwwwwwwwwwwwwwwwwk',
    'kwyyyyyyyyyyyyyywk',
    'kwyrrrrrrrrrrrrywk',
    'kwyrwwrwwrwwrwrywk',
    'kwyrwrrwrrwrrwrywk',
    'kwyrwwrwwrwwrwrywk',
    'kwyrrrrrrrrrrrrywk',
    'kwyyyyyyyyyyyyyywk',
    'kwyRRyyRRyyRRyyywk',
    'kwyyyyyyyyyyyyyywk',
    'kwyyybbbbbbbbyyywk',
    'kwyyyyyyyyyyyyyywk',
    'kwwwwwwwwwwwwwwwwk',
    'kkkkkkkkkkkkkkkkkk',
    '..kE..........kE..',
    '..kE..........kE..',
    '..kE..........kE..',
    '..kE..........kE..',
    '..kE..........kE..',
    '.kkkk........kkkk.',
    '.kkkk........kkkk.',
  ]),
  neon: sprite([
    'kkkkkkkkkkkkkkkkkkkkkk',
    'khhhhhhhhhhhhhhhhhhhhk',
    'khzzzzzzzzzzzzzzzzzzhk',
    'khzhhhhhhhhhhhhhhhhzhk',
    'khzhhnnnhhhhhhnnnhhzhk',
    'khzhnhhhnhhhhnhhhnhzhk',
    'khzhnhhhhnhhnhhhhnhzhk',
    'khzhnhhhhhnnhhhhhnhzhk',
    'khzhhhhhhhhhhhhhhhhzhk',
    'khzhhyyyyyyyyyyyyhhzhk',
    'khzhhhhhhhhhhhhhhhhzhk',
    'khzhhcchcchcchcchhhzhk',
    'khzhhhhhhhhhhhhhhhhzhk',
    'khzzzzzzzzzzzzzzzzzzhk',
    'khhhhhhhhhhhhhhhhhhhhk',
    'kkkkkkkkkkkkkkkkkkkkkk',
    '...kE............kE...',
    '...kE............kE...',
    '...kE............kE...',
    '...kE............kE...',
    '...kE............kE...',
    '...kE............kE...',
    '..kkkk..........kkkk..',
    '..kkkk..........kkkk..',
  ]),
  spiritHouse: sprite([
    '........kk........',
    '.......kYYk.......',
    '......kYyyYk......',
    '.....kYyyyyYk.....',
    '....kYyyyyyyYk....',
    '...kYYYYYYYYYYk...',
    '..kYyyyyyyyyyyYk..',
    '.kYYYYYYYYYYYYYYk.',
    'kkkkkkkkkkkkkkkkkk',
    '.kwwwwwwwwwwwwwwk.',
    '.kwRRkkkkkkkkRRwk.',
    '.kwRRkyyyyyykRRwk.',
    '.kwRRkyYYYYykRRwk.',
    '.kwRRkyyyyyykRRwk.',
    '.kwRRkkkkkkkkRRwk.',
    '.kwwwwwwwwwwwwwwk.',
    'kkkkkkkkkkkkkkkkkk',
    'kYyYyYyYyYyYyYyYyk',
    '.kkkkkkkkkkkkkkkk.',
    '..y.g.y.g.y.g.y...',
    '...g.y.g.y.g.y....',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.......kTtk.......',
    '.....kkkkkkkk.....',
    '....kTTTTTTTTk....',
    '....kkkkkkkkkk....',
  ]),
  parasol: sprite([
    '.............krrrrk.............',
    '............krwrrwrk............',
    '..........kwrwwrrwwrwk..........',
    '........kwrrwwrrrrwwrrwk........',
    '......kwwrrwwwrrrrwwwrrwwk......',
    '....kwwrrrwwwrrrrrrwwwrrrwwk....',
    '..kwwwrrrwwwwrrrrrrwwwwrrrwwwk..',
    'kwwwrrrrwwwwrrrrrrrrwwwwrrrrwwwk',
    'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
    'krrrk...krrrk...krrrk...krrrk...',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '...............kE...............',
    '.............kkkkkk.............',
  ]),
  parasolBig: sprite([
    '................knnnnk................',
    '...............knwnnwnk...............',
    '.............kwnwwnnwwnwk.............',
    '...........kwnnwwnnnnwwnnwk...........',
    '........kwwnnnwwnnnnnnwwnnnwwk........',
    '......kwwnnnnwwwnnnnnnwwwnnnnwwk......',
    '....kwwwnnnnwwwnnnnnnnnwwwnnnnwwwk....',
    '..kwwwnnnnnwwwwnnnnnnnnwwwwnnnnnwwwk..',
    'kwwwwnnnnnwwwwnnnnnnnnnnwwwwnnnnnwwwwk',
    'kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk',
    'knnnk...knnnk...knnnk...knnnk...knnnk.',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '..................kE..................',
    '................kkkkkk................',
  ]),
  fan: sprite([
    '.kkkkk.',
    'keeeeek',
    'kewEwek',
    'keEkEek',
    'kewEwek',
    'keeeeek',
    '.kkkkk.',
    '...k...',
    '..kkk..',
  ]),
  stringLights: stringLights(96),
  bunting: bunting(72),
} as const satisfies Record<string, Sprite>

export type DecorSpriteId = keyof typeof DECOR
