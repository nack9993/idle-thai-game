/**
 * Pixel-art sprites as character maps, shared by the Pixi scene and the DOM HUD.
 * Pure data: no Pixi or DOM imports.
 */

export const PAL = {
  k: 0x3a2420, // outline
  w: 0xfff8e8, // highlight
  p: 0xefe2c4, // plate
  P: 0xcdb892, // plate shade
  r: 0xd9473b, // red
  R: 0xa8302b, // dark red
  o: 0xf39a3a, // orange
  O: 0xc9692a, // dark orange
  y: 0xffd447, // yellow
  Y: 0xe0a92a, // gold
  g: 0x78c24a, // green
  G: 0x3f8a3a, // dark green
  b: 0x9a5a32, // grilled meat
  B: 0x5e3420, // char
  t: 0xc98a52, // wood
  T: 0x9a5f36, // dark wood
  s: 0xffd2a6, // skin
  S: 0xe0a477, // skin shade
  n: 0x2f9e9a, // teal
  N: 0x1f6f6c, // dark teal
  u: 0x3d6fc4, // blue
  U: 0x27488a, // dark blue
  e: 0xb7bcc2, // steel
  E: 0x6b7076, // dark steel
  m: 0xf6cf8e, // noodle
  h: 0x2e2430, // hair
  x: 0xe85d3a, // shirt
  X: 0xb8432a, // shirt shade
  v: 0x3b4a6b, // pants
  V: 0x28324a, // pants shade
  q: 0x3d6fc4, // cap
  Q: 0x27488a, // cap brim
} as const

export type PalKey = keyof typeof PAL
export type Palette = Partial<Record<string, number>>

export interface Sprite {
  w: number
  h: number
  rows: readonly string[]
}

function sprite(rows: readonly string[]): Sprite {
  return { w: rows[0].length, h: rows.length, rows }
}

