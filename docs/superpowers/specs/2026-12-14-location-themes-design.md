# Location themes: shop and surroundings per location

## Intent
All five locations shared one scene: the same push cart, sidewalk, grass strip, road and red banners. Only the
dishes on the counter changed. Moving location should look like a new place and a bigger shop.

## Decisions (user)
- Change both the shop itself and the scene around it, for every location.

## Looks
| Location | Shop | Around it | Night | Signature |
|---|---|---|---|---|
| ซอยหน้าบ้าน `soi` | Wooden push cart, striped awning (unchanged) | Sidewalk, grass, soi road (unchanged) | Lanterns | Where it starts |
| ตลาดนัด `talad-nat` | Blue/white canvas tent, folding table under a checked cloth, crates underneath, fluorescent tubes | Row of other stalls' tents, bulb string, parking lot with bay lines | Tubes + bulb string | A sea of tents |
| ตึกแถว `tuek-thaew` | Shophouse unit: concrete pillars, folded steel gates, vent-block lintel, wooden sign, stainless counter, green tiled step | Shophouse row with grilles, AC units, half-drawn shutters, tangled wires, gutter, patched road | Bare bulbs + lit windows upstairs | The wires |
| เยาวราช `yaowarat` | Red-lacquer front, tiled eaves curling up, black/gold sign, red lanterns, steamer baskets, roast ducks | Old buildings with vertical neon signs (made-up blocky glyphs, no real names) | Neon stays full-bright | Neon at night |
| ห้าง `hang` | Food court kiosk: brand fascia, LED strip, light-box menus, quartz counter | Clerestory window to the sky, glass shopfronts, ficus planters, polished tile floor | Indoors: night is 35% as dark; the window still goes fully dark | The mall stays lit |

## Approach
- `src/render/themes/`: one file per location plus `index.ts` (`themeFor`, `stageOf`, `THEMES`).
  Themes draw through `Paint` (a filled-rect callback), so the same art runs in Pixi, the Canvas 2D preview and tests.
- Every shop keeps the 112×102 footprint and its anchors: roof sign y0–11 (shop name drawn over it), awning band
  y11–25, interior y20–51, counter y49–77, the `SLOT` trays, and the decor's `ON_CART` spots. The price under each
  tray needs a mid-dark panel (tested).
- `LocationTheme`: `drawShop`, `drawBackdrop`, `lights`, optional `drawNight` (shown over the night tint as it
  darkens), `glowSpots` + colors (flickering bulbs), `signInk`, `indoor`, `sky` (window patches).
- Scene: redraws shop, backdrop and lightmap when the location changes. Darkness × (1 − indoor) drives the tint and
  customer lighting; `sky` patches get an extra overlay so they reach full night.
- Decor keeps its sprites and spots in every location (parasols in the mall included).
- Dev panel: location picker. `sprites.html`: every location, day and night, decor at tier 3.

## Non-goals
Shop size, slot/queue layout and balance unchanged; no per-location decor sprites; no move animation.

## Left open
- Home alley could get a house fence/gate behind the cart; most of that strip sits under the HUD.
