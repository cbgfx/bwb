# Places people live and work in
Contents: Sizes · Rooms and furniture · Walls, doors and windows · Towns · Woods and wild roads · Camps in the rock · Gates and occupied towns · Two floors, inns · Shops · Prisons · Throne rooms and castles · The Astral Sea

`check-layout.mjs` finds what stands wrong. This page is about what stands right.

## Sizes
60 units are 5 ft. Furniture has its real size, not a full square: single bed `36x78`, double bed `60x78`, chair `18-24`, dining table `36-48 x 60-96`, barrel `24-36`, bookshelf 12-18 deep, stone wall 18-42 thick. Library pieces already fit.
- Clear ground: 120 units before an entrance, 180 in a street or square, 60 on both sides of an inner door, 60 for every walking route. Measure to the edge of a prop.
- A creature does not share a square: every chair or `barStool` stands in the middle of its own. When they do not fit, enlarge the table, never cut the seats.

## Rooms and furniture
- **Ask who uses it.** A desk needs a chair and room to sit; a counter a clear square behind it and customers in front; a chest a wall. A clerk's desk and a bar are two places: never push one against the other to fill a corner.
- **A table brings its own chairs:** `"seats":8` on the table in `room.json`, or `{"n":8,"ends":2,"asset":"stool"}`. Chairs take the `quality` of their table. It grows to fit them and they stand at its edge. Never place chairs round a table by hand. Keep 1.5 ft between their backs and a wall.
- **A seat says what it looks at:** `"faces":"<id>"` instead of `rot` turns an armchair to the fire, or a throne to the altar. Never work out the angle.
- A fireplace stands against a wall of a room, never in a corridor. A `bathBoiler` belongs in a public bathhouse, not in a home.
- **A single chair turns its back away from what it faces:** `chair` has `rot` 0 on the north side, `Math.PI` south, `-TAU/4` west, `TAU/4` east.
- Furnish for the purpose, not for show. A tavern seats a crowd round a hearth or a stage.
- What lies on a table is an object too, listed after the table; a placement would be painted under it.
- `wallTorch`: centre 24 units inside the wall line; `rot` 0 on a top wall, `-TAU/4` left, `TAU/4` right; its flame 20 units from its centre, away from the wall. A brazier stands 60 units from the middle of a wall. Shelves and mirrors touch their wall.
- Awnings and hanging signs hide what is under them: keep overhead pieces off by default where people play, their light on.

## Walls, doors and windows
- Walls run down the middle of a grid line, 21 units each side. `timberWalls` takes those lines as they are; for `walls` and `wallPath` offset by 21 and record the middle with `occludeRun`.
- All walls of a floor in one call. `cottageWalls` is for outer walls only. Timber in a stone house: the stone first, then `timberWalls` inside a `clipTo` of the inner face.
- A door is an object in `room.json`: `{"id":"shopDoor","name":"Shop door","kind":"door","x":600,"y":468,"rot":1.5708}`. Leave a gap of 96 units in the wall, `x,y` in its middle, `rot` along the wall; leaf, hinge, light and click follow. `"swing":-1` opens to the other side (all doors of a map open out of their rooms, or all into them), a half turn more in `rot` puts the hinge at the other end. Paint the frame at the same point after the walls: `paintAssetPart(L,'timberDoorway','frame',600,468,{rot:TAU/4})`. The frame matches the wall: `timberDoorway` in timber, the `jamb` of `swingDoor` in stone. Hinged leaves swing on their pins (`hingeDoorLeaf`, `swingDoubleDoor` when you draw them yourself); portcullises and stone slabs slide into the wall. Double doors are two door objects hinged at the outer sides that name each other in `pair`: `{"id":"left","x":681,"y":600,"hinge":[653,600],"arm":29,"gap":58,"swing":1,"pair":"right"}` and `{"id":"right","x":739,"y":600,"hinge":[767,600],"rot":3.1416,"arm":29,"gap":58,"swing":-1,"pair":"left"}` open as one in a gap of 120 with `grandFrame(L,710,600)`.
- **A secret door** is the same with `"kind":"secretDoor"`, and `"wall":"timber"` between `timberWalls`, `"wall":"great"` between `greatWalls` (plain stone without it). The gap is `len` wide, 96 by default. Until it is found it is a piece of the wall and cannot be clicked. The DM finds it in Interactions; a puzzle does it in `logic.js` with `ENV.apply({action:'discover',ids:['panel']})`, then `'open'`. Never paint one yourself. Lay the whole wall around it as one run with a gap, and give the panel the wall's direction as its `rot`: `Math.atan2` of the run from start to end.
- `window` stands on the inner wall line; its `windowGlass`, like any door, in the middle of the wall, 21 units further out. Run the inner floor 42 units under window and door frames, or grass shows there. List windows in `sky.windows`, so daylight comes in and lamplight goes out.
- Wardrobes and shelves never cover a window. A bed may have its head under one, but not under an elven window, which looks like a door from above.
- Room shapes meet on the grid lines one unit apart, so a door lies in neither. A door or passage inside the shape of a room nobody has found cannot be clicked. An open arch joins two spaces: make them one room with a `shape` of several rectangles.
- A building outdoors has ground on all four sides, and a way in.

