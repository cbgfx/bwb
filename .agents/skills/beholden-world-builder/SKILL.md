---
name: beholden-world-builder
description: Turns a plain-language description of a D&D room, puzzle, trap or encounter into a beautiful, playable battle map (a .bwb adventure for the offline BWB Runtime) with hand-painted art, dynamic lighting, working puzzle mechanics and a separate DM window. Use whenever the user asks to build, make or change an interactive dungeon, puzzle room, trap room, battle map, temple, crypt, lair, tavern or encounter map for their table or VTT, says "build this using Beholden World Builder", or describes a room and what should happen in it, even if they never mention HTML. Also use to edit an existing dungeon made this way, or to add art, effects or mechanisms to the library. Not for the separate Beholden app.
---

# Beholden World Builder

The user describes an encounter. You hand back one `.bwb` map that looks hand-painted, really works, and runs offline at their table in the BWB Runtime (`dist/bwb-runtime.html`). Look at `references/images/shadow-temple.png` and `references/images/tidewell-solved.png` first: they share an engine and nothing else. The Shadow Temple is the quality bar.

This page is all you need to begin. Read a reference only when its row fits the job:

| Job | Read |
|---|---|
| A house, inn, shop, town, wood, camp, prison, castle or harbour | `references/places.md` |
| Several floors, linked puzzles, a place that changes for good | `references/adventure-patterns.md` |
| Puzzles and traps | `references/mechanics.md` |
| Who built it, where, in what state | `references/identity.md` |
| New artwork, colours, the look | `references/art-direction.md`; to add it to the library, `references/growing-the-library.md` |
| A function, a `room.json` field, fog, sky, mechanisms, spells, destruction | that section of `references/engine-api.md` (search its headings; do not read it whole) |
| Writing `test.mjs` | `references/testing.md` |
| Building from a map image or a Beholden export | `references/import.md` |
| Joining maps (`.bwa`), the runtime, packages, saves | `references/runtime.md` |
| Changing the engine | `references/large-floors.md`, `references/resource-management.md`, and the second half of `references/testing.md` |

## Settled with the user
- **Style:** dark ink outlines and flat colour, painted stone and wood, warm light against saturated magic. Not photo-real, soft or pixel art.
- **The DM makes every click.** Players only look at the table screen. No option, label or note speaks of what players can click. Damage, DCs, solutions and secret names stay off that screen; numbers go to `dmLog()`.
- **No player-safe or DM map mode.** The DM always works directly on the main map. Never add a switch for it.
- **Few words.** Output costs the user money. No reports between steps, no plan or file repeated in the chat; change a file in place instead of writing it anew.
- **No rules tracking:** no combat, initiative, spell slots, rounds or tokens. No sound, servers or accounts.
- **The engine owns** the DM window, zoom, pan, grid, flame intensity, Day / Night, the four weathers, the colour filter, spells, undo and saves. Never rebuild, hide or repeat them. Lying snow is the Snow weather, never paint.
- **One place, one `.bwb`,** which names no other place. A `.bwa` joins maps and holds the story. Give every map `exits` where people come and go. Standalone HTML only when the user asks.
- **No flavour text** for doors, hearths and the like: the DM narrates. No ruined or broken buildings unless asked for.
- **The table machine is weak:** Firefox on Linux, i7-6700T, Intel HD 530. Never call it verified unless the test ran on it.

## One map, one file
A finished map is only `dungeons/<slug>.bwb`. It holds what the table plays and every file it was made from.
- **Change one:** `node <this skill>/scripts/map.mjs open dungeons/<slug>.bwb` lays the files out in `dungeons/<slug>/`. Edit `adventure.json`, `room.json` and the rest there as ordinary files. Never edit inside the `.bwb` or write your own zip.
- **Finish:** `node <this skill>/scripts/map.mjs close dungeons/<slug>` puts everything back into the one file and removes the folder. It refuses a map that is not built, tested and looked at. `--unfinished` is for work that has to wait; tell the user.
- A folder in `dungeons/` means somebody is working on that map. Never open or close it over them.
- After a change to the engine or library: `map.mjs update dungeons/<slug>.bwb`.

