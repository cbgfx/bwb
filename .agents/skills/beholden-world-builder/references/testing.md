# Testing
`node scripts/test.mjs <dungeon-folder>` runs the layout check, compiles the map, plays it in a fresh runtime in a real browser, runs the standard checks and then your `test.mjs`. It writes nothing to the folder but its notes on what was looked at (`looked.json`, `looked.bin`), and fails when the `.bwb` there is not the map just tested: run `build.mjs` first. A second test plays only the floors that changed since the last passing one (`played.json`), or nothing; `--all` plays everything. `--isolated` skips compiling, for quick work on rules. Its last word is `ALL PASS`, `FAILED` or `NOT FINISHED` (nobody has looked at the pictures yet).

**The standard checks cover, on every floor:** layout; opening straight on the map; DM button and window; grid, zoom, drag and fit; flame slider, Day / Night and weather present; no secret on the player page; reset; refresh; nothing from the internet; rest at the decorative rate; 40 fps; no console errors. Do not repeat them. Your test covers what is special about this map.

## Waiting
- `d.rest(max)` goes on as soon as the scene is at rest (mechanisms still, no timer pending, artwork loaded), after `max` ms at the latest. The game clock runs three times as fast meanwhile. Use it after anything that should finish.
- `d.until('expression', max)` waits for one thing to become true.
- `d.sleep(ms)` only to see something half way, something that passes (smoke), or to prove that nothing happens.
- A view or floor change counts from the next frame, which comes late on a busy computer. Never take "nothing is loading" for "it has loaded" before a frame was drawn.
- A check of speed is `d.timed(name, ok)`. If only such checks fail beside other suites, `all.mjs` runs that suite again by itself and that result counts.
- A test that writes its own large fixture passes `cacheAs:'name'` to `bake()`, so that unchanged artwork is not painted on every run.

## Your test.mjs
```js
export default async d=>{
 await d.tap('valve0');                                 // real mouse click on the hits() object with that id
 await d.drag('pillar2',-180,0);                        // press, move, release
 d.check('valve turned',(await d.state()).turns[0]===1);
 await d.rest(1500); await d.shot('02-after-turn');     // saved in the printed test run directory
};
```
| Call | Does |
|---|---|
| `tap(id)`, `tapAt(x,y)`, `drag(id,dx,dy)`, `key('g',shift)` | real input, in world units |
| `tapScreen(x,y)` | real click in window pixels, for the page's own buttons |
| `rightTap(x,y)` | real right-click on the map, in world units |
| `dmTap(selector or [x,y], 'right')` | real click in the DM window; fails when the element is missing, hidden or covered |
| `wheel(x,y,deltaY)`, `viewDrag(x,y,dx,dy,button)` | real wheel and drag (left unless named), in window pixels |
| `state()`, `stateOf(id)` | copy of `S`, or of any room's state on any floor |
| `ev('js')` | runs code in the page; every engine and dungeon name is visible |
| `check(name,ok,info)` | records a result |
| `shot(name)`, `dmShot(name)` | screenshots |
| `artifactPath(filename)` | absolute path for an auxiliary file in this run's output directory |
| `openDM()`, then `dm('command:args')` | (the DM screen in a window of its own, so that both pages are drawn; `openDM({tab:true})` opens the tab people get) clicks the real DM button. On a floor with several rooms the button is `dm('room>command')`; on a single-room floor it has no prefix. Floor buttons are `dm('floor:1')` |
| `dm('daynight:night')`, `'daynight:day'`, `'weather:snow'` | the time and the weather (`clear`, `rain`, `snow`, `storm`), after `openDM()`. Light and lamps change over about 2 seconds: wait with `d.until('lampLit(x,y)>.98',5000)` |
| `on('cells',async()=>{…})`, `on(['town','cells'],…)` | a part of the test that belongs to these floors. It starts fresh on the first one and is left out while none of them changed, so name **every** floor it touches. Worth it from two floors on |
| `playerText()`, `dmText()` | visible text |
| `reload()` | refreshes and re-enters; the DM window closes |
| `restartBrowser()` | closes the whole browser as a person would, starts it again on the same profile and reopens the dungeon: proves the save survives |
| `open(file)` | opens another built dungeon in the same browser (same storage); `open()` returns to this one |
| `sleep(ms)` | waits |
| `idle()` | waits up to 15 s for this floor's mechanisms to settle and, on a tiled floor, its visible tiles to load, then counts one second: `{paints, shading, legacy, moving, still}`. `still` is true when nothing is animating, every moving room declares `animating()`, it painted at most 36 times and shaded the whole floor 0 times |