## Dungeons, caves, mines and sewers
`dungeon.mjs` digs every level from `dungeon.json`; the head of the script lists every key, `library/dungeon-rooms.json` every kind of room. It gives the shell and the plain furniture. A map that is only that is correct and dull.
- **Design before the plan.** Write one line for each level: what it was for, its silhouette, what one sees first. Levels that read alike are one level too many. The names, sizes and joins of the rooms come from the brief, never from a sample.
- **Say what is there, not where.** Name the rooms and what joins them. Another `seed` is another layout: look at three or four before you choose. Pin a room with `at` only when its place matters.
- **A mine is tunnels first.** Kind `mine`: a few wide caves (`dig`, `minestore`, `cavern`, a flooded one is `pool`), tunnels that wander between them, and headings that run on from every `dig`. One track joins it all and goes out to the hillside when the entrance is a bare cave. `"ore":"silver"` shows in the rock and in every heap. Leave out `size` for the caves, or go up: under 9 x 7 a cave is a hole. Four square rooms on a corridor are a cellar, whatever stands in them.
- **Dressed rooms in the rock** (`"cut":true`: a guard post, a dwarven hall, a hidden treasury) are the exception that makes a mine or cave look dug: one or two on a level, never more than a third. They take doors, and a `secret` way may start there. No track enters them. A level of dressed rooms is `halls`.
- **The way in through a hillside:** `"outside":{"weather":"snow","door":"iron"}` at the top of the plan. The mountain's edge, trees, road and way out follow.
- **A walk above a hall:** a room on the level above with `"gallery":"hall"`. It has a railing (`balustrade`), never a wall of stone: a parapet drawn with a wall painter looks like solid wall from above.
- **Lamplight:** torches burn in every built room, and `"lit":true` puts lanterns along the tunnels of a mine or cave.
- **Loops.** Give two ways round to the rooms that matter: a door and a secret door, a passage and a shaft. One long line leaves the players no choice, and the tool says so.
- **Size:** 5 to 9 rooms on a level, 2 or 3 ways at a room, 4 at most. Without a `size` a room grows with its ways. More rooms are another level.
- **A focal point on each level:** a larger room (10 x 8 and up), a chasm (`over`), a pool or a `cross`. Leave one or two rooms nearly bare for a fight.
- **Secrets show nothing.** `secret` doors look like the wall until the DM finds them in Interactions. A trap has the states Hidden, Found and Sprung in the same place and no spot to click before that. `rubble` shuts off part of a cave until the DM clears it.
- **A chasm** opens the floor of a room above the named room of the next level. One looks down into it, though nobody has been there; only what stands near its middle shows, so put something bright there with `add`.
- **Abandoned is not ruined.** Rubble and loose bones lie about only when the `context` says `ruined`. What belongs to another people or land is left out by itself.
- The kinds are a start. `add` and `without` change a room in the plan. Then finish the plan, and compose the memorable room of each level in its `room.json` by hand: a hall 12 x 10 and up needs more than its pillars. After that do not run the tool again.

