/**
 * Pixel-art sprites as character maps, shared by the Pixi scene and the DOM HUD.
 * Pure data: no Pixi or DOM imports.
 */
import type { DishId } from '../core/types'
import { DISH_ART } from './farmSprites'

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

/** Menu icons, imported from art-src/dishes; about 24px across, so draw them at half the usual scale. */
export const DISH: Record<DishId, Sprite> = DISH_ART

export const ICON = {
  /** Store: a red gift with a gold ribbon. */
  gift: sprite([
    '...kk..kk...',
    '..kyyk.kyyk.',
    '..kykkkkyk..',
    '.kkkkkkkkkk.',
    'kwrrkyykrrRk',
    'krrrkyykrrRk',
    'kkkkkkkkkkkk',
    '.krrkyykrRk.',
    '.krrkyykrRk.',
    '.krrkyykrRk.',
    '.kRRkYYkRRk.',
    '.kkkkkkkkkk.',
  ]),
  /** Mailbox letters: sealed, and opened. */
  mail: sprite([
    'kkkkkkkkkkkk',
    'ktwwwwwwwwtk',
    'kwtwwwwwwtwk',
    'kwwtwwwwtwwk',
    'kwwwtrrtwwwk',
    'kwwwwrrwwwwk',
    'kwwwwwwwwwwk',
    'kppppppppppk',
    'kkkkkkkkkkkk',
  ]),
  mailOpen: sprite([
    '.....kk.....',
    '....kttk....',
    '...kttttk...',
    '..kkkkkkkk..',
    '.kkwwwwwwkk.',
    'kPkweeeewkPk',
    'kwkwwwwwwkwk',
    'kwwkwwwwkwwk',
    'kwwwkkkkwwwk',
    'kwwwwwwwwwwk',
    'kppppppppppk',
    'kkkkkkkkkkkk',
  ]),
  back: sprite([
    '...kk...',
    '..kwk...',
    '.kwwkkkk',
    'kwwwwwwk',
    'kwwwwwwk',
    '.kwwkkkk',
    '..kwk...',
    '...kk...',
  ]),
  /** VIP. */
  crown: sprite([
    '............',
    '.....kk.....',
    '.k..kyyk..k.',
    'kyk.kyyk.kyk',
    'kyykyyyykyyk',
    'kywyyyyyyyYk',
    'kyyyyyyyyyYk',
    'kyyryyuyyrYk',
    'kyyyyyyyyyYk',
    'kYYYYYYYYYYk',
    'kkkkkkkkkkkk',
    '............',
  ]),
  /** Time-warp and offline hours. */
  clock: sprite([
    '...kkkkkk...',
    '..kttttttk..',
    '.ktwwwwwwtk.',
    'ktwwwkwwwwtk',
    'ktwwwkwwwwtk',
    'ktwwwkwwwwtk',
    'ktwwwkkkwwtk',
    'ktwwwwwwwwtk',
    'ktwwwwwwwwtk',
    '.ktwwwwwwtk.',
    '..kttttttk..',
    '...kkkkkk...',
  ]),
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

/** Settings, on the title screen's corner key. */
export const GEAR = sprite([
  '....kkk....',
  '.kk.kwk.kk.',
  '.kwkkekkek.',
  '..keeeeek..',
  'kkeekkkeekk',
  'kweek.keeEk',
  'kkeekkkeEkk',
  '..keeeeEk..',
  '.kekkEkkEk.',
  '.kk.kEk.kk.',
  '....kkk....',
])

/** Rename, after the shop's name on the receipt. */
export const PENCIL = sprite([
  '......kk.',
  '.....krrk',
  '....kyokk',
  '...kyok..',
  '..kyok...',
  '.kyok....',
  'ksok.....',
  'kks......',
  'kk.......',
])

/** Where the shop stands, before the location on the receipt. */
export const PIN = sprite([
  '.kkkkk.',
  'krrrrRk',
  'krwwrRk',
  'krwwrRk',
  'krrrRRk',
  '.kRRRk.',
  '..kRk..',
  '..kRk..',
  '...k...',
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


/** Colours of the hand-drawn hotbar icons; they carry their own palette, not PAL. */
const TAB_PAL: Palette = { a: 0x3d2520, b: 0x663322, c: 0x386132, d: 0x76462c, e: 0x458939, f: 0x51933c, g: 0xc23a38, h: 0xa26438, i: 0xdc493a, k: 0x79bf48, m: 0xcd8a4e, n: 0xee7360, o: 0x9ac970, p: 0xbfa58e, q: 0xedaf67, r: 0xb1df7e, s: 0xe9d6ba, t: 0xfdf5e4 }

/** Hotbar tab icons, about 24px across: drawn at scale 1.5 where the 12px ICONs were drawn at 3. */
export const TAB_ICON = {
  /** Shop: the street cart. */
  cart: tabSprite([
    '...aaaaaaaaaaaaaaaaaaaa...',
    '..aiiitttiinttiiitttiiia..',
    '..aiiitttiinttiiitttiiia..',
    '.aiiitttiiinttiiiitttiiia.',
    '.aiiitttiiisttsiiitttiiia.',
    'annnttttnnnttttnnnttttnnna',
    'agggssssgggssssgggssssggga',
    'aggaassagggassagggassaagga',
    '.aahaaa.aaa.aa.aaa.aaahaa.',
    '..ada................aha..',
    '..aha................ama..',
    '..ama................ama..',
    '..ama................ama..',
    '..ama................ama..',
    '.ddhddddddddddddddddddhdd.',
    '.dqqqqqqqqqqmmmmmmmmmmmmd.',
    '.dddddddddddddddddddddddd.',
    '..ahhhhhhhhhhhhhhhhhhhha..',
    '..amdmmmhmhmmmmhmhmmmdma..',
    '..amhmmmhmhqqqmhmhmmmhma..',
    '..amhmmmhmhmmmmhmhmmmhma..',
    '..ammaaammhhhhhmmmaaamma..',
    '..amahddammmmmmmmahddama..',
    '..aaadpdaaaaaaaaaadpdaaa..',
    '....addda........addda....',
    '.....aaa..........aaa.....',
  ]),
  /** Staff: a chef hat. */
  chef: tabSprite([
    '...........aaaa...........',
    '.........ahttttsa.........',
    '........pttttttttb........',
    '....aaaatttttttttsdaaa....',
    '..aatttpttttttttttptttda..',
    '.atttttsttttttttttsttttsa.',
    '.atttttttttttttttttttttsa.',
    'atttttttttttttttttttttttsa',
    'atttttttsttttttttsttttttsa',
    'attttttttpttttttsstttttssa',
    'asttptttspsttttspstttptssa',
    'assttpsssspsssspsssspssssa',
    '.assssppppsppppsppppssssa.',
    '..assspsstttssssssspsssa..',
    '...aaasstttttttttsssaaa...',
    '.....asttttttttttsssa.....',
    '.....asttttttttttsssa.....',
    '.....asttssssssstsssa.....',
    '.....appptttttttppppa.....',
    '.....asttttttttttsssa.....',
    '.....astttaaaaaassssa.....',
    '.....asaaaapppppaaasa.....',
    '......aaappppppppaaa......',
    '.........aaaaaaaa.........',
  ]),
  /** Decor: a potted plant. */
  decor: tabSprite([
    '........................',
    '...........cc...........',
    '....c.....ckfc.....c....',
    '...cec....crfc....cec...',
    '....cec...ckfc...cec....',
    '....cekc.ckkffc.ckec....',
    '....ceekcckkffcckeec....',
    '....cferkckkffckkefc....',
    '....cfeeckkkfffceefc....',
    '....cffeckkkfffceffc....',
    '..c.cffeckkrfffceffc.c..',
    '.cecccffckrkfffcffcccec.',
    '..ceecffcrkkfffcffceec..',
    '...cfecffckkffcffcefc...',
    '...cffcffckkffcffcffc...',
    '....cffcfckkffcfcffc....',
    '.....cffcfckfcfcffc.....',
    '.....aaaaaaaaaaaaaa.....',
    '.....anqnnnnniiiiga.....',
    '.....aiiiiiiiigggga.....',
    '.....aaaaaaaaaaaaaa.....',
    '......aniiiiiiigga......',
    '......aniiiiiiigga......',
    '.......aniiiiigga.......',
    '.......aniiiiigga.......',
    '........aaaaaaaa........',
  ]),
  /** Farm: a sprout in a soil mound. */
  farm: tabSprite([
    '.................ccccc..',
    '...............dcrrrkc..',
    '...............orkkkkc..',
    '...ccccc......okkfkkc...',
    '..crrrrrcc...okkfkkkc...',
    '..ckrkkkrr...kkekkkfc...',
    '...ckkkffkkd.kfkkkfc....',
    '....ckkkkfkd.effffc.....',
    '....cfkkkkfccfcccc......',
    '.....ccffffkee..........',
    '.......cccekkc..........',
    '...........ek...........',
    '...........ek...........',
    '...........ek...........',
    '...........ek...........',
    '.........aaekaa.........',
    '......aaahdekddaaa......',
    '.....ammhhddddddhda.....',
    '....amhhhddhhbdmhdda....',
    '..aahhhhhhmhhhhhhdddaa..',
    '.ahhdhhddhhhhhdddhdddda.',
    'adhhhhhhhhhhhhhdhdhdddda',
    'dddddddhhhhhdddddddddddd',
    '..dddddddddddddddddddd..',
  ]),
  /** Pantry: a woven crate of greens and a chilli. */
  crate: tabSprite([
    '..........cc..............',
    '.........cffc.........ckc.',
    '.........cfffcc......ckcc.',
    '...ccc.ccffkfffc...cckc...',
    '..ckkkckcfffekfc..cekec...',
    '..ckkkkkkcffkffc.biicffc..',
    '...ckrkkkcckkfffbimiggcc..',
    '..ckkkrokkkckfkfbiqiiggb..',
    '..ckkkkrkrkcfkffbmiiiggb..',
    '.aacckrrrrkcfkfbiqiiggbda.',
    'aqqbbkkkrrkcfkbimiiggabmma',
    'amhqqbbkkrrkbbiiiigaammdha',
    'amhmmqqbdkrbiiiggaammhhdha',
    'amhmmmmqqbbdgggaammhhhhdha',
    'amhddmmmmqqqbbbmmhhhhbbdha',
    'amhqqddmmmmhqqmdhhhbbmmdha',
    'amhmmqqddmmhmdhdhbbmmhhdha',
    'amhmmmmqqddhmdhdbmmhhhhdha',
    'amhddmmmmqqhmdhdmhhhhbbdha',
    'amhqqddmmmmhmdhdhhhbbhhdha',
    'amhmmqqddmmhmdhdhbbhhdhdha',
    '.aammmmqqddhmdhdbhhhhhhaa.',
    '...aammmmqqhmdhbhdhhhaa...',
    '.....aammmmhmdhdhhhaa.....',
    '.......aammhhdhdhaa.......',
    '.........aahmdhaa.........',
    '...........aaaa...........',
  ]),
}

function tabSprite(rows: readonly string[]): Sprite {
  return { ...sprite(rows), pal: TAB_PAL }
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
