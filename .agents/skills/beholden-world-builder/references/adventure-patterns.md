# Several floors, linked puzzles, places that change
One place is one map, a `.bwb`; the story between places is a `.bwa` ([runtime.md](runtime.md)). How rooms, towns and buildings are laid out is in [places.md](places.md), single puzzles in [mechanics.md](mechanics.md).

Contents: Plan before painting · Permanent transformation · Shared and linked puzzle state · Drawing techniques · DM controls and resets · Traps that cost a test cycle · Testing a long adventure

## Plan before painting
- **Grid.** Walls, door lines, tracks and puzzle positions lie on multiples of 60 (or 30). Moving a wall later moves its doors, occluders, room shapes and hits. Never shrink a layout to keep a floor untiled.
- **Room shapes.** `shape` is what Reveal uncovers. Write shapes, door gaps and corridors once as named rectangles and derive the rest.
- **Mirrored halves.** Draw one and derive the other: `const mx=x=>FW-x`. A wall run is also reversed, because walls keep the room on the right: `run.map(([x,y])=>[FW-x,y]).reverse()`.
- **Next floor ready.** Call `prepareFloor(id)` when the next route is known, before an animation that leads there.

## Permanent transformation
To change a place for good (a collapse, a flood, a merge) while keeping what the players did, make the changed place **a second floor painted in advance**, not a repaint of the first.

1. Paint both versions as separate floors (`before`, `after`). Give the second its own rooms (`afterHall`) whose `draw` reads the first's state with `roomState()`. Solved stays solved because there is only one source of truth.
2. Keep the change itself as a saved fact in the room that causes it: `S.collapsed=true;save()`, readable everywhere as `const collapsed=()=>!!roomState('triggerRoom').collapsed`.
3. Play the transition in the old floor (shakes, bursts, surge), then move: `later(4000,()=>{arriving=true;goTo('afterHall')})`. `arriving` is a plain variable, not state: it only tells the arrival room to play its flash once.
4. **Redirect stale entrances.** In the old floor's first room, `enter(){ if(collapsed()&&!arriving){ later(30,()=>goTo(twin[ALL.room]||'afterEntry')); return } ... }`. Every way back (portal, stairs, DM floor buttons, a refresh, a restart) lands in the new version. Route doors with `goTo(collapsed()?'afterEntry':'beforeEntry')` as well, so nobody sees the redirect.
5. **Warm the next floor.** `prepareFloor('after')` in the old floor's `enter` paints the second floor in the background, so the move after the transition is instant. Check it in the test: `d.ev("SCENE_ART.entries.has('after')")`.
6. Give the DM `restore` (clear the flag, go back) and `collapse` (skip the sequence) on both floors.

The old floor stays in the file, unreachable to players, so restoring costs nothing.

## Shared and linked puzzle state
- **Mirrored twins:** store one value and derive both: West position `p`, East `-p`. A drag on either moves the same `S.pos[i]`, so they can never disagree.
- **Counterparts by index:** with eight objects in two sets of four, the counterpart of `id` is `id^4` and its element is `id%4`. Echo effects come free: `echoGoal=id=>S.held.includes(id^4)&&!S.held.includes(id)?1:0`.
- **Ownership by order:** when one object exists in two places but only the first use counts, stamp each placement with a counter (`S.ord[v+c]=++S.n`) and derive ownership: the earlier stamp wins. Removing it deletes the stamp. No "owner" field can go stale.
- **Gauges from a pure function:** a gate, needle or water level eases toward `goal(S)`, a plain function of the state (`gateGoal(S,'W')`). `enter`, `update` and `animating` all call the same function, and the test can call it in `d.ev`.
- **Judging after a delay:** keep the timer handle (`judging=later(900,judge)`), `cancel` it in resets and overrides, and in `enter()` re-start any judgement a refresh interrupted (three items placed, no verdict yet).
- **Damage the DM can trust:** name the dice and never roll them: `dmLog` says "2d12 Fire" and the DM throws them. Keep a short history in `S.log`, and show what the next failure will cost. Escalating dice from a failure count are a table (`[1,2,4][min(n,3)-1]`d6), not a formula, so the cap is obvious.

## Drawing techniques
- **A doubled or unstable object:** draw the same sprite two or three times in `draw(t)` at offsets that drift with `Math.sin(t*k)`, alpha .6 to .8. Time-based motion in `draw` runs on the decorative frames and does not keep the page at full rate.
- **Ghost or weightless version:** make a second sprite by drawing the first, then `globalCompositeOperation='source-atop'` and a translucent grey-violet fill. `'saturation'` and similar modes also paint the transparent area and give a box.
- **Hanging chain or rope:** stack short `put()` segments along the line with `rot`. `draw(sprite,x,y,w,h)` stretches the image instead of turning it.
- **Translucent barrier:** leave a slot in the wall with no occluder and draw a veil effect across it in `draw`. Players see through and cannot walk through; the DM opens it by state.
- **Ships, boats, floating rocks:** sprites in `draw` with a slow bob (`Math.sin(t*.6+i)*3`); `animating()` can stay false.