## Cities
`city.mjs` makes a whole city from `city.json`; the head of the script lists every key. Never lay out a city by hand.
- Give the great roads (gate to square to gate, square to harbour), the wall's outline, one or two squares and the quarters. `"lanes":true` draws the rest: a lane inside the wall, winding side streets, two rows of houses back to back in every block.
- **Size:** 80 x 60 squares hold some 25 houses and 4 buildings to enter, 130 x 100 some 60 and 15. More buildings than that turn into a map nobody reads. A larger city is several maps, one to a district, joined by a `.bwa`: every street with `"to"` and every building with `"exit"` is a way out.
- A gate stands wherever a great road goes through the wall, 330 units or more from its corners. Leave the wall away along water (`open`) and pave that side (`quay`).
- **Quarters:** `state` is `intact`, `ruined`, `burned` or `occupied`. It changes what became of the houses and what stands in the streets, never the streets or the houses themselves, so the same plan gives the city before, during and after a siege. Leave the middle of the town intact: ruin shows only beside what still stands.
- `near` is a wish. The building takes the closest free place on a street, front to the street, and the tool says when there is none. A kind may have several plans there (`plans`), used in turn so that no two houses are twins; `"plan":1` picks one. New kinds of building go into `library/town-buildings.json`.
- Afterwards it is an ordinary map: change `room.json` by hand, and do not run the tool again, or work in `city.json` alone.

## Towns
A town grew; nobody planned it. Only the buildings players enter stand on the grid.
```js
// library.js
const STREETS=[{pts:[[-60,700],[600,660],[1300,720],[2220,640]],w:150},{pts:[[980,680],[1010,380],[930,-60]],w:96}];
const RIVER=[[1500,-200],[1540,500],[1480,1400],[1700,1400],[1760,500],[1700,-200]];
const TOWN={seed:3,keep:[[1200,760,400,300]],grass:LAWN,water:RIVER};      // keep: the inn, the square, the town wall
// ground art:  liquidGround(L,RIVER,{preset:'river'}); street(L,STREETS,TOWN); streetBridges(L,STREETS,TOWN);
// wall art:    streetHouses(L,STREETS,TOWN);
```
- Make the streets bend; the houses follow. `hippedRoof` must be in `artwork.json`. Another `seed` gives another town; `houses:'left'` or `'none'` leaves a side open; `surface:'none'` is the edge of a square. Houses are 6 to 8 squares long: fewer, never smaller. Roofs run off the edge of the map, so the town goes on.
- `bridge:'stone'` or `'wood'`. A ford only when the user asks.
- `fronts:'poor'`, `'common'` or `'wealthy'`, for the town or on one street, shows doorstep and windows under the eaves; `houseFront` must be in `artwork.json`.
- Ground from the bottom: trodden earth (`caveGround`), turf in uneven patches where nobody walks (`meadow`), lanes. Pave only where someone would have paid for it: before the inn, round the well, with a ragged edge.
- One open square with a well, fountain or statue a little off the middle. Stalls along the road at odd angles, wares painted before `marketStall` so the awning hangs over them. Keep a square free before a notice board and every counter.
- Roads stay clear from end to end. Bushes keep to corners, trees to the turf with open ground under the whole crown (a tree with `r` 70 is 2.3 squares wide), flowers to edges. A seat stands at a wall, path, table, fire or tree.
- **A tree is taller than all but a roof.** Its crown lies over tents, carts and spells by itself, whether it is a placement, an object or painted by a script. Nothing to set.
- Roads that meet are laid in one call: `street()` or `dirtRoads(L,[...])`, never one `dirtPath` over another. A path that stops in the open needs `fade`.
- **A city under snow or an army:** `trodden:true` keeps the streets free of lying snow, or they vanish under it; `ruins:.4` loses that share of the houses to war (`ruinedHouse` in `artwork.json`), also on one street; `plots:[[330,240],...]` gives narrower houses, never under 330 x 240. Fill it with side lanes, not with scattered crates: every block between two streets needs a lane of its own. Put the buildings players enter in different quarters, each under one roof (`roofs`, in Floors of `engine-api.md`).
- **Two heights on one floor** (a town over its harbour, an inn on a hill): `cliffLine` with `columns:true` along the edge of the high ground, `h` 200 to 250 for a real drop, 60 for a quay, 100 to 140 on a hillside. The way up goes through a gap in the line: a road where the slope is gentle, with `fade:[0,190]` so that the cliff sinks into the ground beside it, or a `cliffRamp` at least 100 longer than `h`. A river drops with `waterfall`, turned to its course, between two cliffs. Nothing stands within `h` of the edge on the low side. Streets stop at the head of the ramp and begin again at its foot. Paint cliff and ramp in `before`, ahead of walls and houses; water goes in `ground`.
- Bare rock in snow: after `boulders`, lift its height, or it turns white like the ground: `L.m` with `globalCompositeOperation='lighter'` and `fillStyle='rgb(42,0,0)'`.
- A paved square: `square:[[x,y],...]` in the options of `street()`; the streets run into it.
- Harbours: `astralVessel` is 100 x 25 ft at scale 1; size piers to it. A pier is a road.

