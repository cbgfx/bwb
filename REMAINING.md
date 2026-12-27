# What is left

Temporary list, started 2026-12-25. Delete it when everything here is done or dropped.
Tick a box when it is finished **and** you have approved it. ❓ marks a decision that is yours.

## At a glance

| | Part | State |
|---|---|---|
| 1 | 0.8.0 Environments | Phases A and B built. The art for C is made; its use waits for your verdict. D and E open |
| 2 | Rename to Beholden World Builder | Done |
| 3 | Castle and city gates | Prison, throne hall and royal chambers approved. Great hall and barracks repaired, waiting for a second look |
| 4 | Bastions | Later, after the art |
| 5 | Loose ends | Small |
| 6 | **Art** | 19 of 20 packs made: 9 approved on 2026-12-27, 8 repaired and waiting for a second look, 2 not judged yet. Military and gates is open (Gemini has the gates) |

**Order:** rename, then the art, then castle and Bastions.

**Waiting for you** (you look at these later):
- [ ] A second look at what you sent back on 2026-12-27:
  - `ash-pass`: the lava flows, new shore, cliffs and road
  - `bastion-rooms`: the theatre
  - `castle-barracks`: privy and a plain wooden tub
  - `dawn-temple`: ladder, vestry, organ, idol, cellar and sewer
  - `desert-oasis`: sand drifts, and a pharaoh's tomb
  - `fishing-cove` and `merchant-ship`: lighthouse, wreck, boats, ship
  - `great-hall`: hidden panel, hearth, banners
  - `looted-house`: the red blankets are grey bedding now
  - `market-square`: soft road ends, no bright grass
  - `orc-hall`: everything but the wrestling ring
  - `planar-crossing`: a vault with one room for each plane
- [ ] The arctic and elven packs (`elven-house`); you have not judged these yet
- [ ] `throne-hall`, `winter-lodge`, `elven-hall`, both smithies and the city gates are no longer in `dungeons/`: ❓ was `throne-hall` meant to go?

**Can be made without your verdict:** chapel, towers and castle stable with the approved art, and the tool that adds a room to a finished map (part 4).

**Maps no agent can get wrong** (hold lifted 2026-12-26):
- [x] Exact angles; a misplaced angle stops the build
- [x] The layout check sees everything a script paints, and its findings fail the test
- [x] Streets that set their own houses
- [x] Every torch, brazier and lantern on its own switch, in every map except the city gates
- [x] A map passes only after every room has been looked at close up
- [x] The street look, with earth roads instead of cobbles
- [x] An upper floor always shows the floor below it
- [x] What Neon's first test map (Toller's Ford) got past the check: coals that kept glowing, brazier in the wall, blocked notice board, road through water, tiny houses
- [x] Stone and timber bridges approved
- [x] Neon builds a new test map the user accepts (Brindle Mill, then The Gilded Quill with the shortened guides)
- [x] Check: a wardrobe or shelf across a window, or a bed at an elven window, fails the map
- [x] Check: outdoor seats stand at a wall, path or table, never alone in the grass
- [x] Check: trees and bushes grow into no roof, wall or water
- [x] The map test fails when the .bwb is older than the map just tested
- [ ] The city gates: Gemini repairs what the check names

---

## 1. 0.8.0 Environments

### Done
- [x] **A. The rules.** A map, building or room says who built it, where and in what circumstances; briefs, checks, tests and guide.
- [x] **B. Two smithies.** Human in a meadow, dwarven on a mountain terrace.
- [ ] Your verdict on the new dwarven pieces: walls, stone door, forge, anvil, bench. (You said the floors look good.)

### C. Lands and building exteriors
- [ ] **The art:** made in 19 packs, see part 6. A few pieces are still missing there.
- [ ] One sample map per new look, shown to you before it is used anywhere.

### D. Circumstances and layout
- [ ] Furniture makes and wear: poor, common, wealthy, royal; mended, broken, looted.
- [ ] Layout rules: wealth, ruin and occupation change the plan, not just the props.
- [ ] **Working gate and ruined gate:** the same city gate twice, as proof.

### E. Proof
- [ ] One mixed town: several peoples, one land, buildings that differ for a reason.
- [ ] All existing maps still rebuild with the same contents. All suites pass.
- [ ] Tried on the table PC.
- [ ] Version set to 0.8.0, when you say so.

---

## 2. Beholden World Builder (BWB)