## DM controls and resets
- The engine's per-room **Reset** restores `state()` and **re-fogs** the room, and fogged rooms drop out of `allHits()`. For a puzzle the players have already found, add a `resetPuzzle` command that does `Object.assign(S,room.state());save()` and leaves fog alone.
- **Reset Dungeon** restores every room but does not move the players' view; follow it with a floor button.
- DM buttons on a floor with **more than one room** are addressed `room>command`; on a single-room floor just `command`. Floor buttons are `floor:i`.
- Overrides must cancel pending judgements and drags (`cancel(timer); anim.drag=null`).
- Show objects through `dmObjects()`; use `dm()` only for a puzzle that needs its own table. See DM window in `engine-api.md`.

## Traps that cost a test cycle
| Symptom | Cause | Fix |
|---|---|---|
| `No prop called masonryArch` | assemblies are not props | `paintAssetPart(L,id,part,x,y,{variant,rot})`, `assetSprite(id,part)`; `find-asset.mjs` prints the call |
| crash in `meadow` on `tone[2]` | needs three tones | `tone:[a,b,c]` |
| `Identifier 'KEY' has already been declared` | reserved name | check Reserved names in `engine-api.md` before naming constants |
| `No DM button room>cmd` | single-room floor has no prefix | `d.dm('cmd')` |
| a check on light passes, the player sees no change | calling `frame()` in a test skips the baked lighting | measure a screenshot (`brightness()` in `scripts/firefox.mjs`) |
| chimney or smoke never shows | it lies under fog, outside the revealed room and its walls | move it onto the wall |
| hits vanish after a DM Reset | Reset re-fogs | `resetPuzzle` that keeps the reveal |
| an adventure takes seconds to open | its script works something out at every start; `isPointInPath` on a traced outline of thousands of corners is slow in a real Firefox window, though quick headless | test points against edges sorted into rows, or put the result in `data/` |
| a building turned or moved, its light did not | lights, hits and `sky.windows` hold their own coordinates | search every file of the room for the old numbers |
| a sprite looks stretched | `draw` stretches | `put` with `rot`, or a sprite drawn at the angle |
| a ghost sprite becomes a box | blend mode fills transparency | `source-atop` |
| a wall is invisible or inside out | run drawn anticlockwise | room on the right; reverse mirrored runs |
| a log check passes for the wrong reason | `ALL.log` holds unrelated entries | filter by a word only your rule writes |
| a fixed-size helper overlaps its neighbour | can't pass `scale` | `at(L,x,y,()=>helper(L,0,0,{...}),0,.8)`, dividing its unit options by .8 |
| crates or props rotate between zoomed-out overview and detail tiles | `R()` called inside `if (inView(...))` or unseeded loops on a tiled floor | keep RNG draws unconditional and `reseed(id)` before props on tiled floors |
| `marketStall` canopy looks clipped or crates sit on top of awning | reusable stamp box clipped wide stall, or wares painted after stall | paint baskets/crates/barrels *before* `marketStall` and pass `{unique:true}` |
| `Cannot read properties of undefined (reading 'canvas')` on modular mask sprite | modular sprite file returned `maskOf(...)` (a factory) instead of `{a}` | return `{a}` directly or invoke `maskOf(...)()` |
| `Room X uses an assembly: declare its sprites` in modular build | `hearthAssembly()` added in `logic.js` instead of `room.json` | declare `"assemblies":[{type:'hearth',...}]` in `room.json` |
| `d.idle()` fails right after a solve burst/flash | `burst()`/`ripple()` default to 60 Hz (`from:'fx'`) or `anim.flash` lingers | pass `from:'atmo'` on celebratory bursts and decay + snap `anim.flash` to `0` in `update()` |
| upgrading one room's puzzle wipes unrelated saved dungeon progress | bumped `stateVersion` globally | validate a room-local `puzzleSchema` tag in `enter()` to migrate only that room's `S` |

## Testing a long adventure
- Rules first and exhaustively, in Node or `d.ev`: every combination of a 4-of-8 choice is a few hundred cases.
- Then one playthrough in order: each failure, a refresh and a reset in the middle of a judgement, the overrides, a browser restart, every entrance after a permanent change, `d.idle()` on each settled floor.
- `--isolated` skips compiling the artwork, which is quicker while rules still change.
- Open every screenshot. Each floor so far needed two or three visual rounds that no check asked for.