## Workflow
**1. Interpret.** List what can be operated, what each thing does, the hidden state, how it is won, every failure and its cost, and what the DM will want to override. Settle who built the place, the land and its circumstances; without a word from the user it is human. When the user supplies reference images, inspect every one first — note its aspect ratio, terrain massing (rock/forest/water ratio), focal point, and what must not be invented (e.g. no unasked-for camps). Fill small gaps yourself. Ask only when the answer would change the whole design.

**2. Compose on the grid.** One square is 5 ft = **60 units**; 1 ft = 12 units. Choose a silhouette, one focal point, two or three main colours and an accent, the light sources, and what moves at rest. Set `size:[w,h]` (positive multiples of 60) to fit the scene's natural shape — portrait for vertical roads/passes, wide for coastal or siege approaches, large tiled for towns — never force a scene into `1920 x 1080`. Doors are at least 60 units clear, double doors 120. Write the coordinates down before any code: rooms, wall lines, doors, streets. Late layout changes cost the most.

**3. Find the artwork.** `node <this skill>/scripts/find-asset.mjs <words>` for every object. It prints the exact call. Give it a place (`prison`, `throne room`) for all that suits it, with `--culture`, `--geography`, `--context` for a brief; `--fn <name>` shows a painter's options. `library/gallery.html` shows everything. Paint something new only when the library lacks it, and for the centrepiece.

**4. Build** in `dungeons/<slug>/`: `adventure.json` plus one folder per room under `rooms/`. Copy the shape of `scripts/fixtures/modular-halls/` (and `scripts/fixtures/declared-hall/` for rooms without code).
- **Data before code.** Furniture, doors, lamps, hearths and mechanisms are declared in `room.json`; `logic.js` holds what that cannot say — including bespoke centerpiece sprites (`drawOverhead` + `atmosphere`) for signature spells/illusions (never use a black fog box for an outdoor illusion). What a script paints cannot burn, move or be switched; closed buildings outdoors have `roofs`.
- **Every flame is its own lamp:** the fixture in `placements` or `objects`, and `{x,y,flame:true}` in `lamps`.
- **A round tower:** `node <this skill>/scripts/tower.mjs dungeons/<slug>` makes the whole map from a short plan, `tower.json`. Copy `scripts/fixtures/watchtower/tower.json` and change it. Never work out round walls by hand.
- **A room of a bastion:** `node <this skill>/scripts/bastion.mjs` lists every room of the book at its sizes; `bastion.mjs add dungeons/<slug> <room> <size> <x> <y>` furnishes it. Never furnish these by hand.
- **A wood:** `node <this skill>/scripts/woods.mjs dungeons/<slug> <room>` fills a room with trees round its roads. Never place them one by one.
- **A walled city:** `node <this skill>/scripts/city.mjs dungeons/<slug>` lays out all of it from a short plan, `city.json`: lanes, packed blocks, wall and gates, squares, waterfront, ruined, burned or occupied quarters, furnished buildings under their roofs. Copy `scripts/fixtures/walled-city/city.json` and change it.
- **A castle:** `node <this skill>/scripts/castle.mjs dungeons/<slug>` makes walls with a walk that looks down into the ward, towers, gate and portcullis, furnished buildings and a keep from a short plan, `castle.json`. Copy `scripts/fixtures/hill-castle/castle.json` and change it.
- **A dungeon, cave, mine or sewer:** design it first, from the brief: what the place was for, how each level differs from the others, and the one thing on it that players will remember. Then write that as `dungeon.json` and let `node <this skill>/scripts/dungeon.mjs dungeons/<slug>` dig it: rooms, passages, doors, secrets, traps, stairs, track, water and plain furniture. Every key stands at the head of `scripts/dungeon.mjs`; `scripts/fixtures/old-crypt/dungeon.json` shows the form. **Never keep the rooms of the sample:** the tool refuses that. What it makes is the shell. The memorable room of every level is then composed by hand, with its own artwork and light. When the brief needs a shape the tool cannot dig, build that level by hand.
- **Streets first:** `street()`, `streetHouses()`, `streetBridges()` set the houses and bridges. Never place outside houses by hand.
- **Ground from the library** (`meadow`, `caveGround`, `flagstones`, `cobbles`, `planks`, `liquidGround`): it repeats and costs nothing.
- **Outdoors needs `sky`** on the floor, with `indoors` and `windows`. Underground leaves it out. Rock (`boulders`) surrounds only what is cut into rock; elsewhere paint what is really outside, or plain black.
- **All walls of a floor in one call,** after the floors of the rooms on both sides.
- An upper floor sets `"below"`, paints what is solid up there and leaves holes open: the floor below shows through them live.

