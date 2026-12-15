import walkUrl from '../assets/street/soi-walk.png'
import nearUrl from '../assets/street/soi-near.png'
import curbUrl from '../assets/street/soi-curb.png'
import roadUrl from '../assets/street/soi-road.png'
import laneUrl from '../assets/street/soi-lane.png'
import manholeUrl from '../assets/street/soi-manhole.png'
import tnWalkUrl from '../assets/street/talad-nat-walk.png'
import tnNearUrl from '../assets/street/talad-nat-near.png'
import tnCurbUrl from '../assets/street/talad-nat-curb.png'
import tnRoadUrl from '../assets/street/talad-nat-road.png'
import tnLaneUrl from '../assets/street/talad-nat-lane.png'

import tuekThaewWalkUrl from '../assets/street/tuek-thaew-walk.png'
import tuekThaewNearUrl from '../assets/street/tuek-thaew-near.png'
import tuekThaewCurbUrl from '../assets/street/tuek-thaew-curb.png'
import tuekThaewRoadUrl from '../assets/street/tuek-thaew-road.png'
import tuekThaewLaneUrl from '../assets/street/tuek-thaew-lane.png'
import yaowaratWalkUrl from '../assets/street/yaowarat-walk.png'
import yaowaratNearUrl from '../assets/street/yaowarat-near.png'
import yaowaratCurbUrl from '../assets/street/yaowarat-curb.png'
import yaowaratRoadUrl from '../assets/street/yaowarat-road.png'
import yaowaratLaneUrl from '../assets/street/yaowarat-lane.png'
import hangWalkUrl from '../assets/street/hang-walk.png'
import hangNearUrl from '../assets/street/hang-near.png'
import hangCurbUrl from '../assets/street/hang-curb.png'
import hangRoadUrl from '../assets/street/hang-road.png'
import hangLaneUrl from '../assets/street/hang-lane.png'
/** A street tile made by tools/importStreetArt.ts: its URL and size in art pixels. */
export interface StreetTile {
  url: string
  w: number
  h: number
}

/** One location's tiles: far sidewalk, curb, road, a lane strip and the near sidewalk. */
export interface StreetSet {
  walk: StreetTile
  near: StreetTile
  curb: StreetTile
  road: StreetTile
  lane: StreetTile
  manhole?: StreetTile
}

/** Home alley street tiles; sizes as the importer printed them. */
export const SOI_STREET = {
  walk: { url: walkUrl, w: 221, h: 109 },
  near: { url: nearUrl, w: 221, h: 20 },
  curb: { url: curbUrl, w: 220, h: 85 },
  road: { url: roadUrl, w: 218, h: 219 },
  lane: { url: laneUrl, w: 222, h: 6 },
  manhole: { url: manholeUrl, w: 44, h: 33 },
} as const satisfies StreetSet

/** Night market tiles: stalls, painted kerb, the lot and a parking-bay line. */
export const TALAD_NAT_STREET = {
  walk: { url: tnWalkUrl, w: 170, h: 109 },
  near: { url: tnNearUrl, w: 221, h: 13 },
  curb: { url: tnCurbUrl, w: 221, h: 85 },
  road: { url: tnRoadUrl, w: 218, h: 218 },
  lane: { url: tnLaneUrl, w: 222, h: 23 },
} as const satisfies StreetSet

/** Shophouse tiles: the row houses, a red-and-white kerb, the road and a dashed lane. */
export const TUEK_THAEW_STREET = {
  walk: { url: tuekThaewWalkUrl, w: 171, h: 109 },
  near: { url: tuekThaewNearUrl, w: 171, h: 20 },
  curb: { url: tuekThaewCurbUrl, w: 221, h: 85 },
  road: { url: tuekThaewRoadUrl, w: 218, h: 218 },
  lane: { url: tuekThaewLaneUrl, w: 222, h: 6 },
} as const satisfies StreetSet

/** Chinatown tiles: busy shophouses (gold shop, herbal shop, kitchen, fruit), a black-and-white kerb, the road and a dashed lane. */
export const YAOWARAT_STREET = {
  walk: { url: yaowaratWalkUrl, w: 218, h: 229 },
  near: { url: yaowaratNearUrl, w: 220, h: 5 },
  curb: { url: yaowaratCurbUrl, w: 220, h: 92 },
  road: { url: yaowaratRoadUrl, w: 219, h: 219 },
  lane: { url: yaowaratLaneUrl, w: 223, h: 4 },
} as const satisfies StreetSet

/** Mall tiles: glass shopfronts under the clerestory, the baseboard, the floor and a tile border. */
export const HANG_STREET = {
  walk: { url: hangWalkUrl, w: 171, h: 109 },
  near: { url: hangNearUrl, w: 219, h: 20 },
  curb: { url: hangCurbUrl, w: 220, h: 92 },
  road: { url: hangRoadUrl, w: 219, h: 218 },
  lane: { url: hangLaneUrl, w: 222, h: 29 },
} as const satisfies StreetSet