- [x] Name, skill folder, code, guides, runtime (`bwb-runtime.html`), maps (`.bwb`) and adventures (`.bwa`)
- [x] Clean cut: old `.bdb` and `.bda` files and old saves no longer open
- [x] All eleven maps rebuilt; every picture is the same as before
- [x] GitHub repository renamed to `cbgfx/bwb`; licence notice and this project point to it
- [x] **Project folder** is `dnd/bwb`; the three links to the skill and Claude's memory moved with it.

---

## 3. Castle and city gates

- [x] Old Gaol
- [x] Throne Hall (its map is no longer in `dungeons/`)
- [ ] **City gates**, working and ruined (0.8.0 phase D)
- [ ] Castle gatehouse and ward
- [ ] Great hall and kitchens: approved but for the hidden panel, hearth and banners; those are repaired (`dungeons/great-hall`)
- [ ] Barracks and armoury: approved but for the tub and privy; those are redrawn (`dungeons/castle-barracks`)
- [ ] Castle stable: can start, the farm pack is approved
- [x] Royal chambers (the benches face the right way now)
- [ ] Chapel and towers
- [ ] One adventure that joins all castle maps

---

## 4. Bastions

For later. A home base the characters own, which gains rooms as they level (2024 *Dungeon Master's Guide*). The rules below are from memory; check them against your book.

### Decided
- **A map that grows as rooms are added.** You run the turns, orders and gold.
- **First bastion: the Compound of Interest**, owned by the Frozen Assets. It stands in snow. You drew it in [Czepeku Architect](https://architect.czepeku.com/).
- **An agent adds each room to the map.** So changing a finished map must be quick and safe: a new room must not disturb the rooms, notes and saves that are already there.

### What the rules ask for
- Every bastion has basic rooms: bedroom, dining room, parlour, courtyard, kitchen, storage.
- Rooms come in three sizes: 4, 16 or 36 squares.
- Special rooms arrive at levels 5, 9, 13 and 17.

| Level | Special rooms | In the library |
|---|---|---|
| 5 | arcane study, armoury, barrack, garden, library, sanctuary, smithy, storehouse, workshop | mostly there |
| 9 | gaming hall, greenhouse, laboratory, sacristy, scriptorium, stable, teleportation circle, theatre, training area, trophy room | laboratory yes; stable, greenhouse, theatre and teleportation circle missing; others partly |
| 13 | archive, meditation chamber, menagerie, observatory, pub, reliquary | pub and observatory yes; menagerie missing; others partly |
| 17 | demiplane, guildhall, sanctum, war room | war room partly; others open |

### Steps
- [ ] **Editing a finished map:** add, move or change a room with the rest provably untouched, saves included.
- [ ] A short guide for agents: how to add a room to an existing map.
- [ ] The Compound of Interest, rebuilt as our own map from your picture.
- [ ] Every special room in the three sizes.
- [ ] Then the first real change: one room added between two sessions.

---

## 5. Loose ends

- [ ] **Commit.** Everything since "bda adventure files implemented" is uncommitted.
- [ ] **Copy to the table PC on Monday** and try the new maps there.
- [ ] Your verdict on the rebuilt Copper Kettle (`fighting-pit-tavern`), the inn with the fighting pit.
- [x] The test that now and then found a hearth in the wrong state: the test restarted Firefox with an empty profile. Your saves were never at risk. Fixed.
- [x] Every room of every older map has been looked at close up.
- [ ] Zandria: more Astral Sea places, when the campaign needs them.

---

## 6. Art to make

Everything the library still lacks, in 20 packs. It had 359 pieces when this list was made and has 761 now. No animals: those are minifigures. Often one line becomes one asset with several looks, not several assets.

### How two agents share this
- **One pack, one agent, one file:** each pack is its own module in `library/assets/`, so nobody edits the other's art.
- **Shared lists are touched last and by one agent at a time:** `manifest.json`, `search.json`, `asset-materials.json`, `identity.json`, the gallery. Say who holds them.
- Write your name in the table before you start. Nobody rebuilds another agent's maps.
- Read `references/growing-the-library.md`, `references/art-direction.md` and `references/identity.md` first. Bold ink outlines and flat colour, never soft painting. A new look on an old piece is an option, so existing maps keep their pictures.
- **Each pack ends with one scene you can judge.** Nothing is used in a map before you approve it.

| | Pack | Where it is used | Who |
|---|---|---|---|
| 1 | Arctic | Compound of Interest, winter towns | Claude |
| 2 | Elf | elven halls, Tolkien woodland | Claude |
| 3 | Royal | castle, throne room, palace | Claude |
| 4 | Military and gates | city gates, barracks, castle ward | ❓ |
| 5 | Drow and Underdark | drow city, deep places | Claude |
| 6 | Dwarf | dwarven halls beyond the smithy | Claude |
| 7 | Orc | orc hall and stronghold | Claude |
| 8 | Barbarian | clan camps and winter hall | Claude |
| 9 | Halfling | burrows and farms | Claude |
| 10 | Gnome and artificer | workshops, clockwork | Claude |
| 11 | Dragonborn | clan halls | Claude |
| 12 | Desert | desert towns | Claude |
| 13 | Tropical and swamp | jungle, bayou | Claude |
| 14 | Coast and harbour | ports, ships | Claude |
| 15 | Mountain and volcanic | high passes, fire lands | Claude |
| 16 | Farm, stable and road | villages, inns, castles, Bastions | Claude |
| 17 | Bastion rooms | the special rooms | Claude |
| 18 | Town | streets, squares, trades | Claude |
| 19 | Poor, broken and left behind | every people, every place | Claude |
| 20 | Temples and other planes | temples, dungeons, planes | Claude |

### 1. Arctic
Made, waiting for your verdict (its map `winter-lodge` is no longer in `dungeons/`). Lying snow on ground, trees, roofs and firewood is the DM's Snow weather, not artwork:
- [x] Snow weather redrawn, on every map
- [ ] Trodden snow path
- [ ] Snowdrift against a wall
- [ ] Ice sheet with cracks, frozen pond edge
- [ ] Icicles, ice block, ice pillar
- [ ] Porch and storm door
- [ ] Sled, skis and snowshoes
- [ ] Cairn that marks the way

### 2. Elf
Made, waiting for your verdict (its map `elven-hall` is no longer in `dungeons/`; `elven-house` is):
- [ ] Carved walls with round corners in honey wood and pale stone, leaf door
- [ ] Scrollwork floor over the drop, scroll railing
- [ ] Leaf-tiled way and round platform in green, blue, autumn
- [ ] Living roots, throne of living roots
- [ ] Archer and lady statues, edge planter, grown column, stem lamp
- [ ] Bench, table, chair, bed, harp, moon pool

Elves live in ordinary houses with an elven flair, never in trees (your word, 2026-12-25). Sample: `dungeons/elven-house`, waiting for your verdict.

Also made:
- [ ] Tall window, open arch
- [ ] Hanging vines
- [ ] Remove the tree platform from the library, if you agree

### 3. Royal
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/royal-chambers`

### 4. Military and gates
- [ ] City gate with gatehouse, working and ruined
- [ ] City wall with walk, stairs up to it, arrow slits, hoarding
- [ ] Guard booth, toll table, customs scales
- [ ] Catapult, trebuchet, ballista on wheels, ram, siege tower
- [ ] Barracks bed and foot locker, kit shelf
- [ ] Archery butt, sparring ring, pell
- [ ] Spear rack, shield wall, arrow barrel, cannon and shot if wanted
- [ ] War table with map and pieces, campaign desk
- [ ] Watchtower, signal beacon, alarm bell
- [ ] Command tent, field kitchen, field hospital cot
- [ ] Banner pole, standards
- [ ] Palisade, wooden gate, ditch with stakes

### 5. Drow and Underdark
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/drow-house`
- [ ] Not made yet: narrow drow window

### 6. Dwarf
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/dwarf-hall`

### 7. Orc
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/orc-hall`

### 8. Barbarian
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/clan-camp`

### 9. Halfling
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/halfling-burrow`

### 10. Gnome and artificer
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/gnome-workshop`

### 11. Dragonborn
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/dragonborn-court`

### 12. Desert
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/desert-oasis`

### 13. Tropical and swamp
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/stilt-village`

### 14. Coast and harbour
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/fishing-cove` and `dungeons/merchant-ship`
- [ ] Not made yet: sea cave, shingle beach

### 15. Mountain and volcanic
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/ash-pass`

### 16. Farm, stable and road
Approved 2026-12-27:
- [x] The pack, judged in `dungeons/hill-farm`

### 17. Bastion rooms
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/bastion-rooms`

### 18. Town
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/market-square`
- [ ] Not made yet: house fronts in poor, common and rich make

### 19. Poor, broken and left behind
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/looted-house`
- [ ] Not made yet: hole in a roof

### 20. Temples and other planes
Repaired after your first look, waiting for a second:
- [ ] The pack, judged in `dungeons/dawn-temple` and `dungeons/planar-crossing`

---

## When all of it is done
- [ ] Anything still worth knowing goes into the skill's guides.
- [ ] Delete this file.