## Woods and wild roads
- A wood is a mass with a road cut through it, not trees on a lawn. Lay the road, place the few things that matter (a fallen log, a cairn, a stump), then `node scripts/woods.mjs dungeons/<slug> <room> --tree=pine` fills the rest to the edges. Run it again after moving anything; `--clear=x,y,r` keeps a glade. Never type trees one by one.
- Shape the floor like the journey: a road through a pass is a strip, not 1920 x 1080.
- A road under Snow keeps the warm colour of `dirtRoads`. Snow buries grey `tone`s: red must exceed green by 15, better 23.
- Add only what was asked for. A road is not a camp.

## Camps in the rock
- **Tents need room on all sides.** A `militaryTent` takes 210 x 154 units with its ropes and pegs; leave 40 between the pegs of two tents and to walls and houses, nothing in the ropes, and the way into the flap free. Pitch them in rows 200 apart, or in a ring with the flaps to the fire. The layout check names what is too close.
- Rock is a mass as well: `boulders` over the whole floor, lifted for snow (see Towns), then the open ground (`meadow`) and the hollow (`caveGround`) on top, with one way in.
- Boulders cut off by open ground look like cut paper. Cover that edge with `cliffLine` (`columns:true`, `h` about 60), open where the path goes in, and `loosescree` at its foot. Inside the hollow a `cliffLine` of `h` 46 along the back.
- **A spell that hides a place outdoors** is a picture of what outsiders see, never a black box: a sprite shown by `drawOverhead`, painted by the same function as the ground, and a DM button for each view. `boulders` with `repeat:true` puts every rock in the same spot in both, so no seam shows. It must also cover the cliff lines round the hollow and close the way in. Look at that view too.

## Gates and occupied towns
Example: `scripts/fixtures/lantern-gatehouse/` for the gatehouse; `"state":"occupied"` of `city.mjs` for a whole quarter.
- A gatehouse has a roof (`roofs`) that lifts when somebody enters; its rooms and the town behind a closed gate start hidden.
- Behind the gate the town goes on: `street()` and `streetHouses()`, with `ruins` where there was fighting. Never two roofs on bare snow.
- An occupation leaves traces in an order: what broke the gate (a ram, scorched ground), who holds it now (tents, a fire, a weapon rack), how they guard it (barricades staggered so nobody walks straight through). Not pairs of props left and right.

