# Large floors

How the engine keeps a floor bigger than one screen within a fixed memory budget (`engine/tiles.js`), and what it measured. For the rules that paint code must follow, see Large floors in `engine-api.md`.

## When a floor is tiled
(Zoomed in, every floor is drawn as described under The canvases below: only the part in the window, at the window's resolution.) A floor no larger in area than 1920 x 1080, and within the GPU's largest texture at 2 pixels per unit, is painted whole, exactly as before 0.1.8: one colour and one material texture of 3840 x 2160 (about 63 MiB), shown through a canvas the size of the floor that the page zooms and pans. Every earlier dungeon, the golden regression and the frozen releases are of this kind.

A larger floor would need more than that for each extra screen of map: a 64-chamber floor of 6720 x 3000 units would take 13440 x 6000 pixels per texture, 615 MiB for the pair, larger than many GPUs accept as one texture. Such a floor is tiled instead. There are no settings; the choice follows from the floor's size and `MAX_TEXTURE_SIZE`.

## How a tiled floor is drawn
- **The low-resolution map.** On loading the floor, its paint code runs once at the largest power of two pixels per unit (2, 1, 0.5 ...) that keeps the map within 2048 pixels across. This pass records the walls for sight and shadows, and notes where every `region()` leaves the random numbers. Its texture pair (at most 2048 x 2048, 32 MiB; 1680 x 750, under 10 MiB, for 64 chambers) is kept while the floor is shown. The fitted view and the DM's Entire Map draw from it, so neither needs any tile.
- **Tiles.** Closer in, the floor is drawn from tiles of 512 x 512 pixels at the power of two nearest the screen's pixels per unit, up to 2. A finished map stores one level, 1.5 (`TABLE_DETAIL`, for floors painted whole as well): all that a 1920-pixel screen showing 20 squares across can use, with over a third less memory in view than 2. Doors, furniture and roofs are pictures of their own and keep 2. A tile covers 256 units at full detail and is stored with a 16-pixel margin (544 x 544, 2.26 MiB for colour and material) so relief and blur match where tiles meet. It is painted with 128 units of ground around it, then cut down, so shadows blurred across its edge come out complete.
- **Kept tiles.** A finished tile is also encoded in the background as lossless images (WebP where the browser round-trips it exactly, else PNG) and kept in system memory, up to 128 MB, least recently used first out. That is about 400 tiles at 280-350 KB each, most of a 64-chamber floor at both levels. A tile freed from the GPU and needed again is decoded off the main thread and uploaded in a few milliseconds. The kept tiles stay across floor changes. The format is checked once per page by encoding and decoding a test image.
- **Painting.** Tiles in view are painted first, nearest the middle first, one per task so the page keeps responding; until a tile is ready the low-resolution map shows in its place. When all of the view is painted, the ring of tiles around it is painted ahead in spare moments. Nothing is painted while the view is moving, or for 120 ms after it stops, because one tile can take half a second on a slow machine and would make panning stutter.
- **Loading on the way.** Tiles that are stored (every tile of a finished map, and kept ones) do not wait for that. While the view moves they are loaded one at a time, no more than one a frame: first what is in view, then what the view reaches within 1.5 seconds at its present speed, in the order of arrival, then the rest of the ring (`tilesWanted`). The list never holds more than the budget.
- **Tile budget.** Tile textures may reach one and a half times what the window can need at once: the tiles across and down the canvas at √2 pixels of texture per canvas pixel, plus one. For a 1920 x 1080 canvas that is 42 tiles, 95 MiB. Past it, the least recently seen tiles are freed; tiles on screen never are. Painting ahead stops rather than push out anything on screen or next to it. This budget covers tile textures only; the other memory a tiled floor holds is listed below.
- **The canvases** fill the window but hold no more pixels than 1920 x 1080, as on a standard floor: on a 2560 x 1440 window they are 1920 x 1080 and the browser scales them up. Lighting, shadow masks, fog, sky, weather, the grid, effects and clicks all follow the view. The lit floor is cached as on standard floors, so a still view costs nothing; while panning, the view is shaded once per frame.

## What else a tiled floor holds
The tile budget is the only part that grows with travel. The rest is fixed for a floor and freed when the floor changes:
- the low-resolution texture pair (under 10 MiB at 64 chambers, at most 32 MiB);
- the lit-floor cache and the shadow, fog and sky masks, sized by the canvas (so at most 1920 x 1080), not the floor;
- the window-sized canvases and WebGL's own buffers;
- each room's sprites, which depend on what the rooms draw, not on the floor's size;
- the recorded walls and the `region()` record, a few numbers per wall and per region.
The benchmark measures the browser's whole GPU and process memory, not only tiles, so all of this is included in its figures.

## Hidden pages
While the player page is hidden no tile is painted. A hidden page asks for no frames, and the next frame once it is shown again asks for the tiles it lacks. The DM's Entire Map draws from the low-resolution map, so it never waits for tiles.

## Identical tiles
A tile is painted by running the same paint code again for just that piece, so it must come out exactly as the same ground does in any other piece:
- Rooms whose paint box misses a tile are skipped; each room reseeds before painting, so skipping one never changes another.
- Long loops wrap each piece in `region()`. When a tile skips a piece, the random numbers jump to where the recorded full pass left them, so everything after it is unchanged.
- Tiles paint on the processor (`willReadFrequently`). The GPU canvas blurs large shadows differently with the canvas's size, which left seams of up to 38/255. On the processor, with the 128-unit surround, a tile matches the same ground painted as one larger piece except for a few anti-aliased outline pixels (see Measurements: "Why a smaller surround is not exact").
- `tiles-regression.mjs` checks this on every run, together with repainting a tile twice.

## State is not graphics
Rooms keep their state in `ALL` as always. Every room's `update`, `lights` and `draw` run each frame whether or not any tile near it exists, the fog mask is drawn from room shapes, and doors and walls come from the recorded geometry. A tile can be freed and painted again at any moment without anything at the table changing.

## Lights
Only lights whose radius reaches the view are kept. If more than 32 still do (a fitted view of a large lit floor), the engine keeps those that reach revealed rooms, nearest the middle of the view. Each light has a shadow mask of its own, 512 x 512 in one channel of an atlas, that covers the square round the light and not the view (`occUpdate`). Scrolling therefore redraws none. A mask is painted again only when its light moves or outgrows it, or when a wall or door within its reach changes; a light with no wall in reach has none. They hold for the Entire Map too.

The floor is lit tile by tile, each with only the lights that reach it (`lightsNear`), because every pixel asks every light it is given.

Objects out of the picture are not described at all (`among` in `engine/env.js`), except changed ones, whose pictures are loaded when they are asked for.

## Measurements
**Scrolling, before and after the three changes above** (2027-01-01; finished maps at night, all rooms revealed, 12 squares a second, Ryzen 9 5900X and RX 6750 XT, 1920 x 1080). Chrome with its processor slowed four times; the table machine is still not measured.

| | Before | After |
|---|---|---|
| Harbour, 24 squares across: pictures with a detail tile missing | 100% | 9% (the first second, after a jump) |
| The same in Firefox, not slowed | 100% | 9% |
| Harbour, 24 across: script for one picture, median / 95% | 7.7 / 11.0 ms | 4.2 / 6.0 ms |
| Walled city, 64 across: script for one picture, median / 95% | 20.4 / 31.9 ms | 10.3 / 12.4 ms |
| Walled city, 64 across: pictures a second | 39 | 60 |
| Shadow masks redrawn for one picture | up to 32 | 0 |
| Lit floor on the graphics card, with / without light lists (city, 24 across) | 0.45 ms | 0.27 ms |

Tried and left out: the slope of the relief worked out once for each tile. It saved nothing that could be measured here and cost a fifth more tile memory. Asking the driver for its state (`getParameter`) takes 0.002 ms in both browsers. Time such shader variants in turn on one page: between two runs the card changes its speed, which looks like a gain.

Development machine: Windows 11, AMD Radeon RX 6750 XT, headless browsers, 1920 x 1080 window, 2026-12-15. The table machine (Intel HD Graphics 530, Linux, Firefox) is not yet measured.

**With reusable artwork** (`engine/reuse.js`, on by default on tiled floors). `scale-benchmark.mjs`; "fill" is the time from arriving somewhere at full detail until every tile in view is painted, which is what a DM waits for.

| | Chrome, 64 chambers | Firefox, 64 chambers | Chrome, woodland | Firefox, woodland |
|---|---|---|---|---|
| Ready after opening | 1.7 s | 4.1 s | 2.4 s | 4.5 s |
| Low-resolution map paint | 0.58 s | 0.82 s | 1.5 s | 1.5 s |
| One whole tile (paint, surround, blur, read out) at full detail | 60 ms | 91 ms | 129 ms | 87 ms |
| Fill one view at full detail (30-40 tiles) | 1.5-1.7 s | 3.6-4.7 s | 3.4-4.9 s | 3.1-4.3 s |
| Return to a visited view (kept tiles) | 0.29 s | 0.48 s | 0.35 s | 0.52 s |
| Reusable artwork made: variants, textures, memory, time | 127, 0, 16 MB, 0.25 s | same | 49, 2, 28 MB, 1.0 s | same |
| Browser GPU memory: start / peak / settled | 629 / 1130 / 800 MB | 140 / 287 / 287 MB | 145 / 226 / 223 MB | 82 / 269 / 269 MB |

**A finished city** (made by `city.mjs`, 7800 x 6000 units, 60 houses, 15 furnished buildings, about 60 lamps; 2026-12-29, same machine, 1920 x 1080, 34 squares across). The compiled file is what a table plays; `scale-benchmark.mjs --dungeon` paints everything live and says nothing about it.

| | Chrome | Firefox |
|---|---|---|
| Ready after opening | 1.8 s | 3.6 s |
| Fill one view | 0.5-0.8 s | 0.7-1.3 s |
| Frames, whole city / close up | 57 / 57 fps | 30-40 in the first 15 s / 57-63 fps |
| Engine's own work for one picture of the whole city | 5 ms | 9 ms (under snow, with ruins and an army: 15 ms) |
| Tiles held / file | 100 MB, at the budget | 9 MB |

Building it takes 4-5 minutes the first time and seconds afterwards.

Historical measurements for a privately imported floor (6720 x 8160 units, 35 areas, 11,361 outline points that block light). Use `--dungeon <local-folder>` to profile your own imported geometry.

| | Chrome | Firefox |
|---|---|---|
| Ready after opening / low-resolution map paint | 3.4 s / 0.99 s | 5.2 s / 1.27 s |
| One whole tile at full detail | 45 ms | 111 ms |
| Fill one view at full detail (30-35 tiles) / return to it | 1.5-1.9 s / 0.31 s | 4.9-6.0 s / 0.48 s |
| Reusable artwork | 111 variants and 2 textures, 48 MB | same |
| Browser GPU memory: start / peak / settled | 355 / 881 / 728 MB | 163 / 319 / 319 MB |

The same floors with every piece painted on every tile (`--painted`): 64 chambers in Chrome, 421-442 ms a tile and 12-14 s a view; the woodland in Chrome, 1,240 ms a tile, 7.1 s to open, and a six-place trip that did not finish in 120 s. The woodland is 7680 x 4320 units of meadow, leaf litter and about 1,300 trees, bushes, rocks and ferns (`scripts/fixtures/wild.mjs`). Chrome's GPU figure moves with painting rather than with what the page holds (see below); the page's own tile memory stayed at its 95 MB budget in every run.

Where the time went before: Firefox draws rotated images and large shadow blurs slowly, so reusable pieces are trimmed to their painted pixels, rock is mirrored rather than turned, and wall shadows are blurred at reduced resolution. Chrome draws from canvases created for reading back pixels about six times more slowly than from ordinary ones, so finished variants are copied into ordinary canvases. Kept tiles are still decoded losslessly; repainting a tile may differ from the first paint by at most 1/255, and neighbouring tiles by at most 6/255 on single seam pixels, which cannot be seen at the table.

**Before reusable artwork**, `scale-benchmark.mjs`, 64 chambers (6720 x 3000 units):

| | Chrome | Firefox |
|---|---|---|
| Ready after opening | 5.2 s | 7.0 s |
| Low-resolution map paint | 4.3 s | 3.9 s |
| One tile: paint / upload | 442 / 2 ms | 468 / 3 ms |
| Time to fill one view at full detail (30-35 tiles) | 12-14 s | 13-16 s |
| Share of that time spent painting | 97% | 97% |
| Tiles freed in a six-place trip / textures still alive | 148 / 0 | 148 / 0 |
| Tile memory at peak / budget | 95 / 95 MB | 95 / 95 MB |
| Browser GPU memory: start / peak / settled | 351 / 721 / 693 MB | 140 / 285 / 285 MB |
| Browser private memory: start / peak / settled | 955 / 1399 / 1406 MB | 1039 / 1279 / 1225 MB |

Memory levels off. In earlier six-cycle runs (travel, zoom, floor changes, Entire Map) GPU memory held at 816 MB (4 chambers, standard floor) and 693 MB (16 chambers) from the second cycle on.

**Where the memory goes (Chrome).** Tracking every WebGL texture and canvas in the page:
- The page's own textures are 88 MB on a standard floor (floor pair 63, lit-floor cache 16, shadow atlas 7, sprites 2) and at most 132 MB on a tiled floor (tiles 95, low-resolution pair 11, cache 16, atlas 7, sprites 2). Canvases add 28-39 MB.
- A blank page in the same headless Chrome takes 459 MB private and 46 MB GPU memory.
- The rest of Chrome's GPU figure is the browser's own and moves with painting, not with what the page holds: with the same 88 MB of page textures it read 716, 298 and 772 MB at different moments. It is highest just after a floor is painted on accelerated canvases.
- Firefox holds the same page in 285 MB of GPU memory.
- Room sprites are small (34 textures, 2 MB, for 16 chambers), so building them lazily would save little.

**Why tiles are slow.** Painting is nearly all of it. Measured with the canvas flushed after each step (Chrome defers 2D canvas work until the pixels are read, so unflushed timings put the cost in the wrong step): painting 405 ms, the relief blur 7 ms, reading the pixels 1 ms, upload 1-3 ms. Painting cost grows with the surround: 133 ms with none, 156 ms at 16 units, 216 ms at 48, 249 ms at 64, 412 ms at 128.

**Why a smaller surround is not exact.** In Chrome's software rasteriser, anti-aliased edges drawn inside an irregular clip (a room's outline) come out slightly differently depending on the canvas's extent. A stone alone, or inside a rectangular clip, is identical on any canvas; inside a room's clip, its outline pixels can differ. Over the opaque floor that shows as up to 15-28/255 on single outline pixels. It is not caused by shadows, the relief blur, `region()` skipping or the random sequence, all tested. The 128-unit surround does not remove it either (15 pixels over 3/255 in five tiles); a smaller one only leaves more such pixels (283 at 48 units).

**Revisiting.** With kept tiles, a return to a view of 24-30 tiles fills in 0.27 s (Chrome) and 0.41 s (Firefox) with nothing painted again. Lossless WebP round-trips colour and material exactly in both browsers, at 280-350 KB a tile against 2.26 MB raw; lossy WebP is off by up to 27/255 and is not used.