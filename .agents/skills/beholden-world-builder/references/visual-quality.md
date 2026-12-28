# Visual quality checklist

Open `01-start.png` (full-map overview) and every `look-*.png` sheet beside `images/shadow-temple.png` (and any user reference image). Answer honestly, and fix every "no" you can before running `look.mjs --seen`.

**Stop & fix before `--seen`**
- [ ] Full-map overview (`01-start.png`) checked: terrain and forest fill to the edges with no large dead snow or grass voids.
- [ ] Reference fidelity: if a reference image was supplied, aspect ratio, terrain massing, density, and subject match it (no unasked-for camps or clutter).
- [ ] Placement hygiene: no non-vegetation prop sits inside a tree canopy, and no wall torch flame or brazier overlaps furniture or cloth.
- [ ] Outdoor concealment: no hard black rectangular fog box sits in the middle of an open outdoor map (use a terrain-matched illusion sprite + DM toggle instead).
- [ ] Exterior roofs & progression: closed enterable buildings have floor `roofs`, and hidden interiors or the far side of a closed gate stay concealed until entered.
- [ ] Starting-weather readability: roads, paths, and cliffs stay clearly legible under the map's starting weather (e.g. warm `TONE.earth` on Snow floors, height-lifted cliff rock).

**At a glance**
- [ ] The focal point is obvious within a second.
- [ ] It would look good on a TV at the end of a table, and could pass for a commissioned map.
- [ ] It does not look like the Shadow Temple or the Tidewell recoloured.
- [ ] Place and mood are clear with all text hidden.

**Light**
- [ ] Every square players can stand on is readable, including the centre and corners.
- [ ] Stone and wood edges catch the light; surfaces do not look flat.
- [ ] No large area is plain grey, lost in black or blown out to white.
- [ ] Flames and magic light the things around them.

**Craft**
- [ ] Ink outlines everywhere, with consistent weight.
- [ ] No hard edge where an effect stops, such as water at a doorway.
- [ ] Walls join properly at corners, and doorways line up with floors.
- [ ] Every entrance has at least 10 ft (120 units) of clear ground in front of it, 15 ft in a street or square. Measure to the edge of the prop, not its centre.
- [ ] Every road, lane and pier is open over its whole width: no stall, crate, lamp, plant, wall or roof stands on it.
- [ ] Nothing overlaps by accident: props on walls, levers on inlays, labels on torches.
- [ ] Objects are recognisable without labels, and sensibly sized against the grid.
- [ ] Neighbouring props differ in size, turn or colour.
- [ ] A few pieces, including the centrepiece, were painted for this dungeon only.

**Play**
- [ ] Interactive pieces stand out from scenery and respond to hover.
- [ ] Idle, mid-action, failure and solved screenshots clearly differ from each other.
- [ ] Failure is dramatic. Success changes the room.
- [ ] No web-page furniture on the map: no panels, form buttons or status bars.
- [ ] Clue text is easy to read and fits its frame.
- [ ] No damage, DCs, solution hints or state words on the player screen.

**DM window**
- [ ] Someone who forgot the solution can understand it in ten seconds.
- [ ] The current state is clear and correct, and every control is labelled in plain words.

**Common fixes:** raise `ambient` by .08, or add a wide faint light over the centre; enlarge the centrepiece; cut scenery near the puzzle; extend a mask to the whole floor; turn and rescale repeated props.
