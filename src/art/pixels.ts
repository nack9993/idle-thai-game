/**
 * Pixel-art sprites as character maps, shared by the Pixi scene and the DOM HUD.
 * Pure data: no Pixi or DOM imports.
 */
import type { DishId } from '../core/types'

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
  H: 0x1c1620, // hair shade
  c: 0xf2917a, // cheek blush
  x: 0xe85d3a, // shirt
  X: 0xb8432a, // shirt shade
  v: 0x3b4a6b, // pants
  V: 0x28324a, // pants shade
  q: 0x3d6fc4, // cap
  Q: 0x27488a, // cap brim
  i: 0x4a2a35, // iris
  j: 0x55465c, // hair highlight
  z: 0xf7835e, // shirt highlight
  d: 0xc98a62, // skin deep shade
  a: 0x4a2e26, // vendor hair, dark brown
  A: 0x2c1a17, // vendor hair shade
  l: 0x74493a, // vendor hair highlight
} as const

export type PalKey = keyof typeof PAL
export type Palette = Partial<Record<string, number>>

export interface Sprite {
  w: number
  h: number
  rows: readonly string[]
  /** Colours for keys this sprite defines itself (imported art); other keys fall back to PAL. */
  pal?: Palette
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
  'luk-chin-ping': sprite([
    '............',
    '..kk.kk.kk..',
    '.kowkowkowk.',
    'TkoOkoOkoOkT',
    '.kOOkOOkOOk.',
    '..kk.kk.kk..',
    '............',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'kai-tod': sprite([
    '............',
    '.....kkkk...',
    '....kooook..',
    '...koOooOok.',
    '...kOoOoOok.',
    '..kkOOOOOk..',
    '.kwk.kkkk...',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppgGppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'hoi-tod': sprite([
    '............',
    '............',
    '............',
    '...kkkkkk...',
    '.kkyYyoyYkk.',
    'kyYoyewyYoyk',
    'kYyygyYyGyYk',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'roti': sprite([
    '............',
    '............',
    '.kkkkkkkkkk.',
    '.kywkyYkywk.',
    '.kYykwykYyk.',
    '.kkkkkkkkkk.',
    '.kyYkywkyYk.',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'taengmo-pun': sprite([
    '........k...',
    '........g...',
    '.kkkkkkkgkk.',
    '.kwwwwwwgwk.',
    '.kwwwwwwgwk.',
    '..krrrrrrk..',
    '..krwrrrRk..',
    '..krwrrrRk..',
    '...krrrRk...',
    '...kGgGgk...',
    '...kkkkkk...',
    '............',
  ]),
  'khao-man-kai': sprite([
    '............',
    '............',
    '...kkkkkkk..',
    '..kmSmSmSmk.',
    '.kwmmmmmmmwk',
    '.kwwwwwwwwgk',
    'kwwwwwwwwgGk',
    'kppkkkkkkppk',
    'kwpppppppppk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
    '............',
  ]),
  'khao-kha-moo': sprite([
    '............',
    '............',
    '...kkkkkk...',
    '..kbBbbBbk..',
    '.kbBbBbbBbk.',
    '.kwYywwwGgk.',
    'kwwwwwwwgGwk',
    'kppkkkkkkppk',
    'kwpppppppppk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
    '............',
  ]),
  'kaprao': sprite([
    '............',
    '....kkkk....',
    '..kkwwwwkk..',
    '.kwwwyywwwk.',
    '.kbwwyYwwgk.',
    'kbBgwwwwbGbk',
    'kBbGbBgbBgBk',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'tom-yum-kung': sprite([
    '............',
    '............',
    '...r....g...',
    '.kkkkkkkkkk.',
    'kOrwoOgoroOk',
    'koOrroOorwOk',
    'kwwwwwwwwwwk',
    '.kwrwwrwwrk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'oliang': sprite([
    '.......k....',
    '.......E....',
    '..kkkkkEkk..',
    '..kwBBBEwk..',
    '..kBwBBEBk..',
    '..kBBwBBBk..',
    '..kBBBBwBk..',
    '..kBBBBBBk..',
    '...kBBBBk...',
    '...kBBBBk...',
    '...kkkkkk...',
    '............',
  ]),
  'khanom-jeeb': sprite([
    '............',
    '..kkk..kkk..',
    '.koOokkoOok.',
    '.kyyykkyyyk.',
    '.kYyYkkYyYk.',
    '..kkk..kkk..',
    'kTTTTTTTTTTk',
    'ktTtTtTtTtTk',
    'ktttttttttTk',
    'kTTTTTTTTTTk',
    '.kkkkkkkkkk.',
    '............',
  ]),
  'ped-yang': sprite([
    '............',
    '............',
    '............',
    '..kkkkkkkk..',
    '.kRrRrRrRrk.',
    'kRrwRrwRrwRk',
    'kbObbObbObbk',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'kuay-jap': sprite([
    '............',
    '............',
    '............',
    '.kkkkkkkkkk.',
    'kbwwbobwwbok',
    'kwwbtbwwbtbk',
    'kwwwwwwwwwwk',
    '.kwuwwuwwuk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'khao-moo-daeng': sprite([
    '............',
    '............',
    '...kkkkkk...',
    '..krRrrRrk..',
    '.krwrRrwrRk.',
    '.kwwwwYywgk.',
    'kwwwwwwwwgGk',
    'kppkkkkkkppk',
    'kwpppppppppk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
    '............',
  ]),
  'bua-loy': sprite([
    '............',
    '............',
    '............',
    '.kkkkkkkkkk.',
    'kpcppgppypck',
    'kppypcpgpppk',
    'kwwwwwwwwwwk',
    '.kwnwwnwwnk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'khao-soi': sprite([
    '............',
    '....kkk.....',
    '...kmmmk....',
    '.kkkmYmkkkk.',
    'kOoOkkkoOgok',
    'koOomomoOoOk',
    'kwwwwwwwwwwk',
    '.kwGwwGwwGk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'massaman': sprite([
    '............',
    '............',
    '............',
    '.kkkkkkkkkk.',
    'kOOyOObOOyOk',
    'kObOOyOOOrOk',
    'kwwwwwwwwwwk',
    '.kwYwwYwwYk.',
    '.kwwwwwwwPk.',
    '..kwwwwwPk..',
    '...kwwwwk...',
    '....kkkk....',
  ]),
  'poo-pad-pong-karee': sprite([
    '............',
    '..kk....kk..',
    '.krrk..krrk.',
    '.kRrkkkkRrk.',
    'kyykrrrrkyyk',
    'kyYyRrrRyYyk',
    'kYyYyYgyYyYk',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'khao-niao-mamuang': sprite([
    '............',
    '............',
    '............',
    '.kkkk.kkkk..',
    'kyyyykwwwwk.',
    'kyYyykwpwwwk',
    'kYYYYkwwwwgk',
    '.kkkkkkkkkk.',
    'kwppppppppPk',
    'kPppppppppPk',
    '.kPPPPPPPPk.',
    '..kkkkkkkk..',
  ]),
  'cha-thai-pun': sprite([
    '.......k....',
    '....kkkrk...',
    '..kwwwwrwwk.',
    '.kkkkkkrkkk.',
    '..kooooook..',
    '..kowoooOk..',
    '..kowoooOk..',
    '..kooooOOk..',
    '...koooOk...',
    '...koooOk...',
    '...kkkkkk...',
    '............',
  ]),
} as const satisfies Record<DishId, Sprite>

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
  farm: sprite([
    '.......kkk..',
    '..kkk.kgggk.',
    '.kgggkgggGk.',
    '.kGggkgGGk..',
    '..kGGkGGk...',
    '...kkGkk....',
    '....kGk.....',
    '....kGk.....',
    '..kkkGkkkk..',
    '.kbbbbbbbBk.',
    'kbBbbbBbbbBk',
    '.kkkkkkkkkk.',
  ]),
  /** Pantry tab: a produce crate with greens and a chilli on top. */
  crate: sprite([
    '....gG..ro..',
    '...gGgG.orR.',
    'kkkkkkkkkkkk',
    'ktttttttttTk',
    'kTTTTTTTTTTk',
    'ktktttttktTk',
    'ktttttttttTk',
    'kTTTTTTTTTTk',
    'ktktttttktTk',
    'ktttttttttTk',
    'kTTTTTTTTTTk',
    'kkkkkkkkkkkk',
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

/** Back to the title screen: a little house. */
export const HOME = sprite([
  '.....kk.....',
  '....krrk....',
  '...krrrrk...',
  '..krrrrrrk..',
  '.krrrrrrrrk.',
  'kkkkkkkkkkkk',
  '.kwwwwwwwwk.',
  '.kwwkkkwwwk.',
  '.kwwkTkwnnk.',
  '.kwwkTkwnnk.',
  '.kwwkTkwwwk.',
  '.kkkkkkkkkk.',
])

/** Tutorial hand, pointing down at what to tap. */
export const HAND = sprite([
  '.kkkkkkk.',
  '.kUuuuuk.',
  '.kkkkkkk.',
  'ksSsSsSsk',
  'kssssssSk',
  'kssssssSk',
  '.ksssssk.',
  '..kssk...',
  '..kssk...',
  '..kssk...',
  '..kssk...',
  '...kk....',
])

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

export const SUN = sprite([
  '....o....',
  '.o.kkk.o.',
  '..kywyk..',
  '.kywyyyk.',
  'okyyyyyko',
  '.kyyyyYk.',
  '..kyYYk..',
  '.o.kkk.o.',
  '....o....',
])

export const MOON = sprite([
  '..kkkk...',
  '.kwyyk...',
  'kwyyk....',
  'kyyyk....',
  'kyyyk....',
  'kyyyyk.kk',
  '.kyyyyyYk',
  '..kYYYYk.',
  '...kkkk..',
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

/** Map landmarks, one per location id in core/data LOCATIONS. Drawn bottom-aligned on a street corner. */
export const LANDMARK: Record<string, Sprite> = {
  // Home alley: a tin-roof house with a potted plant by the door.
  soi: sprite([
    '................',
    '.......kk.......',
    '.....kkeekk.....',
    '...kkeeeeeekk...',
    '.kkeeEeeeeEeekk.',
    'kEEEEEEEEEEEEEEk',
    '.kppppppppppppk.',
    '.kpkkkpppkkkkpk.',
    '.kpkukpppkTTkpk.',
    '.kpkkkpppkTTkpk.',
    '.kppppppGkTTkpk.',
    '.kPPPPPgGkTykPk.',
    'kkkkkkkkkkkkkkkk',
    '................',
  ]),
  // Night market: two striped stall tents.
  'talad-nat': sprite([
    '................',
    '..kkkk....kkkk..',
    '.krwrwk..kowowk.',
    'krwrwrwkkowowowk',
    'kRRRRRRkkOOOOOOk',
    '.kT..Tk..kT..Tk.',
    '.kT..Tk..kT..Tk.',
    '.kkkkkk..kkkkkk.',
    '.kmyrbk..kgyobk.',
    '.kTTTTk..kTTTTk.',
    '.kT..Tk..kT..Tk.',
    '.kT..Tk..kT..Tk.',
    'kkkkkkkkkkkkkkkk',
    '................',
  ]),
  // Shophouse: windows upstairs, awning and steel shutters below.
  'tuek-thaew': sprite([
    'kkkkkkkkkkkkkkkk',
    'kooooooooooooook',
    'kOOOOOOOOOOOOOOk',
    'kppppppppppppppk',
    'kpkukpkukpkukppk',
    'kpkUkpkUkpkUkppk',
    'kppppppppppppppk',
    'krrrrrrrrrrrrrrk',
    'kwrwrwrwrwrwrwrk',
    'kkkkkkkkkkkkkkkk',
    'keEeEeEeEeEkTTkk',
    'keEeEeEeEeEkTTkk',
    'kkkkkkkkkkkkkkkk',
    '................',
  ]),
  // Yaowarat: vertical gold-and-red signs around a lantern.
  yaowarat: sprite([
    '.kkk........kkk.',
    '.kyk........kyk.',
    '.krk.kkkkkk.krk.',
    '.kyk.kRRRRk.kyk.',
    '.krk.kRyyRk.krk.',
    '.kyk.kRRRRk.kyk.',
    '.krk.kkkkkk.krk.',
    '.kkkkkkkkkkkkkk.',
    '.kppppppppppppk.',
    '.kpkuukppkuukpk.',
    '.kpkUUkppkUUkpk.',
    '.kpppppkkpppppk.',
    'kkkkkkkkkkkkkkkk',
    '................',
  ]),
  // Mall: a lit sign over a glass front.
  hang: sprite([
    '................',
    '.kkkkkkkkkkkkkk.',
    '.kyyyyyyyyyyyyk.',
    '.kYYYYYYYYYYYYk.',
    'kkkkkkkkkkkkkkkk',
    'kunununununununk',
    'kUUUUUUUUUUUUUUk',
    'kunununununununk',
    'kUUUUUUUUUUUUUUk',
    'keeeeekwwkeeeeek',
    'keEeEekwwkeEeEek',
    'keeeeekwwkeeeeek',
    'kkkkkkkkkkkkkkkk',
    '................',
  ]),
}

/** The orange-and-white cat that lives by the stall, sitting up with its tail curled. */
export const CAT = sprite([
  '..k.........k.....',
  '.kok.......kok....',
  '.kOok.....koOk....',
  '.kooOkkkkkOook....',
  'koooooooooooook...',
  'koookwoookwoook...',
  'koookkoookkoook...',
  'koccwwwrwwwccok...',
  '.kwwwwkwkwwwwk....',
  '..kkwwwwwwwkk.....',
  '..koowwwwwook..kk.',
  '.kooowwwwwooOk.kok',
  '.kooowwwwwooOk.kok',
  '.kOoowwwwwoOOk.kok',
  '.kOoowwwwwoOOkkOk.',
  '.kOOkwwkwwkOOOOk..',
  '..kkkkkkkkkkkkk...',
])

/** The cat blinking, tail flicked down along the ground. */
export const CAT_BLINK = sprite([
  '..k.........k.....',
  '.kok.......kok....',
  '.kOok.....koOk....',
  '.kooOkkkkkOook....',
  'koooooooooooook...',
  'koooooooooooook...',
  'kookkkoookkkook...',
  'koccwwwrwwwccok...',
  '.kwwwwkwkwwwwk....',
  '..kkwwwwwwwkk.....',
  '..koowwwwwook.....',
  '.kooowwwwwooOk....',
  '.kooowwwwwooOk....',
  '.kOoowwwwwoOOk.kk.',
  '.kOoowwwwwoOOkkOok',
  '.kOOkwwkwwkOOOOOOk',
  '..kkkkkkkkkkkkkkk.',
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
      const color = swap[ch] ?? s.pal?.[ch] ?? PAL[ch as PalKey]
      runs.push({ x, y, len: end - x, color })
      x = end
    }
  })
  return runs
}

export function hex(c: number): string {
  return `#${c.toString(16).padStart(6, '0')}`
}