**5. Make it really work.** If the beam bends, trace the beam. Keep rules in small plain functions, apart from drawing, and test them first. Every action shows its consequence at once: movement, light, a shake. Failure is dramatic; success changes the room. Facts go in `S`, then `save()`; moving values in `anim`; delays through `later()`, never `setTimeout`.

**6. Check while you work:** `node <this skill>/scripts/check-layout.mjs dungeons/<slug>` takes a second and names what stands wrong: blocked doors, stairs and roads, pieces in walls or in each other, crooked or tiny houses, plants in roofs or water, lamps nobody can put out. For a town or a house with several rooms, `scripts/plan.mjs` asks whether the plan fits who lives there. **Move the piece.** `layout.json` is only for what is truly meant; tell the user about every entry.

**7. Build and test.** `node <this skill>/scripts/build.mjs dungeons/<slug>` writes the `.bwb`. Write `dungeons/<slug>/test.mjs` (the solution, each wrong answer, shortcuts, reset in the middle, overrides, refresh), then `node <this skill>/scripts/test.mjs dungeons/<slug>`. Build again after every change, or the test says the file is outdated.

**8. Look.** When all checks pass, the test still says `NOT FINISHED` and lists `SHEET` pictures. Open `01-start.png` (full-map overview) alongside every `look-*.png` close-up sheet, repair what is wrong, and then give the code from each picture with a few words on what is there: `node <this skill>/scripts/look.mjs dungeons/<slug> --seen "shop=HVH:counter by the wall, door clear"` (quotes round the whole, so that it works in every shell; after any change to the map test again first, the old codes are dead). After a later change only rooms that look different come back, and the codes alone are enough. Judge beauty with `references/visual-quality.md`.

**Never tell the user a map is done while the test says `FAILED` or `NOT FINISHED`.**

**Several maps:** finish and look at one before starting the next; its faults are then not repeated in the others.

**9. Close and deliver.** `node <this skill>/scripts/map.mjs close dungeons/<slug>`, so that one file is left. Then **five short lines or less**: the file, the solution if there is one, rules you invented, `layout.json` entries, anything unfinished. Never list rooms, furniture, checks or what went well; the user opens the map and sees it.

**10. Leave the skill better.** A mistake the next agent could repeat becomes a check in `scripts/`, or else one line where they will look for it. Change text rather than adding to it. Offer reusable art to the library.

## Traps no check catches
- **Flat stickers.** Art without its material pass gets no relief. Use `stone`, `wood`, `cloth` (`L,path,x,y,w,h,colour`), or give `fill` and `ink` a `mat()`. `metal(L,path,width,height,tone)` is a stroke, for bars and rings, not a filled shape.
- **Painted movers.** What moves, glows on demand or disappears is a sprite in `draw()`, not paint on the map.
- **Never at rest.** A room with `update`, `lights`, `draw`, `fx` or `doors` declares `animating()`, true only while a value still moves. Steady lights go in `environmentLights()`, without a time term; puzzle lights in `lights()`; flames, motes and glows in `atmosphere()`; `fx()` only while a mechanism moves.
- **Dead hearths.** `place(L,'hearth')` is masonry. A hearth that works is an `assembly`.
- **Too many variants.** Every set of options makes its own pictures. Vary `scale` and `rot`, not colours.
- **Too dark.** Every room and every night yard is readable, even with the flames turned down.
- **Secrets that show.** An unfound secret looks exactly like its wall, with no hit, no cursor and no marker, until the DM reveals it (`kind:'secretDoor'`).
- **Old pages as examples.** Never learn from `releases/` or `scripts/fixtures/golden/`: they use retired techniques. Learn from `engine/`, `library/`, `examples/` and the fixtures.

## Working on the engine or library
Run `node scripts/all.mjs --changed` while working and `node scripts/all.mjs --maps` at the end. `scripts/fixtures/golden/` is never edited. A new asset needs an entry in `library/asset-materials.json`. Rebuild the page with `node scripts/runtime.mjs` after any change to `engine/`, `library/` or `runtime/`. A map shown to the user as a sample meets the same standard as a real one.

Needs Node 22 or newer and Chrome, Edge or Chromium. Without a browser, still build, check the logic in Node, and say plainly that nobody has seen the map.
