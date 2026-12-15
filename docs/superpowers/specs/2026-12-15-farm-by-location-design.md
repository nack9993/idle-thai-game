# Farm by location — design

**Why:** every location used the same 9 broad ingredient groups and the same three pens, so moving location barely changed the farm. The farm should change with the location: ingredients that match each menu, and pens that change per location. The farm scene's look (ground, trees, fences) stays the same.

**Goals:** real ingredients per dish (chili, lime, basil, coconut…); pens per location; pantry and seed bar show only what this location uses. **Non-goals:** per-location farm backgrounds; processed goods (fish sauce, oil, salt, paste). **Anti-goal:** an old save losing its farm progress beyond the dropped `fruit`.

## Approaches
1. **Chosen: one pool of ~22 specific ingredient ids.** Plants follow the open menu through the existing `canGrow`; pens are the animals the location's recipes use.
2. Keep the 9 groups and change only the pictures per location. Rejected: a dish can't use two vegetables, and the pantry gets confusing after a move.
3. A separate ingredient set per location. Rejected: shared items (pork, rice) would be duplicated as different ingredients in each location.

## Decisions
- Animals: `pork`, `poultry` (ไก่/ไข่), `shrimp`, `oyster`, `duck`, `crab`. Plants: `rice`, `flour`, `basil`, `chili`, `garlic`, `shallot`, `lime`, `lemongrass`, `cucumber`, `papaya`, `watermelon`, `banana`, `mango`, `coconut`, `tea`, `coffee`.
- `herb`→`basil`, `seafood`→`shrimp`; `fruit` is dropped (stock lost, plots cleared).
- Recipes and pens:

| Location | Pens | Recipes |
|---|---|---|
| soi | pork, shrimp, poultry | moo-ping pork1 · som-tam papaya1 chili1 · pad-thai flour1 shrimp1 poultry1 · kuay-tiew flour1 pork1 garlic1 · cha-thai tea2 |
| talad-nat | pork, oyster, poultry | luk-chin-ping pork1 · kai-tod poultry1 flour1 · hoi-tod oyster1 flour1 poultry1 · roti flour1 poultry1 banana1 · taengmo-pun watermelon2 |
| tuek-thaew | pork, shrimp, poultry | khao-man-kai rice1 poultry1 cucumber1 · khao-kha-moo rice1 pork1 · kaprao rice1 pork1 basil1 · tom-yum-kung shrimp1 lemongrass1 lime1 · oliang coffee2 |
| yaowarat | pork, duck, poultry | khanom-jeeb pork1 flour1 · ped-yang duck1 rice1 · kuay-jap flour1 pork1 · khao-moo-daeng rice1 pork1 cucumber1 · bua-loy flour1 coconut1 poultry1 |
| hang | crab, poultry | khao-soi flour1 poultry1 shallot1 · massaman poultry1 coconut1 · poo-pad-pong-karee crab1 poultry1 shallot1 · khao-niao-mamuang rice1 mango1 coconut1 · cha-thai-pun tea2 |

- Pens of a location = the animals its recipes use, in `PEN_ORDER` (pork, shrimp, oyster, crab, duck, poultry). Every pen stays in the save; pens of other locations keep running and the farmhand still collects them, but they are not drawn.
- Icons come from the user's 4×7 sheet. Art that doesn't exist yet uses placeholders until the user supplies it (crop strips borrow an existing crop's art; duck/crab/oyster borrow chicken/shrimp).

**Left to the builder:** exact crop timings (start from the plan's table, tune until the balance tests pass), pen colours, and icon scale.