**Play with the pointer.** `command(...)`, `room.hits()[0].click()`, `element.click()` and `dispatchEvent` skip the pointer, hit-testing, covering elements and menus, so they pass while the DM cannot click anything. Use them only to set up a state, never to prove that a control works.

## Always cover
1. The solution, played with real input.
2. Each distinct kind of failure, and the tempting shortcut.
3. Edge cases: dragging past the end, clicking during an animation.
4. Reset during an animation or pending result. Wait, then check that nothing fires late.
5. Every DM override that matters, and that players see no numbers.
6. Refresh in the middle and after solving (`enter()` is the usual culprit).
7. Every combination, when practical:
```js
const wins=await d.ev(`(()=>{const keep=S;let n=0;for(let i=0;i<64;i++){S={turns:[i&3,i>>2&3,i>>4&3]};if(won())n++}S=keep;return n})()`);
d.check('only the intended solution works',wins===1,wins);
```
8. With fog: only revealed rooms are visible (`visibleAt`), closed doors block (`clearLine`), opening a door reveals the room beyond and a concealed room stays concealed with its door open, Reveal/Conceal from the DM, and an unfound secret door draws nothing and has no hit. With several rooms on a floor: the Entire Map (read its canvas `#ovc` in the DM window) shows concealed rooms' artwork, tells revealed from concealed, toggles a room on click, and leaves `view` untouched.
9. With sky, what is special here: lamps out of doors out by day and lit at night, light indoors only through openings (read `SKY.c`), no rain or snow inside.
10. Rendering at rest after solving, opening or draining anything that stays lit: `d.check('solved: decorative rate only',(await d.idle()).still)`.
11. Screenshots of the start, mid-action, failure, a clue, solved, and the DM window. Let animations peak or settle before each.

The test browser is headless at 1920 x 1080. It cannot confirm two physical monitors, pop-up blocking or real fullscreen. The user knows; do not repeat it.

## Trusting a result
- Run a map's test with nothing heavy beside it. The check that a settled scene does not shade again measures one second, and pictures still loading fall into it. Run it again alone before looking for a fault; if it still fails, it is real.
- Judge new artwork in a wall or a scene, at the angle and width a map uses, lit and unlit, not alone on the gallery's page.
- `node scripts/cleanup-test-artifacts.mjs` lists the pictures and logs of earlier test runs, all but the newest of each test; `--apply` removes them. A test does this for its own runs when it starts.

---

# For work on the engine or library
`node scripts/all.mjs --changed` runs the suites that cover the changed files; `--maps` adds every map in `dungeons/` (`--maps=a,b` for some); `--only=a,b` runs some suites; `--fresh` paints every picture again. `BWB_JOBS=2` runs fewer at once, for a slow machine or to rule out interference. `NOT RUN` counts as a failure. A new suite gets its seconds, the files it covers and, if it compiles a folder another suite compiles, that suite's `lane` in `all.mjs`.