## Two floors, inns
- **Both floors on one grid.** The ground outside, walls, stairs and their numbers stand in `library.js`, and both floors call them. Stairs, chimneys and outer walls have the same coordinates.
- **`"below":"ground"`** on the upper floor (same `size`, and a higher `level`) shows the floor below live, with its own fog, doors, fires and snow, wherever the upper floor paints nothing. Paint every surface people walk on or meet up there: boards, wall tops, walls, the roofs of lower wings. **Leave holes unpainted** and rail them with `balustrade` (`tone:'oak'` in a tavern). A room that looks into a hole includes it in its `area`. From an open place high up (`sky`, not `indoors`) everything under the open sky below is in sight, though nobody has been there; closed buildings down there need `roofs`, or they are black holes. What anybody sees from the ground is `revealed:true`. Copy `scripts/fixtures/gallery-tavern/`.
- `stairRun` between floors, the same call on both. A stair that climbs north ends in the north, with a passage beside it and a rail round the opening. `stairs()` is only a dark way off the map. The room where a stair arrives is `revealed:true`, or the party stands in the dark.
- **A good inn:** one big common room with the bar along the kitchen wall (bottle shelves, a clear square, the counter, stools); the kitchen with its own back door and pantry; a quieter hall round a great hearth; a private dining room; a low stage; a terrace in the corner of an L; privy, well, garden, stable. Upstairs a corridor with a small lounge, a bunk room, rooms of different sizes, one suite, the innkeeper's room.

## Shops
- From back to front: wall shelves, a clear square, the counter, display tables with a square round each, a free aisle from the door. Storeroom and office open behind the counter; the storeroom has a loading door on a lane; the strongbox stands in the office. Upstairs is the home.
- Windows to the street with low goods under them; outside an awning, a goods table before it, the sign on the other side of the door. A torch behind the counter.
- One trade per shelf (`goods`); three or four in a general store, one or two elsewhere.

## Prisons
- Read it from its guards: one front door, a registry desk, one door to the cell block, the turnkey's desk where it sees the corridor, the lever and the stairs beside it. Guards' room, office and stored belongings lie before the cells.
- Barred cells belong to the room of their corridor; only a cell with a solid door is a room of its own.
- Cell gates are mechanisms, `locked:true`, without `passage`. They slide by their width plus 8 along the longer row of bars, 17 units out on the corridor face. One lever works them all; the DM can unlock one alone.
- There is always a way out to be found: loosened stones (`kind:"wall"`), a drain behind a secret door. Turn a secret door by `Math.PI` where the wall is painted with the room below it.

## Throne rooms and castles
- **A whole castle** comes from `castle.mjs` (`SKILL.md`): walls with a walk, towers, gate with portcullis and winch, a ward with furnished buildings under their roofs, and a keep. It takes the size the buildings need; `"side"` puts one to the west or east, `"ward":[w,h]` makes room. The walk is the floor `walk`, its room `ramparts`. The buildings and the keep are kinds in `library/town-buildings.json`: another keep is another entry there. A gate a party fights over, a cellar or a tower to climb is a map of its own. The points below are for changing it by hand or drawing a part larger.
- **One axis:** double doors, carpet, velvet ropes, dais, throne. Columns and fire bowls in two rows, benches along the walls. A waiting hall before it; council, chancellor and the sovereign's own door beside the dais.
- **A tower** comes from `tower.mjs` (`SKILL.md`): plan first, then changes by hand. Drawn without it, it has every floor round the same middle: `towerWall`, or `wallPath` in the castle's own stone. Upper floors name `"below":"ground"`. The way up stands at the same place on every floor, furniture turns its back to the round wall, beds with the head to it.
- **A castle's rooms stand in a castle.** Outside lies the ward, never a lawn: packed earth, one paved way, `castleWall` with a `castleTower` on each corner and `castlePier`s beside every gap. Along the walls well, firewood, training dummies, stores.
- Each part is its own map with an exit to the next, joined in a `.bwa`.
- **A city gate:** outside at the top, city at the bottom, one road straight through. `castleWall` 150 wide on both sides, so its walk takes people and a `fieldBallista`; the gatehouse in `greatWalls`, 14 x 7 squares: a passage with walls 180 apart in the middle, guardroom and customs room beside it. `cityGateDoor` in a gap of 120 at the outer end, the portcullis 100 units behind it. Upstairs one winch room with the windlass over the portcullis, `murderHole`s over the passage, `arrowSlit`s outwards and a door to the walk at each end.
- Up to the wall: `stairRun` in stone along its inner face, turned a quarter, a slab as landing at its top. The walk is a room of its own on the upper floor, `"below":"ground"`: paint the same `castleWall` and `castleTower` lines there again, for they are its floor.
- **A castle played room by room is two maps** joined by a `.bwa`: gatehouse with its ward, and the keep with cellar and upper floor. The keep's front closes the ward; the way in is an exit.
- **A siege:** engines throw to the right in the artwork, so turn them by `Math.PI/2` to face down. The end of a lowered `siegeTower` bridge touches the outer edge of the wall. `wallBreach` lies in a gap of `castleWall`, a little narrower than the heap. Scorch marks are `spellScar`.

