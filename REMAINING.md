# Remaining BWB work

## At the table

- [x] Open the DM screen as a browser tab instead of a window, reachable on Linux and macOS. Shift+D goes from the map to the DM screen and back; with two screens, drag the tab to your own.
- [x] DM tab confirmed working by the user.
- [x] Large tiled floors look a little soft at the table. The table shows about 25 squares across (perhaps 20 at the closest), which needs 1.3 to 1.6 pixels per unit; floors of more than 256 detail tiles, such as the city, are stored at 1. Store them at about 1.6 and weigh file size and loading.
- [x] Store every floor at the detail the table can show (1.5 pixels per unit). Over a third less graphics memory and about a quarter smaller files, with no visible difference.
- [x] Camp: the rock is cut off along a hard line where it meets the snow. Give it whole boulders and scree along that edge.
- [x] Wall of Fire ignites eligible flammable objects (and burns overlapping Webs) that its wall or ring crosses.

## Faster checks

- [x] Do not play a map again when nothing about it changed, for example after only signing off its pictures.
- [x] When part of a map changed, repeat the checks of its changed floors only. A change to the engine still repeats everything.
- [x] A test run that is cut off must not leave an opened map folder in `dungeons/`.
- [x] Build large floors faster. A full build of the city took 12 minutes: every tile worked out the whole town again.

## Authoring quality

- [x] Apply the implementation plan in [BWB Authoring Gaps](BWB-AUTHORING-GAPS.md).
  - [x] Update `SKILL.md` to require reviewing supplied references before building, choosing a canvas that fits the scene, and inspecting the full-map overview alongside every close-up before marking the map reviewed. Use bespoke art and logic for signature features and seeded scatter for dense terrain.
  - [x] Add recipes to `references/places.md` for dense forests and snow-readable roads, carved cliff masses and concealed camps, and roofed gatehouses and occupied towns.
  - [x] Add visual review gates to `references/visual-quality.md` for composition, reference fidelity, believable placement, outdoor concealment, roofs, and terrain readability in the starting weather.
  - [x] Extend `scripts/check-layout.mjs` with checks for props in tree canopies and flames intersecting furniture, plus warnings for snow-buried roads and sparse forests or towns.

## Terrain elevation

- [x] Support height changes within a map. Use [the hilltop inn in 6.jpg](compendium/6.jpg) as the reference. Give the inn a visibly higher shelf, with substantial cliff faces showing the drop to lower ground and a clear route up.
- [x] Test a hilltop inn map where the raised ground, cliff edges, and route between elevations read clearly at tabletop zoom.

## 0.8.5

### Upper floors

- [x] Composite floors by their actual solid surfaces. Upper-floor walls, floors, and roofs cover the lower level only where those surfaces exist. Open edges, balconies, galleries, and holes show the live floor below.
- [x] Keep exposed lower-floor objects interactable from above. An upper-floor surface should block clicks through it, and lower-floor objects hidden by fog should stay hidden and unavailable.
- [x] Preserve independent fog, lighting, and object states on each floor. Looking down should reflect the lower floor's current doors, fires, puddles, snow, and lighting wherever visible. A change in viewpoint alone should leave concealed rooms concealed.
- [x] Keep the camera aligned when moving up or down and fade between floors. Use depth cues to distinguish the lower floor while keeping its visible objects readable.
- [x] Check tabletop performance. Reuse the lower-floor view between changes, then refresh it when visible state changes. Done on the PC: nothing is repainted while nothing changes.
- [ ] Try a floor with a lower floor in view on the table machine itself.
- [x] Prove the behavior on the castle gatehouse wall walk overlooking the ward, then on the keep and a tavern with an upper balcony overlooking its main room.

### Sprawling cities

- [ ] Support true sprawling city scale on large tiled floors (e.g. 60×40+ squares) with dense winding street networks, perimeter walls/gates, plazas, waterfronts, and tight block-by-block building packing so districts read as a real city rather than isolated boxes.
- [ ] Mix intact civilian blocks with selectable ruined, burned, or occupied quarters (`streetHouses`, `TOWN.ruins`, barricades, garrison posts) while keeping streets navigable and preserving original architecture.
- [ ] Support many roofed enterable buildings (inns, shops, guardhouses, homes) woven into the city fabric whose roofs lift cleanly on entry, while staying within tile/sprite memory budgets and ≥40 fps on the table machine (Intel HD 530).
- [ ] Keep large cities easy to run at the table: fast overview/landmark navigation, clean per-building fog, and seamless `.bwa` links to multi-floor interiors or adjoining districts.
- [ ] Prove the capability on a full occupied walled city map (such as Dalamere) with dense neighborhoods, a central plaza, harbor/bridge approaches, and multiple enterable buildings.