| Suite | Proves |
|---|---|
| `regression` | the original Shadow Temple still renders as it did (`scripts/fixtures/golden/`) |
| `map-regression` | a map closes into one file and opens byte for byte as it was; unfinished, foreign or changed files are never overwritten |
| `city-regression` | `city.mjs` makes cities that pass the layout check on several seeds and in every state, keeps the houses when a quarter changes hands, refuses bad plans, never writes over changes made by hand, and the sample plays: roofs, doors, gate, the DM's landmarks |
| `tower-regression` | `tower.mjs` makes a tower that passes the layout check and can be played, refuses bad plans, and never writes over changes made by hand |
| `castle-regression` | `castle.mjs` sets every kind of building into a ward, few and many, with and without a keep, so that it passes the layout check; it refuses bad plans, never writes over changes made by hand, and the sample plays: gate, portcullis and its winch, every door, the stairs to the walk, and the view down into the ward |
| `dungeon-regression` | `dungeon.mjs` furnishes every kind of room on every kind of level so that it passes the layout check, sets stairs over each other, closes its rock, refuses bad plans, never writes over changes made by hand, and the sample plays: doors, a secret door, traps, a rockfall, stairs and the look down a chasm. `mine`: a hillside on all four sides, dressed rooms, one unbroken track on a dozen layouts, ore in the rock, water up against it, a gallery round the hall below, nothing unseen across a doorway, and a copied sample is refused. |
| `bastion-regression` | every bastion room of the book is there at its sizes, stands right turned and enlarged, and can be put into an existing map and played |
| `layout-regression` | every layout fault is caught, and a town made with `street()` has none |
| `tiles-`, `reuse-`, `ground-`, `stamp-regression` | tiles join without seams, artwork is stored once and drawn as painted, memory stays in budget |
| `prepared-art-regression` | compiled pictures stay close to the painted ones (limits in the file; look at the saved pairs before changing one) |
| `incremental-regression` | an edit recompiles only what depends on it, and equals a clean build |
| `batch-regression` | many objects: what is out of sight is skipped and the rest drawn in batches, with the same picture as one by one; full sheets; Chrome and Firefox |
| `environment-regression` | time, weather and light: outdoors only, through openings only, kept through restarts |
| `mechanism-`, `spell-regression` | mechanisms and their chains; spell areas, shadows, undo, budgets |
| `interaction-`, `presentation-`, `corrections-regression` | real Firefox input, menus, markers, two windows |
| `rte-`, `session-`, `adventure-regression` | packages and runtime updates; saves and undo; `.bwa` travel, start page, editor |
| `identity-`, `asset-regression`, `check-materials` | briefs, catalog and materials are complete |

- `d.top(code)` reads the runtime page round the map. In the Firefox driver: `d.inside()` follows the open map after a change, `d.setFile(sel,[files],'top')`, `d.type(text,'top')`, `d.windows()`.
- `node scripts/site.mjs <folder>` prints what the layout check sees.
- To prove a change left a map's look alone, compare pictures in the runtime at the same views, not files: stored tiles depend on the whole map.
- `node scripts/scale-benchmark.mjs [chambers] [--wild | --dungeon <folder>] [--firefox [--show]]` measures one large floor: cold start, tiles, memory. Results are in `large-floors.md`.
- `?diag=1` on the page's address, then Shift+I or `BWB_DIAG.report()`: start time, frame pacing, artwork, memory.
- Standalone pages: `test.mjs --html` writes an unbaked page and the proof `release.mjs` asks for; `--baked` compiles one in a directory of its own.
- No campaign files in Git: `git ls-files -- dungeons "adventure imports"` prints nothing.

## Firefox, as at the table
`node scripts/interaction-regression.mjs [page.html|adventure.bwb] [--show|--native]` plays a built page, or a package in the runtime, in real Firefox with two windows: the hearth, object menus on the map and the overview, zoom, pan, fullscreen, refresh, and a new browser on the same profile. Without a page it plays `scripts/fixtures/interaction`. Run it on the **delivered** page after any change to input, the DM window or an assembly.

Browsers differ in ways one mode cannot show, so run two of them:
- Default (`--show` for visible windows): WebDriver input. `contextmenu` comes on the press, as in Firefox on Linux. Firefox refuses fullscreen to it, so only `--native` plays fullscreen.
- `--native` (Windows): posted Windows mouse messages in visible windows. `contextmenu` comes after the release. Firefox sometimes sends `mousedown` with no `pointerdown`, when it believes another button is held. Firefox mixes in the real mouse's buttons, so a press waits until none is held; leave the mouse alone while it runs, and run nothing else heavy.
