# What is left

Updated 2026-12-27. Delete this file when everything here is done or dropped.
Tick a box when it is finished. What you do not comment on is approved; it can always be changed later. ❓ marks a decision that is yours.

## At a glance

| | Part | State |
|---|---|---|
| 1 | Try it at the table | Next: copy to the table PC |
| 2 | Bastions | First bastion stands, in two versions. Next: adding a room safely |
| 3 | City gates and military art | Done |
| 4 | 0.8.0 Environments | The rules and the art are done. Furniture wear, layout rules and the mixed town are open |
| 5 | Castle | The sample rooms passed. Built for real when the campaign needs one |
| 6 | Small art | Four pieces |

**Your maps:** `dungeons/` holds `dalamere-temple`, `stranded-observatory` and `zandria-harbour`, one `.bwb` each, and the two adventures. `shadow-temple-r1` stays too: the tests compare against it.

---

## 1. Try it at the table
- [x] Codex audited the code on 2026-12-27; all twelve findings are repaired, each reproduced bug with a test.
- [ ] Copy the new `dist/bwb-runtime.html` and the three maps to the table PC, and play a little of each.
- [ ] Speed there: water, lava and cauldrons now move on every map. Only tried on this computer (61 frames per second).
- [ ] Zandria: more Astral Sea places, when the campaign needs them.

---

## 2. Bastions

A home base the characters own, which gains rooms as they level (2024 *Dungeon Master's Guide*). The rules below are from memory; check them against your book.

### Decided
- **A map that grows as rooms are added.** You run the turns, orders and gold.
- **First bastion: the Compound of Interest**, owned by the Frozen Assets. It stands in snow. You drew it in [Czepeku Architect](https://architect.czepeku.com/).
- **An agent adds each room to the map.** A new room must not disturb the rooms, notes and saves that are already there.

### Steps
- [x] A finished map opens for a change and closes into one file again, and only when it is tested (`map.mjs`).
- [ ] **Adding a room:** proof that all other rooms, notes and saves stay as they were.
- [ ] A short guide for agents: how to add a room to an existing map.
- [x] The Compound of Interest as our own map, after your picture: `prototypes/compound-of-interest.bwb`. The other version is Neon's.
- [x] **Test for Neon:** the same bastion from the campaign file alone, `dungeons/compound-of-interest.bwb`. All rooms are there and every check passes.
- [ ] Every special room in the three sizes.
- [ ] Then the first real change: one room added between two sessions.

### What the rules ask for
- Basic rooms: bedroom, dining room, parlour, courtyard, kitchen, storage.
- Three sizes: 4, 16 or 36 squares.
- Special rooms arrive at four levels. The library has furniture for all of them, except glass walls for the greenhouse.

| Level | Special rooms |
|---|---|
| 5 | arcane study, armoury, barrack, garden, library, sanctuary, smithy, storehouse, workshop |
| 9 | gaming hall, greenhouse, laboratory, sacristy, scriptorium, stable, teleportation circle, theatre, training area, trophy room |
| 13 | archive, meditation chamber, menagerie, observatory, pub, reliquary |
| 17 | demiplane, guildhall, sanctum, war room |

---

## 3. City gates and military art

- [x] City gate with gatehouse, working and ruined (samples in `prototypes/`)
- [x] City wall with a walk, and stairs up to it
- [x] Gate door, guard booth, toll table with its scales, arrow slit, hoarding, murder hole, signal beacon, alarm bell, spear rack, arrow barrel, banner pole
- [x] Catapult, trebuchet, ballista on wheels, ram, siege tower
- [x] Foot locker, kit shelf, archery butt, sparring ring
- [x] Shield wall, war table with pieces, campaign desk
- [x] Field watchtower, field kitchen, hospital cot
- [x] Palisade, its gate, ditch with stakes, breach in a wall

---

## 4. 0.8.0 Environments
- [x] The rules: a map, building or room says who built it, where and in what circumstances
- [x] The art for peoples and lands: 21 packs, 801 pieces in the library
- [ ] Furniture makes and wear: poor, common, wealthy, royal; mended, broken, looted
- [ ] Layout rules: wealth, ruin and occupation change the plan, not just the props
- [ ] One mixed town: several peoples, one land, buildings that differ for a reason
- [ ] Version set to 0.8.0, when you say so

---

## 5. Castle
- [x] Sample rooms: gaol, throne hall, great hall and kitchens, barracks, stable, royal chambers, chapel with crypt, corner tower
- [ ] Gatehouse and ward (after the city gates)
- [ ] The castle itself, joined by one adventure, when the campaign needs it

---

## 6. Small art, not made yet
- [ ] Narrow drow window
- [ ] Sea cave, shingle beach
- [ ] House fronts in poor, common and rich make
- [ ] Hole in a roof

---

## Done
- **Renamed** to Beholden World Builder, files and repository included.
- **One file per map:** the `.bwb` holds the map and everything it was made from.
- **Test maps cleared out:** 32 of them. You said they passed. Their art and tools stay in the skill.
- **Maps no agent can get wrong:** the checks stop a map for blocked doors, floating or overlapping pieces, crooked streets, lamps nobody can put out, and rooms nobody looked at. Neon built two maps you accepted.
- **Tools that draw for the agent:** streets with houses and bridges, and round towers from a short plan.
- **Hidden rooms leave no trace,** in stone and in timber walls.
- **Snow weather** redrawn; water, lava and brews move.

**For new art:** one pack, one agent, one file in `library/assets/`; the shared lists are touched last and by one agent at a time. Samples are made outside `dungeons/` and shown to you before a real map uses them.
