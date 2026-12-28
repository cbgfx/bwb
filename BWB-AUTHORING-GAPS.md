# BWB Authoring Gap Analysis: Reaching Claude's Quality Bar

**Purpose:** Diagnose why, given the exact same prompt for the Dalamere Occupation arc, Claude's maps (`occupation-camp`, `occupation-road`, `occupation-gate`) looked genuinely hand-crafted and believable on the first pass while my initial passes looked sparse, flat, or artificial — and define the exact skill, reference, and tooling upgrades needed to close every gap permanently.

---

## 1. Executive Summary

The gap is **not** missing art assets or engine limitations. Both runs used the exact same BWB engine, library, and prompt. The gap comes down to four things:

1. **Terrain mass vs. thin outlines:** Claude built real geological/forest *masses* (e.g., an entire boulder-packed cliff headland with a carved hollow, and wall-to-wall forest scatter), whereas I drew thin `cliffLine` ribbons and hand-typed ~15–20 isolated trees on huge blank snowfields.
2. **Bespoke centerpiece craft vs. generic fallbacks:** When a prompt calls for a signature mechanic (Maccath's concealment spell), Claude wrote 20 lines of `logic.js` + two custom sprites (`veilRock`, `veilRim`) so the DM can toggle *"Show what outsiders see"* (seamless bare rock, zero black fog box) and see an animated runic dome from inside. I reached for a generic purple `aura` + rectangular black fog mask.
3. **Engine features left on the table:** Claude used native BWB features already in the codebase — `roofs` on floors (so buildings look roofed from outside and open when entered), `TOWN.ruins` + `ruinedHouse`, `L.m` height-channel lifting so snow settles in rock cracks instead of burying cliffs, `exits[].on` trigger zones, and progressive fog hiding the city behind a closed gate. I ignored or forgot to check for them.
4. **Honest visual self-critique during `look.mjs`:** I treated `Everything stands where it should` + `ALL PASS` as "good enough" and missed glaring visual flaws (a flour sack sitting on a pine tree, a wall torch on a red tablecloth, huge empty snowfields, a black square in the middle of an outdoor cliff).

---

## 2. Side-by-Side Gap Breakdown

### A. The Hidden Camp (`dalamere-camp` vs. `occupation-camp`)

| Dimension | My First / Second Pass | Claude's `occupation-camp` | Concrete Gap |
|---|---|---|---|
| **Cliff & Hollow Geography** | First pass: two thin `cliffLine` curves on flat open snow — camp was wide open to anyone on the trail. Second pass: thicker double `cliffLine` + 6 boulders, still mostly flat turf. | Filled the entire eastern two-thirds with `boulders()` (`cliffRock(L)`), boosted the material height channel (`L.m` red `+34`) so snow collects only in cracks, and carved a deep organic hollow (`HOLLOW`) with one narrow cleft from the west. | Need a documented pattern for **carved rock headlands** (`boulders()` + height lift + carved clearing) rather than thin `cliffLine` borders. |
| **Concealment Spell** | First pass: omitted completely. Second pass: generic purple `aura` + rectangular black fog box (`revealed: false`) sitting in the middle of an outdoor snowy map. | Custom `logic.js` (21 lines) with two sprites: `veilRock` (reuses `cliffRock(L)` so outsiders see **seamless bare cliff rock**, never a black fog square) and `veilRim` (glowing circular runic dome + animated shimmer bands in `atmosphere()`). DM gets *Drop/Raise the veil* and *Show what outsiders see*. | **Never use a black fog rectangle to hide an outdoor illusion.** Use a custom `drawOverhead` illusion sprite painted by the same terrain function + a DM view toggle. |
| **Camp Storytelling** | Tents, fire, bedrolls, crates, sled. | Added log benches framing the fire, mismatched tent styles (`patched` + `undyed`), `wornTable`, `campRack` (weapons/shields), scattered stumps/dead trees on the western approach. | Use natural seating (`log` benches around fires) and varied prop styles so camps feel lived-in, not placed from a catalog. |

### B. The Wooded Road (`dalamere-road` vs. `occupation-road`)

| Dimension | My First Pass | Claude's `occupation-road` | Concrete Gap |
|---|---|---|---|
| **Prompt Fidelity** | Invented an Ironhowl scout camp, campfire, banner, abandoned sled, crates, and flour sack on a map where the prompt asked for a wooded road. | Zero camp. Pure dense winter forest road with subtle storytelling (stumps, fallen log, branch, way cairn, cliff ledge, boulder). | **Do not invent camps or clutter that contradict the reference/prompt.** Read the reference image (`snowy.jpg`) before designing. |
| **Forest Density** | ~17 hand-placed pines leaving massive empty white snowfields ("a few trees, with a stone on top of it"). | 60+ varied-radius pines + 11 dead trees packed edge-to-edge across the whole canvas, leaving only the winding road and narrow clearings open. | Hand-typing 15 tree coordinates always looks sparse. Use **procedural/looped forest scatter in floor art** (or dense clustered placement) that checks distance from road polylines and fills right to the map edges. |
| **Prop Placement Hygiene** | Flour sack literally placed on top of a pine tree (`abandoned-sack` at `605, 715` on `pine-sw3` at `620, 760`). | Zero prop-on-tree overlaps. | `check-layout.mjs` did not catch a non-vegetation prop inside a tree's canopy radius. Needs an automated check. |
| **Snow Shader Road Visibility** | Second pass used grey `ROAD_TONE = [[86, 82, 78], ...]`, which had `c.r - c.g < 0.03`, causing `engine/light.js`'s `snowOn()` shader to bury the road completely under white snow. | Used default warm `TONE.earth` on `dirtRoads`, so `c.r - c.g > 0.09` triggered `trod = 1.0` and kept the road clearly readable under Snow weather. | Document the `snowOn()` `trod` rule (`c.r - c.g`) in `places.md` and warn in `check-layout.mjs` if a `dirtPath`/`dirtRoads` uses a cold/grey `tone` on a Snow floor. |

### C. The City Gate (`dalamere-gate` vs. `occupation-gate`)

| Dimension | My Draft | Claude's `occupation-gate` | Concrete Gap |
|---|---|---|---|
| **Closed Exterior / Roof** | Gatehouse rooms were uncovered on the ground floor; players immediately saw inside the passage, and the city side was revealed from the start. | Used `roofs` on the floor so the gatehouse shows a **pitched slate roof** from outside (`01-start.png`) that lifts cleanly when entered (`open.png`). Everything east of the wall (`passage`, `northTower`, `southTower`, `square`) starts hidden in fog. | Always use floor `roofs` for enterable exterior buildings and keep interiors + the far side of a closed city gate hidden in fog until breached/opened. |
| **Occupation & Siege Narrative** | Two symmetric barricades + two banners + one tent inside. | Staggered 3-deep `spikedBarricade` kill-zone funneling the approach, Ironhowl siege camp (red + canvas tents, campfire, woodpile, weapon rack, crates), **battering ram & wrecked siege cart**, scorch marks in the snow, flanking `fieldBallista`s on the walls. | Tell the story of the **recent siege and active occupation** with layered defensive geometry, asymmetric camps, and siege remnants — not symmetric pairs of props. |
| **Town Beyond the Gate** | Two blank `hippedRoof` rectangles on empty snow. | Used `street()` + `streetHouses()` with `TOWN.ruins = 0.4` and `RUINS_ART = ['ruinedHouse']`, placing an intact pitched-roof house directly beside a burned-out timber ruin shell. | Use `TOWN.ruins` and `ruinedHouse` whenever an occupied/damaged town is requested. |

### D. The City (`dalamere-town` first attempt)

| Dimension | My Rejected Attempt | What Was Required | Concrete Gap |
|---|---|---|---|
| **Scale & Density** | 3 single-room boxes + 1 ruin + 5 roofs on a 2880×1920 empty snowfield ("a CITY turned into 3 rooms"). | A dense walled coastal town (`city.jpg`) with winding streets, tight `keep` rectangles so `streetHouses` packs 15–25+ intact buildings, multi-room inn (`Dalamere Inn.jpg`), gallows plaza (`plza.jpg`), empty docks, and eastern bridge. | **Never build a "town" by hand-placing 3 boxes.** Always use `street()` + `streetHouses()` with tight `keep` boxes, verify `streetHouses` actually placed a dense town block, and size the floor to the place (never force a city into a small default grid). |
| **Interior Prop Hygiene** | Wall torch burning directly on top of a red display table (`media_1798485222395_6bda5ed5.jpg`). | Zero flames overlapping flammable furniture. | Add an automated overlap check between `wallTorch` flame positions (20 units inward from mount) and furniture bounding boxes. |

---

## 3. BWB Engine & Library Features Underused

These already exist in BWB and should become standard practice:

1. **Height-channel lift for rocky cliffs in snow (`L.m`):**
   ```js
   const m = L.m;
   m.save();
   m.globalCompositeOperation = 'lighter';
   m.fillStyle = 'rgb(34,0,0)';
   m.fillRect(0, 0, FW, FH);
   m.restore();
   ```
   Raises cliff rock height so the Snow shader settles in crevices without washing out the stone silhouette.
2. **Floor `roofs`:** Native removable roof overlays over enterable buildings so outdoor approaches look grounded and atmospheric until the party enters.
3. **`TOWN.ruins` + `RUINS_ART = ['ruinedHouse']`:** Built into `streetHouses()` for mixing intact Human buildings with burned/collapsed structures automatically.
4. **Custom illusion / centerpiece sprites (`drawOverhead` + `atmosphere`):** For spells like *Private Sanctum* / *Hallucinatory Terrain* / *Leomund's Tiny Hut*, paint an overhead sprite using the *same* terrain function (`cliffRock`) so the illusion blends 100% seamlessly, paired with a glowing rim sprite and DM perspective toggle.
5. **Procedural wilderness scatter in `ground.js` / `walls.js`:** Instead of hand-typing 15 tree entries in `room.json`, scatter 50–80 varied-size trees/rocks/stumps procedurally using a deterministic seeded loop that tests distance from road polylines and clearings. Keep only interactive/flammable foreground trees or key props in `room.json` `objects` (or generate dense `objects` cleanly with guaranteed road clearance).
6. **Exit trigger zones (`exits[].on`):** Include `"on": [x, y, w, h]` on every exit so runtime transitions and visual exit cues align cleanly with road/bridge/door widths.
7. **Flexible canvas dimensions:** Choose floor `[w, h]` (any positive multiples of 60) to match the subject and reference aspect ratio (e.g., portrait `1320×1800` for a vertical forest pass, wide `2280×1560` for a coastal cliff camp, large tiled `4200×2880` for a walled city) rather than defaulting to `1920×1080`.

---

## 4. Root Causes (Behavioral & Process)

1. **Treating green tests as visual approval.** `check-layout.mjs` only catches geometric collisions, not emptiness, dullness, or bad composition. Passing `check-layout` and `test.mjs` created false confidence to ship sparse maps.
2. **Skipping deep reference-image study before writing files.** On `dalamere-road`, I didn't open `snowy.jpg` until the user called me out. On `dalamere-camp`, I looked at `camp.jpg` but translated its massive rocky amphitheater into two skinny lines.
3. **Over-relying on pure JSON when a 20-line script is called for.** `SKILL.md` says *"Data before code"*, which I over-applied to mean *"avoid `logic.js` and bespoke sprites even for the map's centerpiece spell."* `SKILL.md` actually says: *"Paint something new only when the library lacks it, and for the centrepiece."*
4. **Rushing multi-map arcs in parallel instead of nailing one map to 10/10 first.** Trying to draft 5 maps at once diluted attention on composition, density, and visual inspection.
5. **Rubber-stamping `look.mjs --seen`.** Writing quick descriptions of `look-*.png` without genuinely asking *"Would this pass for a commissioned map on a TV?"* (`references/visual-quality.md`).

---

## 5. Concrete Implementation Plan (To Apply Later)

When we implement these improvements into `bwb/.agents/skills/beholden-world-builder/`, apply them in four focused edits:

### 1. `SKILL.md` (Workflow & Craft Rules)
- **Step 1 (Interpret & Reference Audit):** Before writing any map file, inspect every user-provided reference image and explicitly note: aspect ratio/grid size, terrain massing (rock/forest/water ratios), focal point, and what must *not* be added (e.g., no invented camps).
- **Step 2 (Compose):** Explicitly state that floor `size` should match the scene's natural aspect ratio (portrait for vertical roads/passes, wide for coastal/siege approaches, large tiled for towns/cities).
- **Step 4 (Build):** Clarify *"Data before code"* does **not** forbid bespoke centerpiece sprites (`drawOverhead` + `atmosphere`) for signature magic/illusions or procedural scatter loops for dense forests/boulder fields.
- **Step 8 (Look):** Require opening `01-start.png` (full daylight overview) **in addition to** every `look-*.png` close-up sheet before running `look.mjs --seen`. Close-ups alone hide macro emptiness and blocky outdoor fog.

### 2. `references/places.md` (New Recipes)
Add concise, high-signal recipes under existing sections:
- **Wilderness & Forests:** Never hand-place 15 isolated trees on blank snow/grass. Fill edge-to-edge (50–80+ varied trees, dead trees, stumps, logs, scree) via seeded scatter avoiding road corridors. Never place non-vegetation props inside tree canopies. On Snow floors, keep `dirtRoads` on warm `TONE.earth` (`c.r - c.g > 0.09`) so the snow shader renders them as trodden roads.
- **Cliffs & Hidden Camps:** For a camp carved into cliffs, fill the headland mass with `boulders()` + `L.m` height boost (`rgb(34,0,0)` lighter) instead of thin `cliffLine` strokes. For magical concealment outdoors, paint a `drawOverhead` illusion sprite using the same terrain function + a DM *"Show what outsiders see"* toggle — never a black fog rectangle in open wilderness.
- **City Gates & Occupied Towns:** Roof enterable exterior buildings with floor `roofs`, fog interiors and the far side of closed gates until opened, use `TOWN.ruins` + `RUINS_ART = ['ruinedHouse']` for damaged/occupied quarters, and tell siege/occupation stories with staggered kill-zone barricades, asymmetric camps, and siege wreckage.

### 3. `references/visual-quality.md` (Hard Fail Gates)
Add a **"Stop & Fix Before `--seen`"** section at the top:
- [ ] Opened `01-start.png` (full map) — no large dead/empty snow or grass voids.
- [ ] No non-vegetation prop (crate, sack, lantern, table, torch) overlapping a tree canopy or flame overlapping furniture.
- [ ] No hard black rectangular fog mask sitting in the middle of an open outdoor map.
- [ ] Closed exterior buildings have roofs; hidden interiors/city sides stay concealed until entered.
- [ ] Road/path is clearly legible under the map's starting weather (especially Snow).
- [ ] If a reference image was given, silhouette, proportions, and density match it honestly.

### 4. `scripts/check-layout.mjs` (Automated Guardrails)
Add 4 lightweight static checks so these mistakes are caught in 1 second:
1. **Prop-on-tree overlap:** Flag any non-vegetation object/placement whose footprint intersects a `tree` or `deadTree` canopy radius (`r * 0.85`).
2. **Flame-on-furniture overlap:** Flag any `wallTorch` flame point (20 units inward from mount along `rot`) or `brazier`/`campfirePit` that intersects a table, bed, tent, crate, or cloth prop.
3. **Snow-buried road warning:** When `floor.sky.weather === 'snow'` and `dirtPath`/`dirtRoads` specifies a custom `tone` with `(r - g) < 10`, warn that the Snow shader will bury the road.
4. **Empty wilderness / sparse town warning:** On outdoor maps (`sky` present, no walls), warn if tree/rock coverage leaves >50% of off-road quadrants empty; on `streetHouses` maps, print the count of placed houses and warn if `< 6`.