## Bastions
- A home base the players own; it gains rooms as they level. **From a campaign export**, read the entry under `bastions` and ignore the rest of the file unless the map needs it. Each entry of `facilities` is one room: `facilityKey` what it is, `size` how big, `notes` what is special about it (a garden with the note "Poison" grows poison plants). Two entries of the same key are two rooms. `walled:false` means no wall round the grounds. Orders, gold and hirelings are the DM's and never go on the map.
- **The rooms are ready made:** `bastion.mjs` lists all of them at the sizes the book gives; `bastion.mjs add <map-folder> <room> <size> <x> <y>` writes the furnished room with its door and prints the lines for floor and walls. `--turn` brings the door to another side, `--w` and `--h` fill a larger floor. A garden is `garden-decorative`, `-food`, `-herb` or `-poison`. After that change what the owner would have changed.
- Floor inside the walls: `cramped` 4 squares, `roomy` 16, `vast` 36. A little more is fine, less is not.
- Then what every house needs and nobody lists: an entrance hall, corridors that reach every room, bedrooms, a kitchen with a pantry, a privy and a bath. No room is reached only through a bedroom.
- Outside walls thick (`wallPath` in timber, `greatWalls` in stone), inner walls thin: `partitions` on the grid lines with `roomDoor`. A bedroom of 2 by 3 squares holds a `narrowBed` across its short end, a `wallDesk` and a `footLocker`; its door is in the middle of the long side.
- Write wall points as plain numbers, one straight run for each piece of inner wall, and put furniture in `room.json`. Then a wall or a bed can be moved later without redrawing the house. Leave free ground beside the house for the next room.

### Adding a room
- `bastion.mjs add` first (above). It names rooms, mostly the yard, that reach under the new one, and prints what is left of them.
- Make all changes first and run only `check-layout.mjs` (a second) between them. Build and test once at the end: the test asks for a look only at what changed.
- Copy the `.bwb` outside the repo first to compare `room.json` files and test an old save against the new build; open the map with `map.mjs open`.
- Never change `id`, `stateVersion`, or any existing room or object id, and never shift the map — old saves and notes break if coordinates or ids move.
- Attach the new room to free outside ground (turning a corridor end-window into a `roomDoor` that opens out of the room); move only yard props/trees in the way, keeping their ids.
- Update every outline consumer: `adventure.json` (`rooms`, `sky.indoors`, `sky.windows`, and `walls.js` `bounds` so new outer walls are not clipped), `ground.js` floor planks/stone, `walls.js` (`greatWalls`, `innerDoors`, `wins`), the connecting hall's removed window object, and `yard/room.json`'s `shape` rectangles.
- Verify with `check-layout.mjs`, import an old save into the new build (old doors, fog, lamps and notes must survive while the new room starts hidden), diff all other `room.json` files, inspect every sheet, and `map.mjs close`.

## The Astral Sea
- Violet and blue mist with silver veils and stars, never water: no ripples or shore. The `astral` liquid: `liquidGround` still, `liquidSurface('astral',...)` where it drifts.
- Land is a broken asteroid: one jagged edge, pushed outwards for two or three darker ledges. Drifting rocks of very different sizes, a few crystals.
- Plants are pink, magenta, violet and lilac, three hues or more: `tree` and `bush` take `color`, `flowers` `colors`, `meadow` `tone`, `dirtPath` `grass`.
- When a painter and a mask must agree on an outline, compute it from the point's number, never from `R()` or `rr()`.
