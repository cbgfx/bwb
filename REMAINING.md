# Remaining BWB work: 0.9.0, dungeons

## 1. Dungeons and caves from a short plan (`dungeon.mjs`)

- [x] A plan (`dungeon.json`) names the levels, the rooms and what joins them. The tool lays out rooms and passages by itself; a room can also be pinned to a place.
- [x] Built levels (halls, crypts) with stone walls, doors and passages of whole squares.
- [x] Natural levels (caves) with irregular walls that block light and sight.
- [x] Mines (timber frames, rails) and sewers (a channel with walkways).
- [x] Loops and more than one way in; the tool warns when a dungeon is one long line.
- [x] Secret doors and secret passages that show nothing until the DM reveals them.
- [x] Traps set as working pieces, hidden until sprung or found.
- [x] Rooms furnished by purpose (tomb, shrine, guardroom, lair, store and so on), with doors and ways kept clear.
- [x] Several levels joined by stairs, and chasms that look down into the level below.
- [x] Its own test suite, a sample plan, and a section in `references/places.md`.
- [x] Proof: one finished dungeon of several levels in `dungeons/`.

## 2. Puzzles and traps

- [x] Build the sketches in `references/mechanics.md` as working examples to copy: weights and scales, sequences, plates and statues, pipes, danger by rounds, hidden traps, doubling damage.

## 3. Castles from a plan

- [x] `castle.mjs`: walls with walks, towers, gatehouse, ward with its buildings and roofs, keep. The walk looks down into the ward.

## 4. Steadier tests

- [x] `presentation-regression` and `rte-regression` failed only while the PC was busy. Find what they wait for, and wait for that instead of for time.

## 5. Loose ends

- [x] The guides name sample maps that no longer lie in the project (city, castle, Dalamere). Point them at fixtures instead.

## 6. At the end

- [x] First Neon test (Greyvein Mine): works, but it was a cellar with rails, built without the tool. The tool now does what Neon missed (dressed rooms in a mine, a hillside, a gallery), and its other ten remarks are fixed or in the guides.
- [x] Second Neon test (Greyvein Mine again): worse. Neon copied our sample mine, and the sample was dull. The sample is gone, copying is refused, mines are dug anew (caves, wandering tunnels, one track, ore, water), and its six remarks are fixed.
- [ ] Third Neon test, with another prompt: no help, a dungeon good enough for the table. Every fault becomes a check or a line in the guide.
- [ ] Try the finished dungeon on the table machine.
