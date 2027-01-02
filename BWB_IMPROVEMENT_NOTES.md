# Improvements for BWB found while building Emerald Vale

For whoever maintains Beholden World Builder. These came up while its engine was read and rewritten for Emerald Vale's
[custom renderer](../src/engine/render/custom/). Nothing in BWB was changed. Line numbers are for commit `81e0e71` (0.9.1), under `.agents/skills/beholden-world-builder/engine/`.

"Seen in code" means the cause is plain from reading, but its cost in BWB was not measured.

## What was measured

Both reference commits were built outside BWB and scrolled without stopping across `walled-city` (80 x 60 cells, prepared tiles) at 12 cells a second,
in Chrome at about 1920 x 1080 on a Ryzen 9 5900X with a Radeon RX 6750 XT. Repeat with `npm run bench:bwb`.

| Version | Cells across | FPS | Gap p99 | Gaps over 50 ms | `frame()` p50 / p95 | Draw calls p50 |
|---|---:|---:|---:|---:|---:|---:|
| `0480f53` | 64 | 60.0 | 17.0 ms | 0 | 2.3 / 2.7 ms | 328 |
| `81e0e71` | 64 | 60.0 | 17.0 ms | 0 | 2.4 / 3.1 ms | 232 |
| `0480f53` | 24 | 60.0 | 17.0 ms | 0 | 1.7 / 2.0 ms | 187 |
| `81e0e71` | 24 | 60.0 | 17.0 ms | 0 | 1.6 / 1.9 ms | 48 |

- The hitches reported earlier **did not appear** in this test. It does not cover live-painted tiles, Firefox, the DM overview, spells, travel or a slower machine.
- Batching in 0.9.1 removes 29% to 74% of draw calls. Script time in `frame()` stayed the same on this machine, so a slower one is the place to look for the gain.

## Worth doing first

| What | Where | Why | Suggestion |
|---|---|---|---|
| Tiles wait for the view to stand still | `tiles.js:131-132`, `settle: 120` | Every view change restarts a 120 ms wait, and prepared tiles wait too although they only need decoding. While someone pans, nothing new arrives and the soft base map shows. Seen in code. | Keep the wait for live painting. Load prepared tiles at once, ordered by direction of travel, with a byte limit per frame. Emerald Vale's [planChunks](../src/engine/presentation/camera.ts) does this. On its 120 second trip every streamed page arrived before it was seen. |
| Shadow masks depend on the view | `sight.js:184-187`, key includes `VIEWR` | On tiled floors, scrolling redraws the mask of every shadow-casting light in every frame, although neither light nor wall moved. Seen in code. | Store distance by angle around each light, one row of a texture per light. It does not depend on the camera. See `shadow` in [shaders.ts](../src/engine/render/custom/shaders.ts) and [lights.ts](../src/engine/render/custom/lights.ts). WebGL 1 would need the distance packed into RGBA. |
| One wall or door refreshes all lights | `sight.js:187`, key includes `SIGHT.ver` | A door across the map invalidates every light. Seen in code. | Key each light by a hash of the segments within its own radius. |

## Smaller

| What | Where | Suggestion |
|---|---|---|
| Sprites are looked up before they are culled | `core.js:217-227`, `drawSceneLayer` calls `sceneSprite` for every item | Test the item's box against `VIEWR` first. |
| Visibility polygon tests every ray against every wall | `sight.js:28-32` | Drop walls beyond the light's radius first. The cost is rays times walls, and rays grow with walls. |
| The light cache key is built anew for each frame | `light.js:271`, used at `core.js:353` with the camera in it | While scrolling it never matches. Skip building it when the camera moved. |
| State is read back from the graphics driver | `batch.js:102`, also `sky.js:120` and `tiles.js:254` | `getParameter` and `isEnabled` can wait for the driver. Remember the current framebuffer, viewport and scissor in script. |
| Relief is worked out per pixel from several height reads | `light.js` | Derive the normal once when a page is uploaded, then read it once per pixel. See `relief` in the same shader file. |
| All lights are evaluated for every quad | `light.js:6`, `NL = 32` | List lights per screen tile, or light once per pixel after drawing. This matters mostly for overlapping art on weak graphics. |

## A Firefox trap

`texSubImage2D` with an `ImageBitmap` converts the **whole** bitmap in Firefox 162, even if only a strip of it is uploaded, and strips cut with `createImageBitmap` cost the same.
Measured for a 2048 x 2048 picture sent in 16 strips: 137 ms from the bitmap, 110 ms from cut bitmaps, 8 ms from a `Uint8Array`. Chrome took 7, 6 and 4 ms.

If BWB ever spreads uploads over several frames, it should read the pixels back in a worker and upload bytes, as in
[decode.worker.ts](../src/engine/assets/decode.worker.ts). Uploading a bitmap whole, in one call, is fine.

Also: after a lost WebGL context is restored, extension objects have to be requested again. In Chrome, polling `COMPLETION_STATUS_KHR` without doing so never finishes.