export const DISH = {
  'moo-ping': sprite([
    '............',
    '..kk.kk.kk..',
    '.kbbkbbkbbk.',
    'TkbBkbBkbBkT',
    '.kBBkBBkBBk.',
    '..kk.kk.kk..',
    '............',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'som-tam': sprite([
    '............',
    '............',
    '....kkkk....',
    '..kkgwgGkk..',
    '.kgGgrrgGgk.',
    '.kGgRrgGwgk.',
    'kpkgGgggGkpk',
    'kppkkkkkkppk',
    'kwpppppppppk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
    '............',
  ]),
  'pad-thai': sprite([
    '............',
    '............',
    '....kkkk....',
    '..kkomomkk..',
    '.komOmgmoOk.',
    '.kmogOomgyk.',
    'kpkoOmmoykpk',
    'kppkkkkkkppk',
    'kwpppppppppk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
    '............',
  ]),
  'kuay-tiew': sprite([
    '............',
    '............',
    '............',
    '.kkkkkkkkkk.',
    'kOmomgmOmbmk',
    'kmOmbmOmgmOk',
    'kwwwwwwwwwwk',
    '.kwrwwrwwrk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'cha-thai': sprite([
    '.......k....',
    '.......r....',
    '.kkkkkkrkkk.',
    '.kwwwwwrwwk.',
    '.kwwwwwrwwk.',
    '..kooooook..',
    '..kowoooOk..',
    '..kowoooOk..',
    '...koooOk...',
    '...koooOk...',
    '...kkkkkk...',
    '............',
  ]),
} as const

export const ICON = {
  cart: sprite([
    '............',
    '.kkkkkkkkkk.',
    'krrwwrrwwrrk',
    '.kkkkkkkkkk.',
    '.kT......Tk.',
    '.kT......Tk.',
    'kkkkkkkkkkkk',
    'kttttttttttk',
    'kTTTTTTTTTTk',
    'kkkkkkkkkkkk',
    '..kek..kek..',
    '...k....k...',
  ]),
  chef: sprite([
    '............',
    '..kk.kk.kk..',
    '.kwwkwwkwwk.',
    'kwwwwwwwwwwk',
    'kwwwwwwwwwPk',
    '.kwwwwwwwPk.',
    '..kwwwwwwk..',
    '..kwwwwwwk..',
    '..kPPPPPPk..',
    '..kkkkkkkk..',
    '............',
    '............',
  ]),
  up: sprite([
    '............',
    '.....kk.....',
    '....kwgk....',
    '...kwgggk...',
    '..kggggggk..',
    '.kggggggggk.',
    '.kkkggggkkk.',
    '...kggggk...',
    '...kggggk...',
    '...kGGGGk...',
    '...kkkkkk...',
    '............',
  ]),
  truck: sprite([
    '............',
    '............',
    'kkkkkkkk....',
    'kyyyyyyk....',
    'kywyyyykkkk.',
    'kyyyyyykwwuk',
    'kyyyyyykwuuk',
    'kYYYYYYkuuuk',
    'kkkkkkkkkkkk',
    '.kek...kek..',
    '..k.....k...',
    '............',
  ]),
  waiter: sprite([
    '............',
    '.....kk.....',
    '....kkkk....',
    '...kwwwwk...',
    '..kwwwwwek..',
    '.kwwwwwwwek.',
    '.kwwwwwwwek.',
    'kkkkkkkkkkkk',
    'keeeeeeeeeek',
    '.kkkkkkkkkk.',
    '............',
    '............',
  ]),
  manager: sprite([
    '....kkkk....',
    '..kkkeekkk..',
    '.ktkkkkkktk.',
    '.ktwwwwwwtk.',
    '.ktwkkkwwtk.',
    '.ktwwwwwwtk.',
    '.ktwkkkkwtk.',
    '.ktwwwwwwtk.',
    '.ktwkkkwwtk.',
    '.ktwwwwwwtk.',
    '.kttttttttk.',
    '.kkkkkkkkkk.',
  ]),
  stool: sprite([
    '............',
    '............',
    '..kkkkkkkk..',
    '.krrwrrrrrk.',
    '.kRRRRRRRRk.',
    '..kkkkkkkk..',
    '..kr....rk..',
    '..kr....rk..',
    '..krkkkkrk..',
    '.kr......rk.',
    '.kr......rk.',
    '.kk......kk.',
  ]),
  megaphone: sprite([
    '............',
    '.........kk.',
    '.......kkrk.',
    '.....kkrrrk.',
    '.kkkkrrrrrk.',
    '.kwwkrrrrrk.',
    '.kwwkrrrrrk.',
    '.kkkkrrrrrk.',
    '...k.kkrrrk.',
    '...k...kkrk.',
    '...kk....kk.',
    '............',
  ]),
  heart: sprite([
    '............',
    '............',
    '..kkk..kkk..',
    '.krrrkkrrrk.',
    'krwrrrrrrrRk',
    'krrrrrrrrrRk',
    '.krrrrrrrRk.',
    '..krrrrrRk..',
    '...krrrRk...',
    '....krRk....',
    '.....kk.....',
    '............',
  ]),
  close: sprite([
    '..........',
    '.kk....kk.',
    '.kwk..kwk.',
    '..kwkkwk..',
    '...kwwk...',
    '...kwwk...',
    '..kwkkwk..',
    '.kwk..kwk.',
    '.kk....kk.',
    '..........',
  ]),
} as const

export const COIN = sprite([
  '..kkkkk..',
  '.kywwyyk.',
  'kywyyyyYk',
  'kyyyYyyYk',
  'kyyyYyyYk',
  'kyyyYyyYk',
  'kyyyyyYYk',
  '.kyYYYYk.',
  '..kkkkk..',
])

export const STAR = sprite([
  '....k....',
  '...kyk...',
  'kkkyyykkk',
  'kywyyyyyk',
  '.kyyyyyk.',
  '..kyyyk..',
  '.kyykyyk.',
  '.kyk.kyk.',
  '.kk...kk.',
])

export const CHECK = sprite([
  '.kkkkk.',
  'kgggggk',
  'kggggwk',
  'kwggwgk',
  'kgwwggk',
  'kggggGk',
  '.kkkkk.',
])

export const LOCK = sprite([
  '..kkk..',
  '.k...k.',
  '.k...k.',
  'kkkkkkk',
  'kyyyyyk',
  'kyykyyk',
  'kYYkYYk',
  'kkkkkkk',
])

const BODY_TAIL = [
  '.kkxxxxxxkk.',
  'kxxxxxxxxxxk',
  'kxXxxxxxxXxk',
  'ksXxxxxxxXsk',
  'kkXXXXXXXXkk',
  '.kvvvvvvvvk.',
  '.kvvVkkVvvk.',
  '.kvvk..kvvk.',
  '.kkkk..kkkk.',
]

/** Customers seen from behind, queuing at the cart. */
export const CUSTOMER = [
  sprite([
    '...kkkkkk...',
    '..khhhhhhk..',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    '.kShhhhhhSk.',
    '...kssssk...',
    ...BODY_TAIL,
  ]),
  sprite([
    '...kkkkkk...',
    '..khhhhhhk..',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    '.khhhhhhhhk.',
    'kxkhhhhhhkxk',
    'kxkhhhhhhkxk',
    'kxXkhhhhkXxk',
    'ksXxkhhkxXsk',
    'kkXXXXXXXXkk',
    '.kvvvvvvvvk.',
    '.kvvVkkVvvk.',
    '.kvvk..kvvk.',
    '.kkkk..kkkk.',
  ]),
  sprite([
    '...kkkkkk...',
    '..kqqqqqqk..',
    '.kqqqqqqqqk.',
    '.kQQQQQQQQk.',
    '.khhhhhhhhk.',
    '.kShhhhhhSk.',
    '...kssssk...',
    ...BODY_TAIL,
  ]),
] as const

/** Palette swaps applied over PAL for customer variety. */
export const OUTFITS: readonly Palette[] = [
  { x: 0xf2c94c, X: 0xc99a2e, v: 0x4a5fa8, V: 0x33427a },
  { x: 0x5bb8a6, X: 0x3a8a7a, v: 0x6b4a3a, V: 0x4a3328, h: 0x6b3f2a },
  { x: 0xe85d3a, X: 0xb8432a, v: 0x2e3a52, V: 0x1f2738 },
  { x: 0xd58ac4, X: 0xa8649a, v: 0xf2e3c4, V: 0xc9b892, s: 0xe8b48a, S: 0xc48a62 },
  { x: 0xffffff, X: 0xd9d2c4, v: 0x2f9e9a, V: 0x1f6f6c, q: 0xd9473b, Q: 0xa8302b },
  { x: 0x8bc34a, X: 0x5f8f2e, v: 0x5a4a8a, V: 0x3e3366, h: 0x8a5a2a, s: 0xc98a62, S: 0xa36a48 },
]

/** The vendor inside the cart, upper body only. */
export const VENDOR = sprite([
  '...kkkkkk...',
  '..khhhhhhk..',
  '.krrrrrrrrk.',
  '.khsshhsshk.',
  '.kssssssssk.',
  '.kskssssksk.',
  '.kSssssssSk.',
  '..kssrrssk..',
  '...kkkkkk...',
  '.kkwwwwwwkk.',
  'kxxwwwwwwxxk',
  'kxxwwwwwwxxk',
])

export interface Run {
  x: number
  y: number
  len: number
  color: number
}

/** Collapses a sprite into horizontal runs of one colour, for cheap drawing. */
export function spriteRuns(s: Sprite, swap: Palette = {}): Run[] {
  const runs: Run[] = []
  s.rows.forEach((row, y) => {
    let x = 0
    while (x < row.length) {
      const ch = row[x]
      if (ch === '.') {
        x++
        continue
      }
      let end = x + 1
      while (end < row.length && row[end] === ch) end++
      const color = swap[ch] ?? PAL[ch as PalKey]
      runs.push({ x, y, len: end - x, color })
      x = end
    }
  })
  return runs
}

export function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`
}
