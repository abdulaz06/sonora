# 1.3: Oculus

> Resume rule: read this section, D121 and `git log styles-1.3`, continue from the first unchecked item. Everything in the hard rules of "1.3: Echo moves + styles" below holds. Oculus replaces Monolith. Don't touch Echo, Cosmos or Meadow; Mac work is paused. Two stops: the plan, and the review. Review renders use the real songs in `local-media/songs/` (never committed); gates use the generated tracks.

**Now (2026-12-26): round 7 is done and waits for Abdul's verdict** on Ferro, Fibre, Oculus and the new Obsidian: review page `verify/review-1.3-oculus/index.html` (local), party build `local-media/preview/sonora-1.3-preview.exe`. His notes and answers, what was built and the results are under "Round 7" below. Nothing goes to `main` before he signs off. (Round 6: "Round 6" below, D127-D137.)

**Summary:**
- **Six rooms, all built:** Oculus, Cross, Baths, Atrium, Portals, Stair. Monolith is deleted; a saved Monolith opens Oculus.
- **The picture:** real light, traced ahead of time and stored (2.56 MB), one live sun with soft shadows, beams only where light comes in, water as an exact mirror. Nothing clips in any frame measured.
- **The music (round 2):** one job per sound. Kick: a wave on the water and a pulse of light that travels. Snare: the slit drawn in a stroke. Hats: a patter. Bass: the water trembles. Melody: the beam sways and widens, the ripple light climbs. Soft notes: a drip through the beam. Build: the light closes, the slit fills. Drop: wide open, a great wave, rain in the light. One thing of its own per room. No camera move on a kick.
- **Everywhere:** menu card, scene strip, Set Mode, controller, Export and studio (9:16), `/live`. Hidden in production (`RELEASED_13`).
- **Gates:** all pass, table below. Medium costs 1.6 to 1.7 ms at 1080p (limit 2.0) and 2.0 to 2.2 ms at 2560x1600 (limit 2.5); High 2.3 to 3.5 ms and 3.4 to 5.4 ms; Low 1.2 to 1.4 ms and 1.4 to 1.7 ms.
- **Open:** camera pace (holds of 10 to 28 s), Atrium is the softest room, Medium draws at most a 1080p-sized picture, Export can't pin one room (done in round 6, D135).

### Round 7: Ferro, Fibre and Oculus, taken much further (2026-12-26, overnight)
**Abdul's notes.** Ferro: likes the idea, movement and scenes; the hall looks basic and cheap, the metal glossy and cheap up close, the lamps' reflections wrong at some angles (smears on the flat lake, hard stripes on the spikes). Fibre: further back as a rule, from any side; fast drone moves on hits, dives through that the fibres make way for; never long up close; sharper up close. Oculus: much darker, with a slider and a good default; every pool endless; the show not on vocals, only when there is a beat; the water must react and look real.

**His answers.** Ferro: dark steel rotunda with lights deep between the ribs, the rings above a massive hanging machine, far bigger; satin dark steel by default. Fibre: full dives on drops, short swoops on the biggest hits and new phrases, wide otherwise; many more, much thinner glowing threads. Oculus: very dark; one slow glow on vocals; the water a still mirror that a strong kick moves and a drop heaves, no "sloppy ring" from the middle. Quality: High may cost up to about 14 ms, a new Ultra on top; making Medium and Low faster matters more. Three metal scans approved (ambientCG, CC0). Extra time: polish these three, then my choice. A brief for an obsidian and liquid metal sculpture came with it as ideas only (`local-media/briefs/`, local).

**Checklist**
- [x] Oculus's water worked out anew: real wave physics, a mirror at rest, waves from the walls (D139)
- [x] Oculus: Darkness slider, 70% by default (D140)
- [x] Oculus: the show follows real drums; one slow glow under a voice; builds without drums gather light instead of flickering (D141)
- [x] Oculus: every pool bottomless
- [x] Ferro: a steel rotunda, a hanging magnet, satin metal that mirrors the hall, seven cameras (D142)
- [x] Fibre: wide from every side, dives through on a drop, swoops on big hits, fine bent threads that shine like hair (D143)
- [x] Ultra quality; Medium and Low faster (D138)
- [x] Extra, my own choice: Obsidian, a new style (D144)
- [x] Every test and gate, controller, other styles unchanged (two honest misses: the drum and Atrium at other frame rates, below)
- [x] Review page (`verify/review-1.3-oculus/index.html`, local), party build, menu pictures
- [x] Extras: Obsidian, Ferro's lake from above, the flights' bare walls
- [ ] Abdul's verdict: Ferro's hall and metal, Fibre's distance and dives, Oculus's Darkness default, Obsidian yes or no

**Before (1280x720, High):** mean brightness / share of the picture near black, at 41 s and 75 s of a real song: drum .134/26% and .238/1%, Cross .159/6 and .326/0, Baths .202/14 and .240/23, Atrium .206/21 and .218/18, Portals .238/16 and .312/12, Stair .188/14 and .406/0. **After:** drum .078/67 and .180/27, Cross .114/34 and .191/13, Baths .125/52 and .147/34, Atrium .118/54 and .155/52, Portals .151/44 and .262/18, Stair .148/42 and .156/17.

**The show over seven real songs (198 s each):** jumps of light a second in parts without drums: up to 10.2 before, nearly all of it in "builds" that were only a voice or a pad rising; now 0 in every vocal part, up to 1.7 where claps or hats roll.

**Cost of Oculus now (1080p, Low / Medium / High):** Baths 2.11 / 3.17 / 4.34 ms, Atrium 2.00 / 2.99 / 4.77, Portals 2.11 / 3.94 / 6.43, Stair 1.95 / 2.60 / 4.49 (round 6: 1.88 / 3.05 / 4.80, 1.55 / 2.71 / 5.14, 2.04 / 3.69 / 6.17, 1.70 / 2.48 / 4.53).

**Cost of Ferro now (1080p, Low / Medium / High):** 2.5 / 3.8 / 7.2 ms (before: 2.4 / 3.8 / 8.1). Low over the spikes, the dearest camera: 2.7 / 4.5 / 7.7. **Gates:** every kick seen (100%, was 96), 84 ms late at most (was 112), flicker passes, the same at 60, 120 and 165 fps (165 failed before).

**Gates, round 7** (house-124 for kicks, dense-128 for flicker; every flicker test passes):

| | Kicks seen | Late, ms | Swings a second |
|---|---|---|---|
| Oculus | 83% (every one somewhere in the picture) | 81 | .58 |
| Cross | 96% | 93 | .92 |
| Baths | 96% | 83 | .92 |
| Atrium | 96% | 91 | .83 |
| Portals | 96% | 78 | .83 |
| Stair | 87% | 61 | 1.00 |
| Ferro | 96% | 86 | 2.33 |
| Fibre | 96% | 64 | .42 |
| Obsidian | 100% | 74 | 2.08 |

**Fibre at other frame rates:** failed at 165 fps (its flash jumped in one frame), so the flash now rises over 16 ms; passes at 60, 120 and 165.

**Obsidian, found and fixed while checking:** ripples all over a face made a zebra of it (now a few together, then none); a lamp mirrored in the far floor ended in a hard line; the burst's flash jumped by .145 to .174 of full brightness in 1/60 s on house-124, which the flicker gate (dense-128, no burst) never saw, so it now swells over a tenth of a second. The flicker gate runs on both tracks for this style.
**Obsidian went black for single frames** (41 times in house-124 at 60 fps), and the kick and flicker gates passed. Only the frame-rate sweep of the whole style showed it, as a step at one rate and not the others. Cause: on a sliver of a face, seen edge on, the card reads a value from outside the triangle; the depth under the skin came out far below zero, `exp()` of it was infinite, and the bloom spread that one pixel over the picture. Fixed by a clamp. New gate, `scripts/blinks.mjs`: whole tracks, every frame, flags any frame far darker than both its neighbours.
**The palette test said PASS for styles it did not know.** `palette-matrix.mjs` has its own list, without Ferro, Fibre and Obsidian; an unknown name ran nothing and passed. They are on it now, and an unknown name or an empty run fails. It also kept old results under the same name and reported those after the code had changed; a plain run now always tests again (`--resume` for one that was stopped). Oculus was not caught by either: its gate script deletes the old results first. Run for real: all nine palettes pass in all three (largest one-frame step: Obsidian .088, Ferro .073, Fibre .087; limit .12).
**Obsidian's clear glasses burnt out:** the real palette test, now run on every glass and metal (`--options`), failed Smoke in 5 of 9 palettes and Coloured in 7 of 9: up to 9.4% of the picture pure white at the burst (limit 6%). The black glass passed, but the same moment showed a white disc and a flat wash of colour in it too. Fixed for all four: the mist has a ceiling, the eye closes a little close to the heart, and clear glass holds the lamps behind it back. Worst now 3.3%, all nine palettes in all four glasses pass. In the same pictures the heart's shadow showed its own pixels as scales on faces the light grazes; each look now stands off its face and is taken five times. Graphics time unchanged, the clear glasses cost what the black one does. Ferro's Black, Chrome and Tinted pass in all nine palettes.
**Other styles unchanged:** 23 looks of the shipped styles, Cosmos and Meadow, two seconds each round the drop, against the commit before this round (1d6511b): the same to the last bit, or no further apart (1/255) than that commit is from itself. The same comparison on Ferro, which did change, differs by 28/255 on average, so the test does see a difference.
**Oculus at other frame rates:** nothing blinks and the largest step hardly changes. Cross, Baths, Portals and Stair pass; the drum and Atrium fail on one line, kicks seen by brightness over the whole picture, by one kick in ten (80 / 90 / 90% and 100 / 100 / 90%), and every kick is seen somewhere in the picture at every rate. The drum's is known from round 6; Atrium's is new.
**Oculus, bare walls:** watching the clips showed the camera facing blank concrete at a room's end. New tool, `scripts/oculus/stares.mjs`: flies a made-up song through a room from many seeds, casts 91 rays a picture twice a second and finds the pictures that one flat face fills by half, or two (a corner) by 70%, with hardly anything else in them. Share of the time, before and now: Baths 7.6% → 2.1% (once 8.5 s, now 5 s at most), Stair about 6% → 1.9%; Cross .5%, Portals .9%, the drum and Atrium 0. Baths looks further round its next corner; after a drop's run down the middle it now climbs beside a tower and turns round above them all, looking down, instead of facing the end wall. Stair turns where the wall slots go by, not at the water or on the landing.
A low move that began above the towers of Baths could cut across a tower's edge (.12 m from it, one flight in ten); it goes out over a channel first now. `fly.mjs --seeds 40`: never nearer than .71 m to a wall in any room; speed and turning as before.
**Ferro's lake mirrored itself:** from above it was a wide blue smear with a ragged edge, one of the smears of Abdul's note. In the mirrored picture the lake's own flat skin lay in front of the hall. Cut out, and from above the lake is sharper: the magnet's three rings are now fine lines in it, bent round every spike. Low has no mirrored picture; its lake is held dark from above. All of Ferro's gates again: nine palettes in all four metals, both tracks, three frame rates and single black frames pass.
**Controller:** `scripts/controller-styles.mjs`, new: Cosmos in its three looks, Meadow, Oculus, Ferro, Fibre and Obsidian driven only from a gamepad: every scene shows its picture and can be picked, Stay and Auto, Still and Moving, every setting of the style, Ultra. 73 of 73 pass; `controller-check.mjs` passes too.
**The rest:** unit tests 261 of 261, types clean, parity, site check without errors or warnings, smoke test. `/live`: 480 of 483; the three were one check in each audio source, the number of styles in the menu, which Obsidian made thirteen. The test expects that now: 483 of 483.
**Graphics time (1080p, Low / Medium / High / Ultra, ms, `gpu-profile.mjs`):** Obsidian's burst .7 / 1.9 / 4.5 / 6.9, Ferro's dearest camera 1.3 / 2.7 / 5.4 / 9.6, Fibre 1.0 / 2.0 / 6.1 / 10.9, Oculus 1.1 / 1.6 / 3.1 / 10.4, Cross 1.4 / 2.3 / 5.2 / 9.7, Baths 1.2 / 1.8 / 5.3 / 8.3, Atrium 1.1 / 1.5 / 5.1 / 8.4, Portals 1.3 / 2.3 / 6.1 / 9.5, Stair 1.1 / 1.8 / 4.6 / 6.5.
**Party build:** `local-media/preview/sonora-1.3-preview.exe`, 174 MB. Started for real with a webview folder of its own: 13 styles in the menu, each 1.3 style opens and runs at the screen's 165 Hz without an error, Oculus gives its notice first. Not tried with music playing through the computer, on a second screen or with a gamepad in hand.
**Tools:** `dt-sweep` renders its frame rates side by side, each in a page of its own. Against the old one-after-another run: 4,045 of 4,140 frames are the same to the last bit, the rest differ by 1/255 at most, on .03% of the picture at most. `ink-metrics.py pop` uses four processes (same numbers to the last digit).

### Why Monolith missed, and what that rules out
- **1 (D115), a canyon of plain cubes:** no scale, no light source, flat fog. **2 (D119), a falling shaft of kitbashed parts:** endless detail and no place; you were nowhere. **3 (D120), a lattice of shafts:** the same hole at every scale, no floor, no up, light from strips. Each was a structure you flew through; none was a room you stood in.
- So: a closed room, a floor, a horizon at eye height, one opening, one light. Nothing endless, nothing floating.

### The plan (Stop 1)
- **Concept:** six rooms, each one idea of light. You stand in them. Everything is walls, steps, doors and water; 88 steps, 2.35 m doors and 0.17 m risers give the size away.
- **Rooms:** Oculus (a drum, a stepped dome, one round opening; the hero), Cross (an end wall of four slabs that don't touch), Baths (stone blocks in water, a blade of light down each), Atrium (a long terraced hall; one roof cut whose light the water throws up a sheer wall), and two of my own: Portals (five half-round arches in water that makes them full circles; the first stays black) and Stair (88 steps up to one tall door of light). All six pass the one-second test at 160 px and in 9:16.
- **Geometry:** closed meshes built from boxes, turned profiles, arches and stairs (`scripts/oculus/geometry.mjs`), rasterised with 4x multisampling. Not ray-marched: marching a room, its reflection, its shadows and its haze is four marches a pixel, and Monolith's one march already cost 2.4 ms at Medium.
- **Bounce light:** traced ahead of time and stored as one number a point (sky and bounces apart, and the sun's bounce for a few sun positions, blended as it moves). The rooms are grey, so the light's colour stays live and can't stain the concrete. The spike bakes a value per vertex and is blotchy; the style gets light maps (traced offline, denoised, a few hundred KB a room).
- **Sun:** live, one shadow map a frame, edges as soft as a real sun makes them. The secondary cut is a second, small light through its own opening.
- **Haze:** each opening's beam is a prism along the sun, so its span on a ray is exact; a few shadow taps inside it cut out what stands in its way. Outside a beam nothing is added.
- **Water:** the room drawn again from below at the same view (exact reflections, beams too), Fresnel, a millimetre of ripple; caustics from the same ripples, only where the mirrored sun leaves a lit part of the pool. All six rooms have it; none needs the wet-concrete fallback so far.
- **Finish:** the style's own film curve (toe, tight shoulder), written display-referred with the app's tonemap off: the app's ACES curve takes display-referred light and crushed the shadows. View-camera lens (shift, not tilt), so verticals stay vertical.
- **Stays from Monolith:** the scanned concrete and `build-monolith-tex.py` (renamed), Palette strength, scenes and thumbnails, the director, the ANGLE shader rules. **Goes:** the lattice, march, rails, strips, fog, motion blur, and the style with its scripts.
- [x] Blockouts: `node scripts/oculus/blockout.mjs` (path traced: grey concrete, real light), graded by `scripts/oculus/develop.py`
- [x] Real-time spike of all six rooms (`node scripts/oculus/spike/run.mjs --shots --cost`): the technique matches the blockouts. Cost on this PC with the app's bloom and grain (lean mesh, depth first, a stand-in light map): High 1.8–2.5 ms at 1080p, 2.9–3.6 at 2560x1600; Medium 1.1–1.4 / 1.7–2.1; Low 0.7–0.8 / 0.9–1.2; Stair is the dearest. Shaders compile in under 1 s. Not in it: the music analysis, the snare's second light, moving slabs
- Known at the plan: shadows in the Atrium, Cross and Stair stills are dark grey, not black (6–11% of the frame black, Oculus 29%, Baths 39%, Portals 51%); the build aims for a third of the frame or more in calm parts. The spike's bloom eats the corners of Stair's door
- [x] Plan page (`node scripts/oculus/plan-page.mjs`), decision D121, committed, pushed, stop

### Build (after the go, 2026-12-24: "Yes. Go.", all six rooms; D122)
- [x] Light maps: `node scripts/oculus/bake.mjs --spp 1300 --rays 900000 --out verify/oculus-build/final` (about 2 min a room on this GPU), then `scripts/oculus/pack.py --in …`. Sky, slit and the sun at four places; 2.56 MB for all six rooms, in `src/assets/oculus/`. The unit test fails if a room changes without a new bake. **Don't edit `oculus-rooms.ts` or the tracer while a bake runs** (the page reloads and the bake is lost)
- [x] Style `oculus` (`src/styles/proto13/oculus*.ts`): rooms, sun, slit, beams, water, finish; three quality tiers
- [x] 23 shots on the director at eye height, wide and tall; walks where the way is clear, darkness otherwise (`scripts/oculus/clear.mjs`: never under 0.54 m from a wall); scenes API, live thumbnails, Auto between rooms
- [x] Music: calm, build (shut in 2 s, held until the drop), kick (40 ms up), snare through the slit and the flash guard, bass swell, drop; rings at least 1.6 s apart (up to 4.6 s in busy or quiet music), at most three alive
- [x] Palette strength (default 35%); palettes, album colours, custom hue: light only
- [x] Monolith deleted; a saved Monolith opens Oculus (test in `settings.test.ts`)
- [x] Catalog, (i) card, media, Set Mode piece and controller entry, 9:16
- [x] Self-critique (`scripts/oculus/critique.mjs`: two songs, both formats, one second at each of five moments), polish below
- [x] Gates below
- [x] Review page: `scripts/review-13o.sh`, `scripts/gates-13o.sh`, then `node scripts/review-13o.mjs` → `verify/review-1.3-oculus/index.html` (local)

### Critique and polish
The words room by room are in `scripts/review-13o-notes.mjs` (the review page shows them with the numbers). What changed because of it:
- **Sparkle:** pores on walls facing away from the light lit up (worst in Baths). A fault in how relief met bounced light, fixed for all rooms.
- **The drop revealed nothing:** the build detector lets go a second or two before most drops, so the slab was already opening. It now holds shut for 2.6 s after a build ends.
- **Too dark to read in calm and build** once that worked: a slow eye adaptation opens the exposure by up to 0.42 stops when the room is shut, and closes it again over a second after a drop.
- **Kicks lost in busy bars** (Oculus 78%, Cross 83% seen): bass hits between the kicks kept the light up. Hits are now weighed against the strongest recent one and clear faster: 100% in all six.
- **Cameras through walls:** the shared orbit blend is wrong for a closed room; walks and darkness instead.
- **Thin bright lines at joints in Atrium**, dotted soft shadow edges at High, dotted caustics on ceilings: fixed (D122).
- **Atrium too grey, Stair milky on "Climbing", Portals too bright on a drop:** less haze, a harder toe, a weaker sun.
- **Low was barely lighter than Medium:** it now draws at three quarters of the size.
- **Medium was over budget** once the edges were soft (Stair 2.4 ms at 1080p, 3.0 at 2560x1600): a depth-only shader with nothing to discard, the concrete's mean read once instead of three times a pixel, four looks instead of nine when the beams are scaled up, a smaller shadow map and a cap at 1080p's pixel count. No visible change at 1080p.
- **Saw teeth on Portals' light edge in calm parts** (found in the live app): the shadow map now lies along the opening's own edges (D122).
- **Silence was nearly black** in the live app: the room now dims to 60%.
- **The big drop shot cut the top off the opening:** a slightly wider lens; the whole circle is in frame, wide and tall.
- **Export and the studio had no 1.3 style:** Oculus is in their list wherever 1.3 shows.

### Round 2: how it answers the music (2026-12-24)
Abdul: "all the visuals and looks are amazing in every room", but "it's only the flashing light, along with a camera hit, and the camera hit sometimes makes it look cheaper". Wanted: different reactions for different hits, for slow parts and for drops, smooth and not too much. His answers to the questions are in D123.
- [x] Water simulated (waves go round the blocks, not through them), travelling light, melody / single notes / four voices, rain and drips lit by the sun's shadow map, slabs that follow the voices
- [x] Camera: no punch on a kick; a drop's push at 0.6 and without the roll. The whole-room swell on a kick is a third of round 1's
- [x] Tuned on Silver Bullet, Bicycle Ride and the calm pad, wide and tall. Found and fixed on the way:
  - Quiet parts after a loud one stood still for five seconds: the voices were measured against the loud part. They now find their new middle in about a second.
  - Drips fell where the light was expected, often beside the thin blade in Cross: now under an open beam that is in view.
  - Rain was short white dashes, all alike: now long, thin, mostly faint.
  - Portals' arches waited 0.2 s after a drop; the first now opens on it.
  - Portals' pulse was a shade of grey: the arches rest darker in a groove. In the drum most niches glowed at once and the beam did nothing: a tighter run, and a swell that falls down the shaft.
  - Portals got darker on a kick (about 7% in loud parts): the pulse set off before the first arch and took 90 ms to reach it, while the last one was still fading there. The refresh rate gate failed on this room and led to it. The pulse now starts on that arch, half as strong: about +33% over the whole picture, at 60, 120 and 165 fps alike. The other five rooms were checked for the same fault: all rise.
  - Baths jumped by half on every kick, more than round 1's flash, because the shared pulse meets a very dark room there: its pulse is now under half as strong (about +33%).
  - Old fault: with no water in view the mirror pass still ran, with an invalid clip box. It is skipped now.
- [x] Tests: the melody, notes and voices; no slab position uncovers a gap (checked that it catches one)

### Round 3: a camera that flies, and the look close up (2026-12-24)
Abdul on round 2: "a very good concept", wants "synced camera movement ... using more of the world space", paced by the track with "cool moves on drops", and textures, lighting and water at the highest quality free assets allow. My own look at 1080p crops agreed: ripple light on walls is blotches, the water has no depth, sunlight edges are jagged, rain is identical needles, one 1024 scan nearly everywhere with razor-sharp corners, Baths 44-80% nearly black; 23 cameras at 0.1-0.5 m/s, one leaving the ground.

His answers:
- Camera: one continuous flight, no cuts. Drop: sweeping, with weight, leaning a little into turns. Speed follows the energy; a gentle glide on each beat (no shake, no zoom); new moves start on a phrase. Rooms change through a dark doorway.
- New elements: mist inside the beams, bars of light and shadow, lines of light under the water. Not: water down the walls, a figure.
- Materials: whatever looks best. Dark, but always readable. Scale from architecture only.
- Limits: High about 10 ms at 1080p, Medium about 2.5 ms; up to about 40 MB of CC0 scans, listed for his OK first.
- Order: the Oculus room to final quality, he judges it, then the other five.

- [x] Materials listed and approved ("Yes, all three"): ambientCG Concrete 044 A (walls), 042 A (dome), 033 (pool, steps), 4K, CC0; 9.7 MB in the app at 2048 (`scripts/build-oculus-tex.py boards cast damp`)
- [x] Camera flight in Oculus (`oculus-flight.ts`; `node scripts/oculus/fly.mjs` measures it; two niches are real passages)
- [x] Water: depth, floor, true ripple light, wet edges, splashes
- [x] Light edges, concrete, corners, dark areas (the end of a build was 91% near black; now 30 to 72%, with the walls readable)
- [x] Mist, light bars, light under the water; a film shutter on the camera's own movement
- [x] Tuned on real songs, gates, review page (`scripts/oculus/review-r3.sh`, `review-r3.mjs`): **stopped for his verdict on the Oculus room**
- [ ] After his yes: the other five rooms the same way, their scans listed for his OK first (at most about 40 MB in all)

Results (Oculus room only; the others are unchanged, compared with 97ed7fd frame by frame, no further apart than that version is from itself):
- Kicks seen 23 of 23, rise 11.5% over the whole picture; flicker 0.08 swings a second, largest one-frame step 0.052, nothing blown out; every palette passes.
- One frame at 1080p: Low 1.6, Medium 2.2, High 3.9 ms; at 2560x1600: 2.2, 2.8, 6.3 ms. High is about 10% dearer than round 2, side by side.
- Flight: never closer than 0.70 m to a wall; median 3.0 m/s, top 11.3; turns at most 44 degrees a second; the beam is in the picture 95% of the time; 60 and 144 fps at most 0.12 m apart.

### Round 4: no lines in the water, a bottomless pool, a light show (2026-12-25)
Abdul on round 3: the lines in the water ruin "the dark vibe" ("tacky"): out. The pool looks shallow: much deeper. The camera's swell on each beat may read as lag: out. The wall lights are "really cool", but always run in the same order; they should be "more flashy and flickery, like a trippy techno light show at a DJ set, have no mercy".

His answers:
- Strobe: fast single lights, the whole picture never over 3 flashes a second; plus a **full strobe switch**, off by default, with a clear warning.
- In the show: the 16 wall lights, **a thin beam up from each**, the big light from above (chopped by the blades), the slit. Not: lasers.
- When: builds up with the song (quiet: a few slow lights; groove: patterns; build: faster and faster rolls; drop: everything).
- Colour: cold white, with palette hits on snares and drops.
- Pool: bottomless. Black, still; the beam fades out going down; no floor to be seen.
- Camera: speed follows the song's energy only, over seconds; the rest of the flight "good as it is".
- Bass: the glow of the wall lights and the trembling surface; nothing new in the water.

- Added by Abdul while the work was under way (with a picture of the slit): the rays are nice, but **the sources should look better**: what is past the hole on top, and what is behind the slit.

- [x] Lines and beat swell out (speed follows the loudness over about 2.4 s; a test holds that no beat shows in it)
- [x] Bottomless pool (seen in the finished clip: where the great beam met the water it still made a glaring patch of blue and white threads; now a dim shaft that sinks and is gone)
- [x] Both light sources: a sky with moving cloud, blades and ring past the opening; a concrete well with slabs and a tube of light behind the slit
- [x] Light show, beams, strobe switch with its warning (settings and controller share it; tried in the app's settings in a browser: Escape and "Keep it off" leave it off, a yes is saved; the controller window needs the desktop app and was not tried)
- [x] Tuned on real songs, gates, review page (`scripts/oculus/review-r4.sh`, `review-r4.mjs`): **stopped for his verdict on the Oculus room**
- [ ] After his yes: the other five rooms, their scans listed for his OK first. Re-record the menu picture and the palette thumbnails (they still show round 2) once the rooms are final
- [x] Asked: the default show passes our whole-picture limit but not WCAG's limit by area (D125). His answer (round 5): a short notice the first time Oculus opens, with a button for a calmer version; the full show stays the default. The README and the engineering page speak of WCAG 2.3.1; they must not cover Oculus as they stand.

Results (Oculus room only; the other five rooms, Cosmos, Meadow, Ink, Silk and Warp compared with e4dfaf8 frame by frame: no further apart than that version is from itself):
- Kicks seen 23 of 23, rise 21.4% over the whole picture, lag 71 ms; flicker 0.42 swings a second, largest one-frame step 0.081, nothing blown out; every palette passes; 120 and 165 fps pass against 60 over 12 s (over the old 6 s, 165 failed on the number of brightness swings; the window was too short to count them, D125).
- One frame at 1080p: Low 1.9, Medium 2.6, High 4.5 ms; at 2560x1600: Low 2.3, Medium 3.2, High 7.2 ms. Medium is just over the "about 2.5" he gave. In turn with round 3 on the same day: Medium 2.41 → 2.61, High 4.18 → 4.46 (the card read about 10% slower than on the day before).
- Flashes as WCAG 2.3.1 counts them, wildest five seconds of three songs: whole picture at most 1.0 a second; by area 13 to 26% of the picture over 3 a second. See the open question.
- Found by the refresh rate gate: one sequence of random numbers for everything dealt another show at another frame rate, and the show's beat clock never lined up with the song's. Both fixed, both tested; the kick's lag went from 81 to 70 ms. It also showed that the picture could get darker on a kick after a drop: patterns now play hardest on the beat.
- Found by looking at the finished clip at full size: the glaring patch on the water, and a flat white disc of sun on the walk at the drop (highlights are eased in now, not cut off).
- 138 unit tests, 1 to do (the flash guard's gap, D125), parity, site check, camera clearance, smoke.

### Round 5: no lamps, no beams; the show in the pockets (2026-12-25)
Abdul on round 4: "I don't like the lamps in the floor or their beams of light, I think it's doing too much, it was cooler when it was just the light from the pockets." Take them out, and make the show from the pockets better.

His answers:
- What the light does in a pocket: unsure from words alone. "I'd like to see all and choose": whole pocket at once, light that moves, light from the sides, outlines.
- Spill: on the floor and in the water's mirror. Nothing in the air.
- After a drop: big and clear. As fast and flickery as before, one idea at a time.
- Safety: a notice the first time Oculus opens, with a button for a calmer version.

- [x] Lamps, beams and the spots on the dome out
- [x] Pockets lit by hidden lines of light at foot, head and sides; the light falls out on the walk and shows in the water (D126)
- [x] Ten plays (what the light does inside a pocket) on top of the patterns; five versions, `oculusPockets=block|move|sides|lines` or none for all
- [x] The calmer show (`Show.gentle`), tested; not reachable in the app yet
- [x] Tuned on real songs, gates, page with a live switch between the versions (`scripts/oculus/review-r5.sh`, `review-r5.mjs`): **stopped for his choice**
- [x] His choice (2026-12-25): "5. everything is good". The query is gone; the notice on first open is in (D127)
- [x] The other five rooms: round 6

Results (the version with everything, the default until he picks; Oculus room only):
- Kicks seen 23 of 23 somewhere in the picture, 20 of 23 over the whole of it; rise 16.7% (21.4% with the lamps: the light covers less of the picture now), lag 85 ms (71). Flicker 0.33 swings a second (0.42), largest one-frame step 0.063 (0.081), nothing blown out; every palette passes. 120 and 165 fps pass against 60 (0.42 to 0.50 swings a second).
- Kicks per version at 60 / 165 fps, median change over the drop (`rate.mjs`, 12 s): whole pocket 16 / 19%, moving 15 / 22, sides 20 / 20, outlines 14 / 18, everything 18 / 19.
- One frame at 1080p: Low 1.8, Medium 2.6, High 4.4 ms; at 2560x1600: Low 2.2, Medium 3.1, High 7.0 ms. Medium is still just over the "about 2.5" he gave: the pockets' lights cost nearly what the beams did.
- Flashes by area (WCAG 2.3.1, five seconds each): 9% of the picture over 3 a second in the seconds after a drop and in a dense song (35% of the worst third), 25% (65%) in the wildest pattern. Whole picture at most 0.5 a second. Round 4 had 13 to 26%. Still not a pass by area, so the notice stays needed.
- Found on the way: with each pocket starting its flicker anywhere, all sixteen could go dark together (the whole ring blinked up to 11 times a second in some patterns); neighbours take turns now, up to 6 in the worst. A test holds it for the show as a whole.
- The other five rooms against e4dfaf8, frame by frame: no further apart than that version is from itself (Atrium and Portals run three more times to be sure).
- 140 unit tests, 1 to do (the flash guard's gap, D125), parity, site check, camera clearance, smoke.

### Round 6: all six rooms, a still camera, everything from the controller (2026-12-25, overnight)
Abdul: "I think 5. everything is good ... you can proceed with all other rooms, don't have to stop until done with all." Then: the main beam teleports when a hit moves it and looks solid; and before 1.3 he may show the app at parties, so every new setting must be reachable from the controller, and every style that flies by itself needs a view that sits still. "Don't end this run until you're fully done and satisfied with all rooms and Oculus in general."

His answers (don't ask again): the five scans may be downloaded; rooms may change shape ("free hand"); all shows as wild, each its own way; light ideas "go, but bolder"; light colour as three options, in the app; Auto may change rooms mid-song only in quiet times and never at the cost of a build or a drop. If time is left: old faults, Ferro, Fibre, or a style of my own.

- [x] Main beam: one soft window that opens, narrows and glides on springs (D127)
- [x] Notice before the lights, Calmer lights, Show lights White / Mood / Palette (D127)
- [x] Still for Oculus, Nebula, Horizon, Meadow; scenes and every option on the controller (D128)
- [x] Shared engine for halls, Cross, Baths, Atrium, Portals, Stair with a flight and a show each (D129)
- [x] The old way of drawing taken out (fixed cameras, one flat scan, two scans of 4.5 MB)
- [x] Auto changes rooms through the door as a loud part ends (D130)
- [x] The flash guard counts fast strobes (it used to take one for a single flash: the gap noted in D125)
- [x] The site's test knows eleven styles and answers Oculus's notice; `styles-*` branches are built and tested but never deployed
- [x] Lights on the beat at any screen speed: they were up to half a beat early at 120 and 165 frames a second (D131)
- [x] Medium lighter, beams without stripes (D131); calmer lights rest in every spot (D136)
- [x] Ferro rebuilt (D132), Fibre added (D134), both with free and still cameras and everything on the controller
- [x] With nothing playing, Ferro and Fibre went black: they glow and drift now
- [x] Export takes the room, scene and still camera from the app (D135)
- [x] Menu pictures and loops for Cosmos, Meadow, the new Oculus, Ferro, Fibre
- [x] A desktop build for showing 1.3 before the release (D133)

**Results.** `verify/gates-1.3/oculus/`, house-124 and dense-128, Medium. "Seen" counts kicks that move the whole picture; every kick (23 of 23) moves some part of it in all rooms.

| Room | Kicks seen, median rise | Lag | Flicker swings (≤ 2.5/s) | One-frame step (≤ 0.12) | Blown out | 60 / 120 / 165 fps |
|---|---|---|---|---|---|---|
| Oculus | 83%, 12.1% | 86 ms | 0.25 | 0.043 | 0.0% | fails on "seen": 88 / 94 / 96% over 24 s |
| Cross | 100%, 14.1% | 90 ms | 0.67 | 0.083 | 0.0% | pass |
| Baths | 74%, 10.1% | 82 ms | 0.42 | 0.059 | 0.0% | pass |
| Atrium | 96%, 12.9% | 91 ms | 0.67 | 0.049 | 0.0% | pass |
| Portals | 91%, 12.0% | 58 ms | 1.00 | 0.084 | 0.0% | pass |
| Stair | 74%, 12.5% | 59 ms | 0.83 | 0.086 | 0.0% | pass over 24 s (over 12 s: 83 against 91%) |

- "Seen" is lower than in round 1 on purpose: a pattern lights some places and leaves others dark, so a kick changes parts of the picture more than its average (D125). The soft kicks lie right at the 6% it takes to count, which is also why Oculus fails between frame rates: faster screens show slightly more kicks, never fewer. The gate is left as it is.
- Colour: 9 palettes in 6 rooms, all pass.
- Cost, ms at 1080p, Low / Medium / High: Oculus 1.60 / 2.36 / 4.08, Cross 1.74 / 2.71 / 5.43, Baths 1.88 / 3.05 / 4.80, Atrium 1.55 / 2.71 / 5.14, Portals 2.04 / 3.69 / 6.17, Stair 1.70 / 2.48 / 4.53, Ferro 2.37 / 3.82 / 8.05, Fibre 1.76 / 2.71 / 6.32. At 2560x1600: High 6.3 to 8.8, Medium 3.0 to 4.8 (Ferro 4.50 and 8.79, Fibre 2.98 and 7.34). High is inside the 10 ms aimed for everywhere; Medium is over its 2.5 ms in four rooms (Portals most), Ferro and Fibre. A frame at 165 a second has 6.
- Calmer lights: D136.
- Watching whole clips, one frame a second, found what the gates let through: Cross and Atrium too dark to read just before a drop, streaks of cloud under the horizon through the Stair's door, the Stair's camera turning past bare walls, Fibre going white at drops (D129, D134). Do this for every new style.
- The `site` workflow was red on every push of this round: the live test looked for the notice's buttons inside the dimmed background, and the dialog lies beside it in the page. It could never pass, on any machine. Fixed: 474 of 474 on the graphics card (all three sources). On GitHub the step right after it then ran out of time, and that one is its software graphics: the test now runs at Low and at a smaller size there (D137).
- Ferro: kicks seen 96%, rise 22.3%, lag 112 ms, flicker pass. Between frame rates over 24 s: 120 passes (85 against 85%), 165 fails on the count only (92 against 85%), every kick moves some part at every speed. Fibre: 100%, 17.6%, 33 ms, flicker pass, 120 and 165 pass. (It said "9 palettes pass" here: the palette test did not know this style, tested nothing and said PASS. Tested for real in round 7: they pass.)
- Stair after its flight changed: over 12 s one kick in ten short at 120 and 165 (80 against 90%), over 24 s both pass (94 against 90% at 120, 94 against 92% at 165).
- 26 looks of the other styles against the version before this round: unchanged (what differs is as small as the old version against itself).
- The full-room strobe (a setting, off by default) in the five new rooms: a whole bar of hard on and off after the drop, then one bar in four; nothing blown out, the dark frames really dark.
- The desktop build for showing 1.3 (`npm run app:preview`) was made and driven from its own controller window; what that found is D137.

**When 1.3 ships** (not before; the public texts describe 1.2.2 until then): README ("Every deliberate flash goes through a WCAG 2.3.1 limiter"), `site/src/pages/engineering.astro` (the flash guard's paragraph) and `site/src/pages/index.astro` ("a flash limiter") must say that Oculus flickers by default, warns first and has calmer lights.

### Gates
(Round 1; round 2's are under it.)
`scripts/gates-13o.sh` (three rooms at a time; `cost` alone). Logs in `verify/gates-1.3/oculus/`.

| Room | Kicks seen, median rise | Lag | Flicker swings (≤ 2.5/s) | One-frame step (≤ 0.12) | Blown out | 60 / 120 / 165 fps |
|---|---|---|---|---|---|---|
| Oculus | 100%, 20.9% | 63 ms | 0.42 | 0.034 | 0.0% | pass |
| Cross | 100%, 24.7% | 62 ms | 0.42 | 0.039 | 0.0% | pass |
| Baths | 100%, 24.6% | 54 ms | 0.33 | 0.020 | 0.0% | pass |
| Atrium | 100%, 28.7% | 63 ms | 0.50 | 0.039 | 0.0% | pass |
| Portals | 100%, 18.5% | 64 ms | 0.17 | 0.033 | 0.0% | pass |
| Stair | 100%, 24.6% | 62 ms | 0.33 | 0.039 | 0.0% | pass |

- Colour: 54 palette runs, 30 with album-style palettes, 36 with custom hues, all pass the flicker limits.

A frame of the whole app on this PC, ms (median of three):

| Room | Low 1080p | Medium 1080p (≤ 2.0) | High 1080p (≤ ~6) | Low 2560x1600 | Medium 2560x1600 (≤ 2.5) | High 2560x1600 |
|---|---|---|---|---|---|---|
| Oculus | 1.41 | 1.61 | 2.34 | 1.42 | 2.00 | 3.38 |
| Cross | 1.21 | 1.67 | 3.35 | 1.44 | 2.04 | 5.42 |
| Baths | 1.19 | 1.63 | 3.05 | 1.43 | 2.04 | 4.57 |
| Atrium | 1.17 | 1.68 | 2.98 | 1.60 | 2.05 | 4.18 |
| Portals | 1.35 | 1.72 | 3.48 | 1.47 | 2.14 | 5.29 |
| Stair | 1.21 | 1.69 | 3.02 | 1.69 | 2.21 | 4.52 |

- First frame after choosing the style (shaders compiled and linked, fresh browser): 87 ms.
- Code: types clean, 103 unit tests, DSP parity, site check, camera clearance (never under 0.54 m), smoke 14/14. By hand: menu card, scene strip, `/live`, and a 9:16 export through the app's own export code.
- CI: `ci` green on cb62de6. `site` is red, as on every push to this branch since f437cfb (2026-12-10): `site/scripts/test-live.mjs` expects 5 or 7 styles (there are 11) and Cosmos' look names to equal their ids; a click after Horizon also ran past 30 s on the software renderer. Oculus passes in it. Not fixed here on purpose: a green run also deploys a preview with the unreleased assets, which is Abdul's call.

#### Round 2 (2026-12-24)

| Room | Kicks seen (any part) | Whole picture, median rise | Lag | Flicker swings (≤ 2.5/s) | One-frame step (≤ 0.12) | Blown out | 60 / 120 / 165 fps | Colour |
|---|---|---|---|---|---|---|---|---|
| Oculus | 23/23 | 91%, 16.4% | 108 ms | 0.08 | 0.017 | 0.0% | pass | 9/9 |
| Cross | 23/23 | 83%, 17.4% | 109 ms | 0.17 | 0.026 | 0.0% | pass | 9/9 |
| Baths | 23/23 | 100%, 29.2% | 105 ms | 0.08 | 0.006 | 0.0% | pass | 9/9 |
| Atrium | 23/23 | 100%, 17.1% | 84 ms | 0.08 | 0.013 | 0.0% | pass | 9/9 |
| Portals | 23/23 | 100%, 20.9% | 120 ms | 0.25 | 0.021 | 0.0% | pass | 9/9 |
| Stair | 23/23 | 100%, 26.9% | 104 ms | 0.25 | 0.017 | 0.0% | pass | 9/9 |

A kick counts as seen when any part of the picture answers clearly; the second column is mostly the travelling pulse now (the swell of the whole room is a third of round 1's).

Cost, the approved version (bd759c2) → this one, frame batches in turn on the same machine at the same moment, ms:

| Room | Low 1080p | Medium 1080p | High 1080p | Low 2560x1600 | Medium 2560x1600 | High 2560x1600 |
|---|---|---|---|---|---|---|
| Oculus | 1.41 → 1.60 (+14%) | 2.18 → 2.45 (+14%) | 3.00 → 3.40 (+13%) | 1.40 → 1.63 (+19%) | 2.14 → 2.33 (+9%) | 3.53 → 3.81 (+8%) |
| Cross | 1.15 → 1.27 (+13%) | 1.72 → 1.94 (+13%) | 3.30 → 3.54 (+7%) | 1.45 → 1.64 (+16%) | 2.12 → 2.43 (+17%) | 5.12 → 5.46 (+7%) |
| Baths | 1.17 → 1.29 (+11%) | 1.68 → 1.86 (+12%) | 2.60 → 2.97 (+11%) | 1.42 → 1.55 (+14%) | 2.05 → 2.28 (+12%) | 3.98 → 4.63 (+16%) |
| Atrium | 1.15 → 1.30 (+14%) | 1.71 → 1.88 (+14%) | 2.68 → 2.94 (+7%) | 1.38 → 1.57 (+16%) | 2.07 → 2.26 (+11%) | 4.04 → 4.38 (+8%) |
| Portals | 1.17 → 1.36 (+16%) | 1.78 → 2.01 (+14%) | 3.21 → 3.46 (+8%) | 1.46 → 1.59 (+14%) | 2.19 → 2.44 (+13%) | 5.04 → 5.51 (+7%) |
| Stair | 1.24 → 1.41 (+14%) | 1.79 → 1.98 (+10%) | 2.80 → 3.03 (+6%) | 1.50 → 1.65 (+7%) | 2.17 → 2.45 (+13%) | 4.32 → 5.16 (+19%) |

The new reactions add about 12%. The card ran at about 1900-2300 of 3090 MHz, except for Oculus at 1080p (1100-1400 MHz, a low-power state it had not woken from). Measured again in that state, Stair Medium reads 2.58 instead of 1.98, so Oculus Medium is about 1.9 awake (an estimate). Over the limit as read: Oculus 2.45 and Portals 2.01 at 1080p Medium; everything else is inside.

- Other styles: Cosmos (Nebula, Horizon) and Meadow give bit-for-bit the same frames as bd759c2 (the director gained options, default 1).
- Code: types clean, 120 unit tests, DSP parity, site check, camera clearance (never under 0.54 m), smoke passed.

# 1.3: Echo moves + styles

> Resume rule: read this section and `git log styles-1.3`, continue from the first unchecked item. Branch `styles-1.3` (push freely; nothing to `main` before sign-off, then behind `RELEASED_13`). Hard rule above everything: no commit, tag, release note, PR or code comment carries a `Co-Authored-By` trailer, a session line, "Generated with…" or any mention of the assistant; `git log -1 --format=%B` after every commit, `git log --format=%B origin/styles-1.3..HEAD` before every push. Never commit songs, renders, Mixamo files or anything derived from them, or files over ~5 MB. Fresh clone: `git config core.hooksPath .githooks`; Python tools run in `~/.venvs/sonora` (Pillow, numpy, scipy) with `PYTHONIOENCODING=utf-8`.

**Now (2026-12-24): Batch 2 round 2 built and reviewed; Monolith makes way for Oculus** (section above). Batch 3 (Ferro, Fibre, quality presets) waits. Round 3 approved and the `PRIVATE_ASSETS_TOKEN` secret set (2026-12-12).

**Summary (at the Review 1 stop, 2026-12-09):**
- **Stopped for Review 1:** `verify/review-1.3a/index.html` (local: real-song clips; regenerate with `node scripts/review-13a.mjs` after the renders). Waiting on a yes / no per prototype and Echo notes.
- **Echo (behind `RELEASED_13`; production keeps 1.2.2's dance):** 46 open moves (CMU + DeepDance CC BY 4.0) + 32 private Mixamo moves (desktop only), all mirrored: 92 on the web, 156 on the desktop (1.2.2: 17). The goofy move was the twist (CMU 141_12); the goofy score cuts at 0.8. Variety gate PASS on every test track (1.3: 24–29 distinct in 3 min, ≤ 2×; 1.2.2: 15–16, up to 9×). Real songs: 27–33 distinct (1.2.2: 13–15). Transitions: every move ≥ 6 clean exits from > 1 point at every tempo; the 27 teleporting joins and every other failing join are blocked in the move files. Gates green in all six looks.
- **Prototypes:** Cosmos Nebula / Horizon, Ferro, Meadow, Monolith, Laser, Echo Silk / Smoke, the Kaleido filter. All within the Mac budget (D112) and all pass flicker (Laser after a fix, D114). Kaleido is fine over every style except Silk's own known inversion (D68). Weak spots: Echo under Kaleido shows 9/23 kicks; Horizon's kick pulse is small. No extra ideas this round.
- **Needs Abdul:** the `PRIVATE_ASSETS_TOKEN` secret (a fine-grained, read-only token for `abdulaz06/sonora-private-assets`; steps on the page). The private repo exists and holds `echo/moves-mx.bin`; until the secret is set, release builds dance the open set.

### Review 1 outcome (Abdul, 2026-12-10) and Part C plan
- **Direction:** quality first. The Mac budget (D112) no longer caps design: target 60 fps at High on this PC, research optimisation and add more quality presets than Low / Medium / High / Auto; styles that don't fit the Mac stay out of the Mac release (D115).
- **Every style gets action cams:** free cameras that fly close through its world, loop and blend between modes (as Ink / Silk Depth), exaggerated scale and distortion; Voyage too, closer.
- **Echo:** keep the Mixamo moves rejected only as goofy (Abdul picked them by hand); allow brief floor work (the breakdance), never stuck down there; Silk / Smoke echoes lose their skeleton dots: glowy bodies.
- **Prototypes:** Horizon loved (more extraordinary, mind-blowing textures, close cams); Nebula rebuilt from real Hubble / Webb images in depth layers with real reactivity (not Ink-like flowing dye); Ferro yes (more reactivity, a bigger world, HD textures, cams); Meadow and Monolith missed the references (rebuild: Meadow photo-real 2.5D with the radial breathing warp; Monolith a hyper-real descent through a kitbashed megastructure); Laser and Kaleido scrapped (removed); the smoke-mass reel becomes a new standalone style, Fibre.
- **Assets:** real imagery may add up to ~300 MB (CC0 Poly Haven / ambientCG; NASA public domain; ESA / Webb / Hubble CC BY 4.0, credited).
- **Reviews in batches:** 1) Echo fixes, Horizon + action cams, Nebula; 2) Monolith, Meadow; 3) Ferro, Fibre, quality presets.

### Part C batch 1
- [x] Laser and Kaleido removed
- [x] Echo: Mixamo moves rejected only for goofy restored (private 32 → 56); brief floor work (≤ 2 s down, ≤ 35%, never joined on the floor, once per 75 s); transition test (82,416 joins) and variety gate re-run, both pass; private repo updated
- [x] Echo Silk / Smoke: echoes as glowing bodies, no skeleton dots (soft capsules, MAX-blended: D116)
- [x] Camera director: looping action cams per style that blend into each other (`shared/director.ts`; Horizon and Nebula use it, the rest follow in later batches)
- [x] Horizon: ray traced through curved space, high-detail disk, ESO Milky Way lensed, six close shots (orbit, ring-skim, photon-dive, top-down, edge-close, slingshot)
- [x] Nebula: Webb Cosmic Cliffs, Webb Tarantula, Hubble Pillars split into gas / depth / stars; emission lines, shock fronts, protostar flares, jets, light echo; five fly-in shots
- [x] Batch 1 review page (`node scripts/review-13b.mjs` → `verify/review-1.3b/`, local only), gates all pass, committed, pushed, stop
- [ ] Before the merge: keep unreleased prototype assets (cosmos images, ~30 MB) out of the site deploy (D116)

### Batch 1 round 2 (Abdul's notes, 2026-12-10: D117)
- [x] Echo: glow saved per look; Visor and Mask default to 115%
- [x] Silk: split dancers as see-through light figures (each drawn alone, then added); bigger crisp particles over the glow; Smoke's drift, small
- [x] Smoke removed; Trace hidden in 1.3 builds (a saved Trace opens as Glow)
- [x] Nebula: a 3× bigger volume in two versions (web: 1.2M flowing points; fog: ray marched), local bursts on every hit, deep star field; `?nebMode=` for review
- [x] Horizon: top-down 30° up, rarer and shorter; bigger disk and halo, closer cams; lensed dust in front of the sky; moving ringlets, lanes and spiral waves, more glow; soft precessing jets; stars tinted 20%
- [x] Round 2 review page (`node scripts/review-13c.mjs` → `verify/review-1.3c/`, local only), gates all pass (fixes: Horizon highlight roll-off, Nebula burst picking on its own random stream, Silk trail per frame rate), committed, pushed, stop
- [x] Nebula Web and Nebula Fog as separate Cosmos looks in the app (for testing in `npm run tauri dev`); Abdul is leaning to ship both

### Batch 1 round 3 (Abdul's notes, 2026-12-10: D118)
- [x] Echo: good to proceed (no changes asked)
- [x] Nebula: bursts as dragged blast fronts that travel out and spring back, sized by the hit
- [x] Scene picker for the Cosmos looks (camera button, key N): thumbnails made at runtime, pick → blend there, Auto on by default, saved per look; built as a `VisualStyle.scenes()` API any style can offer
- [x] Reactive director for both Cosmos looks: pace, build push, drop surge and roll, all on springs
- [x] Nebula: places are the scenes; three new places (Rho Ophiuchi, Horsehead, Lagoon); each checked on its own in web and fog; shots roam round each place's gas (fixes: the dive left the cloud, quiet parts too dark, the fly-in too far)
- [x] Horizon: natural white-hot colour, the palette on the outer parts with a Palette strength slider (Colour settings); every shot a scene; new Drift and Plunge shots
- [x] Round 3 review page (`scripts/review-13d.sh` then `node scripts/review-13d.mjs` → `verify/review-1.3d/`, local only), gates all pass (`scripts/gates-13d.sh`; fixes: Horizon's kick pulse jumped the picture in close shots, Nebula Web blew out on drops (a highlight shoulder), burst picks per frame rate (a sub-stream per pick)), committed, pushed, stop
- [ ] Polish pass: Horizon's cost at High (Drift / Plunge ~21–22 ms at 1080p; half-res dust and blur, fewer far steps)

### Batch 2 (D119)
- [x] Round 3 approved; `PRIVATE_ASSETS_TOKEN` set (checked with `gh secret list`)
- [x] Monolith: an endless kitbashed shaft (instanced boxes on four walls, wrapped round the fall), sun shadow map, PBR with bevelled edges, AO, haze shafts ray-marched through the shadow map, motion blur; seven shots as scenes; Palette strength
- [x] Meadow: five Wikimedia Commons photos (downloads approved by Abdul; credits in ASSETS.md) with height maps (`scripts/build-meadow.py`); a ground-plane warp of travelling rings and wind, lean shading, cloud shadows, drifting seeds; places as scenes with a cross-fade; Palette strength
- [x] Both in the live app: scene strip and thumbnails, picking a place / shot
- [x] Batch 2 review page (`scripts/review-13e.sh`, `scripts/gates-13e.sh`, then `node scripts/review-13e.mjs` → `verify/review-1.3e/`, local only), gates all pass, committed, pushed, stop
- [ ] Before the merge: the Meadow photos (~28 MB) join the cosmos images in staying out of the site deploy until released

### Batch 2 round 2 (Abdul's notes, 2026-12-12)
- Monolith: too little going on, can't tell what it is; needs high-level textures. Every hole is another shaft like the main one (box in box): an endless chase with routes that keep appearing, not one path lined with slabs. → a ray-marched lattice of shafts at several scales, a chase that turns into side shafts on the beat, real concrete materials under palette-led light.
- Meadow: only the yellow hillside sells it (dense flowers, small gaps, a long stretch of land), and its far flowers blur into a yellow mass. A still photo with a wave over it is pointless: flowers must shrink and bloom with the waves while the grass stays (patches flipping to grass and back, as in the reel). → new dense, high-res photos (Unsplash / Pexels allowed as well as CC0 / CC BY), a flower layer over a grass-only plate (rings close and reopen flowers; kicks and drops flip patches), wider shots. Camera (wide slow cinematic / locked-off) and wave sources (one ring / several points) offered both ways, maybe as settings.
- [x] Shortlist photos and concrete textures; Abdul OKs downloads (three Unsplash fields; ambientCG Concrete 028 / 035 / 013)
- [x] Meadow: grass plate + flower layer, bloom / shrink and patch flips with the music; new places; camera and wave choices (D120: Buttercups, Yellow hillside, Wildflowers, Poppies; Camera move and Wave sources sliders)
- [x] Monolith: shaft lattice, turning chase, concrete + palette light (D120: ray-marched Menger lattice, beat-locked rails, four rides; ANGLE / fxc fix for the march)
- [x] Round 2 review page (`scripts/review-13f.sh` + `.mjs`), gates (`scripts/gates-13f.sh`), commit, push, stop
- Outcome (2026-12-24): Monolith dropped, Oculus replaces it (section above); Meadow left as it is for now
- [x] Scenes icon: a picture in front of another (the camera read as Record)

### Setup
- [x] Attribution off in the user and local agent settings (commit / PR attribution empty, co-author off), `core.hooksPath` = `.githooks`, CI `commit-messages` job present (checked 2026-12-09)
- [x] `main` fast-forwarded to `origin/main` (1.2.2), branch `styles-1.3` cut from it
- [x] Reference stills and reels studied (notes in `verify/review-1.3a/reference-notes.md`, local). `DOCS/reference/new-styles-1.3/` stays untracked and git-ignored: frames from other people's reels, never shipped, and the repo is public
- [x] Mac budget (D112): measured here (RTX 5060 Laptop, Medium): smooth on the Mac = Silk 2.30 / Ink 1.55 / Echo Glow 1.25 ms at 1080p (2.71 / 2.07 / 1.76 at 2560×1600); lagging = Voyage 3.8–4.0, Glass 2.9–4.4, Visor/Mask 6.2 (5.0–9.6). Limit for anything new: **≤ 2.0 ms at 1080p, ≤ 2.5 ms at 2560×1600**

### Part A: Echo's new moves
- [x] Sources: CMU (as 1.2.2), DeepDance (CC BY 4.0, verified, 162 one-minute solo improvisations, converted by `scripts/echo/convert-deepdance.py`), Mixamo (73 files in `local-media/mixamo`, private: `scripts/echo/fbx.py` + `convert-mixamo.py`), UCY not used (licence forbids commercial products; FAQ contradicts it)
- [x] A1 goofy score (`scripts/echo/goofy-lib.mjs`, D110): knee-bounce, chicken / zombie arms, self-touch, crouch-walk, low, thrust, novelty names; rewards upright, extension, flow. Removed set ≥ 1.5, elegant ≤ 0.68, cut **0.8** after the near-cutoff sheet (`verify/echo-1.3/goofy-sheet.png`). Screenshot move = CMU 141_12 (the twist, 3.23): removed
- [x] A2 new set (`scripts/echo/build-moves-13.mjs`): open 46 moves (CMU + DeepDance, incl. 4 connectors), private 32 (Mixamo: 4 slow, 20 grooves, 6 poses, 2 standouts; bboy moves over the goofy cut); every move mirrored at load: 92 open, 156 with the private set
- [x] A2 private Mixamo file: vite emits `echo/moves-private.bin` only for desktop builds when the file is present (D111); private repo `abdulaz06/sonora-private-assets` holds `echo/moves-mx.bin`; release workflow step reads it with the `PRIVATE_ASSETS_TOKEN` secret (token: Abdul, steps on the review page). Desktop builds (`tauri build --no-bundle`): with the file 48.8 MB and it's inside, without 48.0 MB and no reference; web build: no file, no reference
- [x] A3a transitions: `motion13.ts` (half-beat exits/entries, contact cost, connectors, poses, standouts, half/double time), `transitions13-lib.ts` (teleport / speed / accel / root step / slide / floor). Full run (`verify/echo-1.3/tt13.log`): 22,902 / 48,048 joins clean at 90/124/150/174 BPM, the rest blocked per tempo in the files' trailers (most: foot slide > 5 cm); all 27 teleporting joins blocked; **every move ≥ 6 clean exits from > 1 exit point at every tempo**. Transitions reel: Glow, a move every 4 s, desktop set
- [x] A3 variety: `chooser13.ts` (ranked tags, music tracker, pool ≥ 12, novelty per song + session, standout / pose rations, 20% half/double time; amplitude variation not used: it changes bone lengths). Variety gate (`scripts/echo/variety-gate.mjs`, 3 min per test track) **PASS**: 1.3 open 24–29 distinct, ≤ 2×, shortest gap 59–96 s; with private 25–34; 1.2.2 15–16 distinct, up to 9×, gap 9–20 s
- [x] A4: Echo gates (`verify/gates-1.3/`): sync 23/23 Glow / Visor / Mask / Silk / Smoke, Trace regional 23/23 (as 1.2.2), flicker PASS ×6, dt sweep (see log); 3-minute runs on real songs, desktop set (`scripts/echo/runs13.mjs`): calm-ish "Fired Up" 27 distinct, groovy "I've Been In Love" 33, upbeat "I Think She Likes It" 32, ≤ 2× (1.2.2 on the same: 13 / 15 / 15, up to 6×); on its feet throughout. No truly calm real song locally (the ambient pad is generated)

### Part B: prototypes
- [x] Cosmos: Nebula (Ink's fluid solver as emission-line gas), Horizon (screen-space thin-lens black hole)
- [x] Ferro (displaced grid, hex Rosensweig spikes, softbox clear coat)
- [x] Echo looks: Silk, Smoke (`particles13.ts`)
- [x] Meadow (instanced blades, two LOD tiles, rings, pollen, fireflies)
- [x] Monolith (instanced concrete canyon, analytic shafts, atrium on the drop)
- [x] Laser (analytic beams in haze, fans / sheets / tunnel; beams at half resolution for the budget)
- [x] Kaleido filter (2/4/6/8 wedges, drifting centre, < 0.1 ms)
- [x] Extra ideas: none this round (time went to the dance engine; noted at the review)

### Review 1
- [x] `verify/review-1.3a/index.html` (`scripts/review-13a.mjs`), summary above, committed and pushed to `styles-1.3`, **stopped for review**

# 1.2.1 / 1.2.2: attribution cleanup, Echo on its feet (1.2.1), Echo's dance expansion (1.2.2)

> Resume rule: read this section and `git log`, continue from the first unchecked item. Hard rule above everything: no commit, tag, release note, PR or code comment carries a `Co-Authored-By` trailer, a session line, "Generated with…" or any mention of the assistant; `git log -1 --format=%B` after every commit. Fresh clone: `git config core.hooksPath .githooks`.

**Summary (at the 1.2.2 review stop, 2026-11-30):**
- **Part 0 done.** The co-author trailer came from attribution defaulting back on after the re-clone (the git-ignored local settings were lost). Now off in the user settings and the local settings, enforced by a tracked `commit-msg` hook (`git config core.hooksPath .githooks`) and a CI job. The five affected commits were rewritten with `git filter-repo` limited to the range after the last clean commit: trees, authors and dates identical, every other commit's hash kept, `v1.2.0` moved with its release, release assets byte for byte unchanged. A mirror-mode push briefly deleted `release-1.1` (restored at the same commit within a minute).
- **Part 1 shipped: 1.2.1** (https://github.com/abdulaz06/sonora/releases/tag/v1.2.1). Floor moves (breakdance, the Russian squat-kicks: the two that repeated) and every jump measured out of the data; never the same move twice in a row, not again within three others; gates green; Download shows 1.2.1.
- **Part 2 at review:** `verify/review-1.2.2/index.html` (open it in a browser). **17 standing, solo moves** from CMU (11 contemporary, 3 ballet, 1 groove, 2 Latin), not ~40: no clearly licensed source has solo grooves, Latin or swing (Motorica and AIST++ don't allow bundling; CMU's salsa is a couple, 62–91% in hold, so 1.2.1's salsa goes too). The music picks the vibe (a cost bias, tested directionally), joins land the planted foot and lock held feet (knee re-solved), every pair is tested at four tempos (1150/2176 joins pass; failing pairs blocked per tempo; ≥ 3 clean exits per move). Echo gates green in every look. Options for Abdul on the page: ship as is, keep 1.2.1's partnered salsa, ask AIST or Motorica, or record a set.
- Committed on the local branch `echo-1.2.2` (not pushed: a push to main would put the new dance on the website before review). "Ship it" → merge, release 1.2.2.

### Part 0: the attribution trailer, fixed for good, and the history cleaned (2026-11-30)
- [x] Cause found: the 1.2.0 commits (four on 2026-11-29 and the CI fix) were made in the main checkout of the fresh clone made after the laptop move (~2026-11-24). The git-ignored local settings file that had attribution off (and the git-ignored working notes) stayed on the old laptop, and attribution was not set in the user settings, so the default (on) added the trailer. Not the deprecated key (no project settings file existed on this laptop) and not the old `sonora-12` worktree (it was only ever on the old laptop).
- [x] Attribution off in the user settings (it was not there; now `commit: ""`, `pr: ""`, `sessionUrl: false`, and `includeCoAuthoredBy: false`) and in this checkout's git-ignored local settings
- [x] Tracked `.githooks/commit-msg`: strips co-author lines naming the assistant or its company, session lines and "generated with" lines, refuses the commit if any remain (tested on a dirty and a clean message); `core.hooksPath .githooks` set here; README's build steps say to run it once per clone (the local working notes, git-ignored, say so too)
- [x] CI job `commit-messages` fails if any commit message on the pushed branch carries such a line
- [x] Affected commits (all branches and tags: 5, all on `main`), old → new: a8bacfa → 3ca0ea6 (release polish), 20d431e → ff18db9 (reel tooling), ddefa76 → 35d9781 (site), b89f0ed → 5e5196f (chore(release) 1.2.0), 7a38be8 → 589328f (fix(ci))
- [x] Rewritten in a fresh mirror clone with `git filter-repo --refs 35041bc..main 35041bc..v1.2.0 --message-callback …` (the callback removes only those lines and returns every other message byte for byte). A whole-history run was tried first and thrown away: it also dropped GitHub's signature from "Update LICENSE" (2026-11-22, a web edit) and so re-hashed 61 commits. Proof: the 5 new commits have the identical trees, parents in the same chain, and the same author and committer names, emails and dates; the other 261 commits keep their hashes (the signed one keeps its signature); `v1.2.0` keeps its tagger, date and message and moved to 5e5196f; every other tag and `release-1.1` unchanged
- [x] Release workflow disabled for the tag push, re-enabled after
- [x] Pushed (`--force --all`, `--force --tags`). Mishap: pushing tags from the mirror clone (its remote still in mirror mode) also pruned branches: `release-1.1` was deleted on GitHub for under a minute and restored at the same commit (bfe20c3); GitHub refused to delete `main`. Nothing lost: every remote ref checked against the list taken before the rewrite
- [x] Verified on GitHub: no co-author on any commit, contributors = abdulaz06 only; the v1.2.0 release keeps both installers, both `.sig` files and `latest.json` byte for byte (sizes and SHA-256 identical to the snapshot taken before), so updates keep working; the site's Download still gives the 1.2.0 installer
- [x] Local: main checkout was clean; fetched and reset to `origin/main` (both local branches at 589328f, `v1.2.0` updated); no branch or tag holds an old commit; no other worktrees on this laptop (`sonora-12` and `sonora-media` were on the old one); `local-media/` untouched (140 files before and after)
- Note for Abdul: GitHub may keep showing the old commits by direct link (e.g. `/commit/7a38be8`) and the old co-author on cached pages for a while, until its caches and garbage collection catch up; they are on no branch or tag. GitHub Support can run a garbage collection on request if they must go sooner.

### Part 1: Echo stays on its feet → 1.2.1
- [x] Measured every clip on the motion data (`scripts/echo/measure-moves.mjs`; contact sheet `verify/echo-1.2.1/contact.png`: front and side stick figures, pelvis and foot traces). Airborne is judged against a rolling local floor (the capture floor drifts a few cm across the room, which first read as seconds "in the air"). Floor moves: **breakdance** (pelvis down to 13% of standing, 57% of the time under 70%, hands 26% and hips 43% at the floor, torso past 60° 38%, inverted 13.5%), **russian-a / russian-b** (squat-kicks: pelvis down to 51–54%, under 70% 29–35% of the time, 11–14 hops each): the two Abdul saw repeating. Jumps (Abdul: "the jumping one, and any jumping ones"): **modern-leap** (3 leaps, up to 85 cm), **modern-pirouette** (8 spells up to 78 cm, and a fold to the floor: hands down, head below hips), **modern-tour** (3, up to 45 cm), **modern-bend** (6, up to 57 cm), **modern-attitude** (1, 13 cm), **modern-jete** (1 hop, 12 cm), **salsa-b** (2 hops, 16 cm), **salsa-d** (1 hop, 13 cm); **salsa-a**: one 1.2 s deep squat (pelvis 53%). Standing throughout: modern-arms, -steps, -high, whirl, lambada, twist, salsa-c, -e, -f, -g (and the unused mickey, macarena)
- [x] Removed (`scripts/echo/clean-moves.mjs`): breakdance, both Russian clips, modern-leap, -pirouette, -tour, -bend, -attitude, -jete (its 4.8 s after the hop joined other moves too fast: 1.68× at 124 BPM), and the unused mickey and macarena; salsa-a, -b, -d keep their clean stretches (21, 41.8, 14 s). 13 clips, 1.23 MB (was 24, 1.9 MB); every one measures standing. Only the move sets named them (the formations copy the dancer; transitions are computed): calm = modern-arms, modern-high, whirl, lambada, salsa-c; steady = six salsas, lambada, modern-steps; drive = the most energetic standing moves (twist, modern-steps, salsa-g, salsa-f, salsa-b, whirl). Converter table and ASSETS.md match
- [x] Why: on a drop the drive set held both Russian clips; every change and every loop picks the entry closest to the current pose, which for one crouched kick is the other, and "a new move" excluded only the current one, so they ping-ponged. Now: never the same move twice in a row (loops too), a move waits for `REPEAT_GAP` = 3 others (fewer in a small set), and of the equally good matches the least recently danced wins. Tests (`tests/echo-standing.test.ts`): every clip stands; six simulated minutes at 96 / 124 / 150 BPM across section changes: no back-to-back repeat, none within the gap, pelvis above 70% of standing; `echo-motion.test.ts`: every pair still joins within the limits
- [x] Echo's gates in every look (`verify/gates-1.2.1/`, same as 1.2.0 within noise): sync house-124 Glow / Visor / Mask 23/23 kicks (100%), Trace regional 23/23 (it reads by colour on a pale ground, as before); flicker PASS ×4; motion background step PASS ×4 (fine share report-only, as for every 3D style); dt sweep (60 / 120 / 165 fps) PASS ×4; colour (palette matrix, 9 palettes × 4 looks) PASS ×9. 3-minute runs: Glow on "I've Been In Love" (disco-house, ~115 BPM) and Visor on "Aftermath" (140 BPM bass), 5400/5400 frames each, a frame every 6 s on `verify/echo-1.2.1/run-*-sheet.jpg`: on its feet throughout, formations intact. App: tsc, vitest 67/67 (10 files), smoke; site: astro check, verify-site links / reduced motion / no WebGL 5/5
- [x] **1.2.1 shipped** (https://github.com/abdulaz06/sonora/releases/tag/v1.2.1): note "echo: the dancers stay on their feet, and moves don't repeat back to back"; both installers, both `.sig` files, `latest.json` at 1.2.1 pointing at them; CI (with the new commit-message check) and the release build green; the site's Download reads "v1.2.1 · 34.7 MB" and `/download` gives the 1.2.1 installer; no attribution line in any 1.2.1 commit or the tag

### Part 2: Echo's dance expansion → 1.2.2 (stop for review)
- [x] Sources (D108, ASSETS.md): CMU only. Motorica's dance set is research-only with no redistribution; AIST++'s underlying database needs a commercial licence for a product and forbids redistribution: both out ("unclear terms → don't use it"; they're clearly not allowed). CMU dance trials fetched to `local-media/cmu/` (subjects 5, 49, 55, 60, 61, 141; 15's dance moves sit in long mixed takes: out). The CMU site's certificate fails the fetch tool; plain HTTP works
- [x] Filters (`convert-candidates.py`, `segment-moves.mjs`): standing and no jumps, solo (the salsa couple's hands within 30 cm: 62–91% of every trial, so 1.2.1's salsa is partnered), no capture glitches, in place (1 s-smoothed travel), really danced (a dancer waiting in position is out), whole bars. **17 moves** (11 contemporary, 3 ballet, 1 groove, 2 Latin) from 62 trials, not ~40: the solo groove / Latin / swing material isn't in any clearly licensed source; the review lays out the options. Vibe from CMU's descriptions, energy rank 0..1 (`src/styles/echo/moves-meta.ts`)
- [x] Music decides (`moodOf`): calm / slow → contemporary + ballet, 100–124 BPM → grooves, faster → Latin, drops → the biggest moves; as a cost bias, not a pool (no snap for a label); the formations copy the dancer as before. Tested directionally (upbeat runs dance Latin + grooves more than calm runs; calm runs contemporary + ballet more)
- [x] Joins: placed on the planted foot, the rest glides (0.14–0.6 s); held feet locked across the floor with the knee re-solved, released at ≤ 0.6 m/s; exits prefer bar lines; never twice in a row > never a blocked join > the repeat gap. Graph (`scripts/echo/transitions-lib.ts`): every ordered pair at 90 / 124 / 150 / 174 BPM, twice; blocked per tempo; ≥ 3 clean exits per move at every tempo; `tests/echo-motion.test.ts` keeps the committed graph current
- Rebuild Echo's moves from scratch: fetch the CMU trials into `local-media/cmu/` (`http://mocap.cs.cmu.edu/subjects/<SS>/<SS>_<TT>.amc` and `<SS>.asf`), then `python scripts/echo/convert-candidates.py local-media/cmu verify/echo-1.2.2/candidates.bin verify/echo-1.2.2/candidates.json` (needs numpy), `node scripts/echo/segment-moves.mjs verify/echo-1.2.2/candidates.bin verify/echo-1.2.2/candidates.json src/assets/echo/moves.bin src/styles/echo/moves-meta.ts`, `npx vite-node scripts/echo/transition-test.ts --write`; contact sheet `node scripts/echo/contact-sheet.mjs src/assets/echo/moves.bin <dir>`
- [x] Review page `verify/review-1.2.2/index.html` (`scripts/echo/review-page.mjs`): a clip per vibe, 3-minute runs on calm (a looped test pad: no calm song locally), groovy ("I've Been In Love") and upbeat ("I Think She Likes It") tracks, a transitions reel (Visor, a move every 5 s), the move list with sources and licences, the join numbers, Echo's gates (`verify/gates-1.2.2/`: sync 23/23 Glow / Visor / Mask, Trace regional 23/23, flicker, motion, dt PASS ×4, colour PASS ×9); tsc, vitest 66/66, smoke; summary at the top; **stopped for review**
- [x] Abdul (2026-12-03, before shipping): the drop's line of dancers "comes in out of nowhere": make them come from the main dancer, smooth, no cut; ship below 1.2.3 (so in 1.2.2). Done (D109): the echoes peel out of the dancer one after another on the drop (70 ms per step, 1.1 s ease with a slight overshoot), the drop-only echoes fade in and out instead of popping, the trio and ring step out of the dancer (the trio swinging round, the ring one after another) and back in. Before / after at 60 fps: `verify/echo-drop-1.2.2/` (strips, `drop-before-after.mp4`)
- [x] **1.2.2 shipped** (https://github.com/abdulaz06/sonora/releases/tag/v1.2.2): the new dance (D108) and the drop (D109); both installers, both `.sig` files, `latest.json` at 1.2.2 pointing at them; CI and the release build green; Echo's gates green in every look after the drop change (`verify/gates-1.2.2-drop/`), tsc, vitest 66/66, smoke, site checks 5/5; the site's Download reads "v1.2.2 · 34.2 MB" and `/download` gives the 1.2.2 installer; no attribution line in any commit, the tag or the notes

# 1.2 styles — Stage, Cymatics, Glass, Cover, Memory, Echo; Glyph and Reeded glass filters; Silk Helix

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.
> Work happens in a separate worktree (`C:/Users/abdul/sonora-12`, branch `styles-1.2`, pushed to `origin main`) so the 1.1 run's uncommitted files in the main checkout are never touched. Harness runs use their own port: `SONORA_HARNESS_PORT=5211 SONORA_VITE_CACHE=node_modules/.vite-12`.
> New styles stay off the website until the release (hidden on the site build; the app and the dev page show them).
> 2026-11-28: work moved to a new laptop (fresh clone of `main`, no worktree). The old machine's `verify/` (review pages, gate logs, proto clips) and `local-media/` are gone; `verify/proto-1.2/` was re-rendered from `35041bc` (`REVIEW_OUT=verify/proto-1.2 REVIEW_CLIP=40,40 node scripts/review-12.mjs render …`, then `node scripts/proto-page.mjs`; contact sheets need Pillow).

## Polish, gates, HD media and the 1.2 trailer (2026-11-29)
Abdul signed off review 6: polish and gate; HD pictures for the menus and everywhere they're used (the landing page); a trailer of the new modes for Instagram (16:9, final 4K60) on "I've Been In Love" (Jungle, Channel Tres; local-media only), about 60 s from the first two minutes, Echo dancing on the drop near the start as three looks stacked in a 9:16 panel, album colours, overlays as before plus a "new in sonora 1.2" title, low-quality drafts first to choose a direction (D104).

Plan
- [x] Gates (`verify/gates-1.2/`, NEW now includes Slats, Visor, Mask; dt adds Chrome and Visor): sync and flicker for every new combo; motion (background step, the gated part, passes everywhere; fine share reported); filters over every default look; dt; compile; cost. Notes below
- [x] Glass Chrome flicker fix (blown-out 40.5% → 3.6%, step 0.131 → 0.106, PASS; D104)
- [x] Glass compile back under a second (uniform loop bounds; pictures identical); Echo's figure supersampled on High only
- [ ] Neon (and Aurora) in Glass's refracting looks: colour gate misses, waiting for Abdul's call
- [x] Export / reel combos list the 1.2 looks (the studio and labels); palette matrix adds Slats, Visor, Mask
- [x] HD media: every asset re-rendered (1920 + 640 stills, (i) pictures 960 + 640, srcset in the media element), new picks for the 1.2 looks and Echo Visor / Mask, Silk's hero moved off its drop inversion; 1280 files removed; 20 MB shipped
- [x] Landing: app screenshots at 2× with srcsets (`site/scripts/app-shots.mjs`, five-style set via `?hide12`; `--12` → `site/public/shots/1.2/` for the release), hero poster at 1.5× up to 2880
- [x] Trailer tooling: forced events, stacked panels with names, filter per shot, label overrides, slides, draft size (`scripts/reel/render.mjs`); plans `scripts/trailer/trailer-jungle.mjs` (cuts on the kicks: the analysis grid sits half a beat off them); drafts page `scripts/trailer/drafts-page.mjs`
- [x] Trailer drafts A (build into the drop), B (cold open, full album palette), C (panels for every family): `local-media/trailer/drafts/jungle.html`
- [x] Notes on the drafts (A is the direction, at least 90 s, no rushing; Echo Glow from well before the first vocal, which lands on the drop, through the build and the drop; the three looks a bit after it; longer intro; every mode given time; filters shown as filters): **Draft D** (1:55, `jungle-D-long`), signed off for 4K60
- [x] Final at 3840×2160, 60 fps (`FINAL=1 DRAFT=D node scripts/trailer/trailer-jungle.mjs`, `npm run reel -- local-media/trailer/drafts/jungle-D-long-final.plan.json`)
- [x] Notes on the 4K final (the flow stays; formatting): a clear card for every mode on its cut, still clean and on brand; the three-screen parts as three full-width 16:9 screens in a 9:16 frame, the video 9:16 throughout. Answers: Night bands above and below; cards rise in on the cut and fade after ~3 s; the name plus one line; 9:16 only. **Draft E** (`jungle-E-vertical`): the stack layout in the renderer (`plan.layout: 'stack'`: full-width screens, the outer two slide out from behind the middle one and back; band cards, panel chips, the toast then the mark below the picture; overlay layers cropped to what they draw) (D105)
- [x] Draft E final (signed off as the trailer) at at 2160×3840, 60 fps (`FINAL=1 DRAFT=E node scripts/trailer/trailer-jungle.mjs`, then `npm run reel -- local-media/trailer/drafts/jungle-E-vertical-final.plan.json`): `local-media/trailer/drafts/jungle-E-vertical-final/reel.mp4`, 1:55, H.264 High ~59 Mbps, AAC 314k, 815 MB, 6,880 of 6,880 frames (plus `reel-silent.mp4`, `cover.jpg`, `caption.txt`)
- [x] The 1.2 trailer on the landing beside the original: web files `site/public/media/sonora-trailer-1.2.webm` / `.mp4` (720×1280, 30 fps, ~760 kbit/s with peaks to 3× for the three-screen parts, which smeared at 420; 11.2 / 11.5 MB, loaded only on play) and `-poster.webp` (the Echo three-screen frame at 0:55), from `scripts/trailer/finalize.mjs … --name sonora-trailer-1.2 --size 720x1280 --vkbps 760 --peak 3 --frame-at 55.5 --web-only` (new options; the original's files untouched). The hero and set-mode buttons still play the original (I Wonder) trailer; the new-in-1.2 section puts a 9:16 card beside its heading plus a "Watch the 1.2 trailer" button, and the lightbox plays whichever was asked for (the 1.2 one as tall as the screen allows). Behind `RELEASED_12`. Checked at 1440, 1024 and 375 wide (both trailers, open and close); `astro check` clean; verify-site links, reduced motion, no WebGL 5/5 with 1.2 on (78 links and assets)
- [x] Neon in Glass fixed (wide palettes light the glass with their nearest colour; the void keeps the secondary): Bubbles and Chrome pass, Fins grey 48 → 16%, Slats a hairline off-palette miss (`verify/palettes/neon-glass/before-after.jpg`)
- [x] /engineering: Glass, Chrome, Echo, Silk Helix, filters, frame costs, the compile lesson, limits (behind `RELEASED_12`)
- [x] Landing: a "new in 1.2" section (moving previews, the filters as filters, the 1.2 trailer once `site/public/media/sonora-trailer-1.2.mp4` exists), behind `RELEASED_12`; nav and footer link the explainer
- [x] Plain-words explainer for DJs and musicians: `/how-it-listens` (the demo track plays beside the text; a listening desk shows the seven ranges, the hits, the counted pulse, the energy and the section live, and lights the part each chapter talks about) and `/listening` (one minute, six cards, phone-first, to share)
- [x] README "What's new in 1.2", `DOCS/release-notes/v1.2.0.md` (and latest.md)
- [x] Site checks: links / reduced motion / no WebGL 5/5; /live regression 408/408 (two stale expectations fixed: seven styles where 1.2 shows; look tiles matched by title). Glass descriptions shortened so Start stays on screen at 1440×900
- [ ] Demo tracks: Abdul's five NCS tracks are analysed (best: Bicycle Ride, SILVER BULLET, SAM WAITIN; Reece Rosé and jonty show no drop) but **can't go on the site or /live without an NCS licence**: their free use covers creators' own videos on platforms only; a product page, an app's test tracks and promotional content need a licence, using a track as a visualiser's main content is barred, and changing it beyond cutting it to fit (looping) isn't allowed (ncs.io/usage-policy, /usage-policy/terms). Kept in `local-media/songs/` only
- [x] Ship 1.2.0 (Abdul: "Publish."): `RELEASED_12` on (the website shows Glass and Echo, the 1.2 screenshots, the new-in-1.2 section with both trailers and /engineering's 1.2 sections), version 1.2.0 (package, Tauri, the app crate), tag v1.2.0 with `DOCS/release-notes/v1.2.0.md`; README's styles now seven, the app's Helix line matches the rebuilt Helix. Checks before the push: tsc, vitest 62/62, smoke, vite build, the Cargo lockfile; site: astro check, verify-site 12/13, test-live 408/408. Fixed on the way: the landing's file check for the 1.2 trailer looked relative to the page's module, which in the built site points into the build, so the trailer vanished from the production page (the dev server was fine); the files ship with the site now, so the check is gone and the link check covers them. verify-site's download checks no longer hard-code 1.0.1 (the tag and the installer name must agree)
- [ ] Landing scroll pacing (verify-site `pacing`, a frame over 50 ms fails): one 73 ms frame on the scripted scroll before 1.2 (already failing), two or three of 75–80 ms with the new-in-1.2 section, likely its loops starting together as it comes into view

Gate notes
- Sync: every new combo sees 100% of kicks regionally except Echo Trace (96%; a paper look, 0% globally by design). Global: Fins 78%, Slats 96%, Chrome 52% (its hits are rings on the planets, regional 23 / 23).
- Flicker: all pass after the Chrome fix. Silk Flat with Glyph or Reeded fails the one-frame step only through Silk's own drop inversion (0.69 without a filter: D68's known, reported-not-gated cut).
- Motion: background step passes for all ten (Chrome p99 0.014, max 0.14 on one frame); fine share 56–85%, reported against the closest shipped style (D93).
- dt (60 / 120 / 165 fps): PASS for Helix Flat, Bubbles, Chrome, Echo Glow, Visor.
- Compile (cold, first use): Glass had grown to 2.97 s (Bubbles), 1.96 s (Fins), 1.64 s (Slats): D3D inlines every call and unrolls constant-bound loops, so the noise octaves, dust layers, light lookups and slat neighbours compiled dozens of times. Loop bounds from uniforms, the dispersion lookups in one loop, the normal's taps in one loop, the film computed once: 0.83 / 0.92 / 0.81 s, pictures identical (mean difference 0.0 on four frames). Chrome 0.96 s, Visor / Mask 0.62 s, Helix 0.30 s, Voyage Void 1.74 s for reference.
- Cost (1080p Medium, median): Helix 1.9 / 2.3 ms, Bubbles 3.9, Fins 3.1, Slats 4.2, Chrome 4.1 (Glass ≈ +0.3 ms from the uniform-bound loops, within run-to-run spread), Echo Glow 1.0, Visor / Mask 6.6 / 6.4 (7.6 / 7.5 before the figure's supersampling was kept to High; High 7.6 / 7.5). Budget 16.7 ms.
- Per-palette flicker (9 presets × 10 looks, dense-128 at Punchy): 90 / 90 pass.
- Colour (`verify/palettes/polish-12/`): thresholds re-calibrated for the ten 1.2 looks that changed by design since the first 1.2 matrix (same formulas; Neon left out of the references for the refracting Glass looks, as for Voyage). 6 of 9 presets pass everywhere (Ocean, Ember, Crimson, Solar, Violet, Sunset). Not passing: **Neon in Glass Bubbles / Fins / Slats** (grey 21–48%, chroma 0.046–0.068: light through glass mixes its magenta and cyan to grey-lavender; the fix would be Glass drawing its lights from Neon's near colours, a look change for Abdul to see); Aurora in the same three (chroma 0.087–0.092 against floors of 0.091–0.101, Fins off-palette 17%); Aurora and Acid 0.08 lighter than Ocean in Helix Depth (and Acid in Bubbles / Slats) against a 0.07 tolerance. Album sets not re-run.
- Catalog fixes found on the way: Visor and Mask tiles showed Glow's picture (placeholder media names) and were missing from Set Mode's pieces; Bubbles, Slats and Chrome descriptions still described the first prototypes; Echo's line now covers the suited looks.

## Prototype review 5 (2026-11-29)
Abdul's notes on `verify/proto-1.2-r5`: everything good bar a few things; once these are good, proceed (polish, gates, ship).
- **Chrome:** planets mustn't randomly spawn or appear mid-song: a consistent set of big planets to navigate through, very smooth motion. Must fix: a planet's ripple has to finish and flow into the next hit, timed right, even right after; it flickered as each hit cut the last short.
- **Echo Visor / Mask:** remove all external particles (glow is fine). Make the figure as realistic as possible (lighting, shaders, cloth, every part, the highest resolution): nothing else in this style is graphics-heavy, so go all out on it.

Plan
- [x] Chrome: drawn set with fades (a planet fades up out of the void over 1.8 s when it joins, back over 0.8 s when it leaves; quotas of 5 colossi and 11 others among the 16 that look biggest; a planet keeps its place until it falls 3 places below the cut); a big planet every third stretch, a colossus every 110 m spread by the golden angle; speed eased (1.4 s), the drop surge rises over 0.6 s; rings: each kick and collision adds its own ring per planet (6 at most, the faintest replaced), each rising over 70 ms and fading on its own time constant, carried in the planet's frame; the beat band fades at the poles
- [x] Echo: motes removed (the afterglow, ghosts and the visor's LEDs stay)
- [x] Figure realism: bend at the shoulders, elbows, hips, knees and waist (in the bones' spare slots) gathers cloth folds on the inside of each bend; drape folds; wool twill (relief and tone) and fibre sheen; the jacket parts below the button (discard) showing a lining; pocket flaps, a breast welt, pick-stitched lapels, cufflinks; collar raised, helmets lowered; cotton wraps light; the visor's LEDs set 5 mm behind the glass (parallax); 16-tap soft shadows; finer tessellation; the figure rendered at up to 1.3× (at most 2.9 Mpx) and resolved with four taps
- [x] Prototype clips: `verify/proto-1.2-r6/index.html`
- [x] Review 6 (2026-11-29: signed off; polish, gates, media and the trailer above)

## Prototype review 4 (2026-11-29)
Abdul's notes on `verify/proto-1.2-r4` (D103). Everything not listed here is locked in (Bubbles, Fins, Slats, Silk Helix, Echo's dance and effects, album colours, Voyage).
- **Echo:** Glow defaults to 30%; Move changes stays at every 10 s. Of the android skins, Mech and Crystal stay (Ceramic goes), but they looked cheap and toy-like: they need to look like a AAA character (a concept image for inspiration: a matte black armoured humanoid with a visor helmet). Then: not plastic or reflective, a classy matte finish (metallic is fine), a shape that's an actual cool futuristic character, not a default pick. Then, from Abdul's reference photos: suited figures in robot helmets: the suit and the helmet shapes, colours changed, the act never named. Echo's visuals themselves don't change at all: this is only the figure's style.
- **Chrome:** more humongous planets around: there's a lot of empty space that would sell the illusion better filled.
Answers: one helmet per look (the Crystal body goes); a black suit and tie; helmets and gloves in chrome tinted by the palette; visors dark mirrors with an LED glow on hits.

Plan
- [x] Glow default 30% (`STYLE_OPTIONS`, Echo takes its defaults from there); Ceramic removed
- [x] The figure (`android.ts`): rounded-box pieces with new shaping (elliptical tubes, discs, taper, swell, sweep, wrap): a slim black suit (tapered torso, rounded shoulders, a jacket hem, lapels, a collar), a white shirt in the V with collar points and cuffs, a silk tie and knot, trousers with a crease, polished shoes, chrome robot gloves with articulated fingers. Two helmets, one per look: **Visor** (a chrome dome, a dark visor band under a brow, a face plate with a slit, ear discs) and **Mask** (a glossy black shell, the visor drawn on its own curve with a seam, a chrome frame down the sides and under the chin, rounded side pods). Looks renamed `visor` / `mask`
- [x] Shading (`android.frag`): wool with a fibre sheen and a twill, cotton, silk stripes, leather and lacquer with a clear coat, chrome tinted by the palette, the visor's LED matrix behind dark glass (on hits; the Glow option scales it); a key-light shadow map (the bodies shadow themselves and the floor), capsule contact occlusion, a softbox studio. On the way: the matte armoured version (graphite titanium, polished chamfers) was built and dropped for the suits
- [x] Chrome: colossi 110–260 m across out past the packed system (one per 110 m stretch, 75%), turning slowly, kick rings glowing across them; drawn as smooth chrome shells; the 14 planets that look biggest from the camera are drawn; fog lighter (0.0024/m); tubes turn to smooth chrome under 6–12 px (they sparkled into grain); chrome reflects a star-free void
- [x] Prototype clips: `verify/proto-1.2-r5/index.html` (Visor, Mask, Chrome; turntables of both looks)
- [x] Review 5 (2026-11-29: notes above, in Prototype review 5)

## Prototype review 3 (2026-11-29)
Abdul's notes on `verify/proto-1.2-r3` (D102). Album colours and Voyage: good to go. Echo: a pretty good job.
- **Echo:** Glow is very glowy: a Glow slider (Abdul picks the default). Repeating moves is smooth but repetitive: change move every 10 s, flowed into, never teleported; a slider from 10 s to the current (32 beats), default from Abdul. A textured body to replace the skeleton (human or robot, AAA textures, glow pouring off it).
- **Bubbles:** the motion fix is great. Needs a signature drop moment that elegantly takes the stage (like Silk's black-and-white drops); a high-res void background tinted per palette, not a flat colour; bubbles a bit bigger (claustrophobic).
- **Fins:** the swell isn't a visible wave: like a stadium wave rolling round, big from a distance, shrinking up close. It spins too fast on fast songs and goes loose (off the beat). More sync, more elements, in the glass itself.
- **Slats:** liked a lot. The camera move is always the same turn; more sync elements than the ripple; the ribbon visibly ends (should feel infinite); a high-res tinted void.
- **Chrome:** high potential, but little sync (the ripple isn't visible on planets), it flies a straight line past planets lined up along it, nothing happens between them. Wanted: a tightly packed system weaving left and right where, up close, the surface caves in so we never touch it, with sync on the planets.
- **Silk Helix Depth:** the strands visibly end at the screen edges; the sparks should do more (join the orbiting ring); more elements.
Answers: Echo body: several skins to choose from. Bubbles' drop: soap film and bullet time, both. Chrome: the surface caves in round the camera. Fins: waves come at the chase camera.

Plan
- [x] Style options (D102): a style's own sliders (STYLE_OPTIONS in visual-style.ts), stored per style in settings (`StylePrefs.options`), in the settings sheet's Visual section and the controller's feel panel, sent to the style (`setOption`). Echo: Glow (0–150%, default 100% = review 3; scales the wide glow, the smear, the bloom, the motes) and Move changes (10–16 s, default 10 s)
- [x] Echo moves: every N s (the option) on a bar line, on to another move (the current one excluded), planned up to 8 beats ahead for a closer match; the join glides longer (spring time constant up to 0.6 s for a big difference; the old move's momentum carried out over 0.12 s so a long glide never flings the limbs). Motion test still passes at 90/124/174 BPM
- [x] Echo android (`android.ts`, `shaders/android.*`): a rigid-part robot driven by the mocap (frames from the joints, hinge-set fronts, mirrored left side), procedural hard-surface detail (seams, bevelled panels, bolts, vents, hex weave, brushed trim, scuffs, scratches, decals, glowing seams, visor, chest core), GGX + studio reflections + palette rims + occlusion, 4× MSAA, floor reflection, echoes as ghost bodies of light, motes of light pouring off it, in-sync dancers fade near the lens. Three skins as looks for review: Ceramic, Mech, Crystal (glass shell refracting the light body). One stays
- [x] Bubbles: the palette-tinted void (domain-warped nebula, dust lanes, three star layers) behind and in the glass; bubbles 0.34–0.62 m spread 1.4×, the camera dollies in among them (never inside one); drop = bullet time (the burst freezes mid-air at 5% speed for 4 beats while the camera sweeps round, then runs on) + a soap film (thin-film colours in the palette with some true spectrum) and a light swelling inside
- [x] Fins: waves of giant slats (up to 3.4×) arrive one crest per bar, big far ahead, settling as they reach the camera; the twist turns a step per bar on the bar line (no runaway spin); a domino turn runs along the slats on each kick; crests glow, slat edges light on the beat; void sky
- [x] Slats: endless (fades into the void), the same bar-locked twist, domino, travelling crests, beat edges; six camera shots eased into one another every 16 beats and on drops, drifting along the ribbon
- [x] Chrome: planets packed all round a path weaving left/right (and up/down), never overlapping; 45% pass closer than their tubes allow and the surface caves in round the camera (3.6 m bowl, 7 m wide); rings glow as they run across planets, a band of light sweeps pole to pole each beat; chrome moonlets drift in the gaps (flash on kicks)
- [x] Silk Helix Depth: the column runs 3× past the frame (no visible ends; more particles); plucked sparks fly out and join the ring, orbit with it, fade over 4.5 s; a band of light runs up the strands each beat; drops swing a second ring across the first (gyroscope)
- [x] Prototype clips: `verify/proto-1.2-r4/index.html`
- [x] Review 4 (2026-11-29: notes above, in Prototype review 4)

## Prototype review 2 (2026-11-28)
Abdul's notes on the `verify/proto-1.2` clips (D101). Two rules for every 3D visual from now on:
- **No cuts.** A camera or scene change mid-visual is never a teleport: it is planned as a continuous move from scene A to scene B (fly, swoop, pull out and back in). Cuts make it feel obviously live-made and break the immersion.
- **Elegant hits.** Sync must not look like bouncing (on fast songs the Helix looked like a sprint). Show hits with tiny particles flowing out, light, waves and changes in the environment; flows and physics never stop or reset on a beat.
- **Scale.** 3D worlds are claustrophobic and dreamlike, like Voyage: huge things coming at you, sizes exaggerated and illusionistic ("trippy when high").

Per style:
- Silk Helix: kind of cool. Fix the cuts between camera positions (the major issue). Hits elegant (particles flowing out, environment changes), not bouncy.
- Stage: scrapped. Lasers only, no location; 3D laser illusions that are beat-synced and dynamic (as deep as Young's double slit). Scrapped for now if that isn't genuinely cool.
- Cymatics: scrapped (the waves never visibly move the sand).
- Cover: scrapped (good idea, not done well; may return with a better idea).
- Glass: keep, many fixes; can be a hit.
  - Bubbles: smoother; beat effects on top, but the bubbles' flow and physics never stop or reset on a beat. More camera movement (repetitive now). Show the music dying down. Improve builds, drops and breakdowns without overdoing it.
  - Fins: great. Add a sky behind (void, pretty stars). Keep the previous Fins too, as a second variant. Exaggerate sizes: the ribbon grows and shrinks in an unrealistic, claustrophobic, dreamy way as the camera flies it like an FPV.
  - Chrome: regressed. "Disco balls" meant huge worlds colliding, not a few small shiny balls. Bring back the original glass/chrome material with its ripple and colours, on huge planets colliding; a beautiful void behind; massively bigger.
- Echo: massively regressed.
  - Remove silly dances (the Macarena); elegant dances only, like the original.
  - The main issue, then and now: moves don't flow into each other. A dancer finishes a move, teleports back to the start point and goes on. Fix the transitions.
  - Glow: back to the old look; the skeleton ruins it (it also makes the multiplied 3D shots look bad).
  - Remove the vertical camera moves and the row of dancers on drops.
- Voyage (added): the fractal looks small next to the worlds, especially from outside in the wide shots. Make it huge and dominating, feeling like it's coming in at you. (Its exit to a wide shot can also cut: no-cuts rule.)
- Album colours (added): every cover gets its own faithful visuals. Black-and-white and grey covers match exactly what the cover has (today they're ignored and the user's palette stays); mostly dark covers look dark and moody (deep shades, black space, the colour in highlights), but a black cover with a red logo still clearly reads red. Research the best way to pick a cover's colours so detection never gets them wrong, in every style.

Answers to questions (2026-11-28):
- Chrome: huge planets whose whole surface is the old chrome-tube field (its ripple waves rolling round them, its colours), looming past the camera and colliding in a void.
- Echo moves: any move that looks impressive (also as a group of replicated dancers) can stay, but every move must transition into every other one. Echo drops: the original fan of echoes plus a trio and a ring of in-sync dancers, always at eye level. Echo Trace keeps its new look; Glow goes back to the original.
- Laser: prototype after 1.2 (for 1.3); scrapped if not genuinely cool.
- Voyage and album colours ship in 1.2 with the reworks.

Plan (order):
- [x] Remove Cymatics, Cover, Stage (style, catalog, Set Mode pieces, release gating, harness scripts, palette thresholds; their media had already left)
- [x] Echo (prototype): `src/styles/echo/motion.ts` joins moves into one dance (exit planned a few beats ahead on the best-matching beat pair, the next clip placed at the dancer's root and facing, a critically damped offset for what's left, Catmull-Rom frames); `tests/echo-motion.test.ts` checks every pair and every loop at 90 / 124 / 174 BPM (speed ≤ 1.6×, acceleration ≤ 3.2× the moves' own peaks). Fixed: the retiming mapped long clip beats the wrong way (a 0.5 s move ran 2.9× fast on 174 BPM). Macarena and Mickey out. Glow is the original renderer (in-sync dancers glow like the dancer); Trace keeps its look; drops: fan, then trio and ring (eased in and out), camera at eye level aimed at the formation's centre
- [x] Glass Chrome (prototype): `planets.ts` / `planets.frag`: huge planets (r 9–52 m) covered in chrome tubes (latitude-grid cells raymarched in a 0.62 m shell; a smooth shell past a few pixels, no shimmer), travelling wave, kick and collision rings, a void sky with the palette's light sources reflected; the path skims 1.6 m over the tube tops. Disco removed
- [x] Glass Fins (prototype): void sky with stars; the slats swell 0.6–2.7× along the ribbon (the chase camera keeps a 0.55 m gap to the slats beside it). The original Fins is back as a new look, Slats (studio)
- [x] Glass Bubbles (prototype): drops and new songs glide to a new arrangement (was a jump), the drop burst rises from rest, bubbles grow in and shrink away (were popping); camera dolly 2.1–4.0 m with a drift, builds push in, drops swoop out on a spring; quiet passages slow the flow, settle the bubbles, dim the light and beads
- [x] Silk Helix (prototype): the camera and twist follow builds over 0.8 s and let go over 2.6 s (the drop snapped them: the cut), no drop lurch, the swoop and unwind rise from rest; kicks breathe 3.5% (was 16%), plucks at most once per 0.9 beat and half as strong, and stream tiny sparks out of the strand
- [x] Voyage (prototype): the fly-out is purposeful (≥ 0.9 m/s, up to 12 s: on house-124 it covered barely a metre in the old 6 s, so every wide shot was the cut fallback; the fallback now stays inside); in wide shots the fractal swells to 1.8× (lifted clear of the ground) and shrinks back before the camera re-enters; cameras keep 1.7 m past its corners, low, looking up (Void orbit creeps in; Ocean from behind it, beside the swells; City with the fractal filling the lower frame under the curved world); wide-shot fog 0.05 → 0.012
- [x] Album colours (prototype): research: Material's colour scoring (Android's wallpaper colours: a hue family's share against chroma relative to a moderate target, distinct hues for the rest) adopted in OKLCH terms on the existing OKLab k-means, plus centre weighting (corners count 45% less). Black-and-white / grey covers give a monochrome palette (their greys, a faint tint kept up to C 0.025; was: ignored, the user's palette stayed); mostly dark covers (near-black share 45–85%) give a dark, moody palette with the colour at full strength in the accent and highlights (a black sleeve with a red logo reads red in every style). Harness `setCover` now applies the cover's album colours. Checked on all seven styles with a synthetic B&W photo and a black + red logo cover. Real covers still to check (the old test covers were on the old laptop)
- [x] Camera (added 2026-11-28): Depth views start in Planet everywhere (fresh installs, per-style defaults, harness, export default, reel studio; settings v10 moves a camera still on the old Glide default to Planet once; presets ordered Planet, Glide, Horizon, Valley, Overhead). Controller: a camera panel with a tile per preset, Next (C), Surprise me, and Auto camera (off / each song / each drop: the output flies to another preset). Media still show Glide (regenerated with the media pass)
- [x] Prototype clips: `verify/proto-1.2-r3/index.html` (`scripts/proto-page.mjs`; clips via `REVIEW_OUT=verify/proto-1.2-r3 REVIEW_CLIP=40,40 node scripts/review-12.mjs render …`, Voyage with `REVIEW_CLIP=78,26`), the Echo moves sheet, album colours on every style, Voyage wide-shot strip. Known: Void's fractal is dim from outside
- [x] Review 3 (2026-11-29: notes above, in Prototype review 3)

## Rework after review 1
Abdul's review: Memory scrapped; Stage, Cymatics and Cover rethought for 1.3; Glass and Echo are the hits but need big improvements; Silk Helix reworked; filters kept (Reeded glass: radial and very fine by default, rib width a slider). 1.2 ships Glass, Echo, Silk Helix and the filters once they're great; each rework shows prototype clips for a yes/no before polish and gates (D100).

1.2
- [x] Memory removed (style, scenes, media, scripts)
- [x] Reeded glass: radial + very fine default, rib width slider
- [x] Stage, Cymatics, Cover held for 1.3 (`SHOW_13`: dev server only; their media out of the shipped assets)
- [ ] Echo: less glow in Glow; smoother, more human bodies (light trails from hands and feet); more moves (more CMU clips); more dancers only ever in sync or delayed in time; drops: the dancer stretches vertically / horizontally into rows and towers of synced copies; harder musicality; a void world
- [ ] Glass Bubbles: tiny background particles plus bigger primary bubbles with effects (not crowded); stronger sync
- [ ] Glass Fins: camera moves on hits; try an endless twirling ribbon with a chase camera
- [ ] Glass Chrome: a universe of mirror-ball planets (collisions, beat ripples running across their facets) with a Voyage-like chase camera
- [ ] Silk Helix: less repetitive, more sync, a camera that orbits it with rings (Saturn); Depth and Flat genuinely different
- [ ] Prototype clips for each → yes/no → polish → every gate → review stop 2 → ship 1.2.0

1.3
- [ ] Laser (replaces Stage): lasers only (no stage, crowd or rig); venues Cathedral and caverns, Desert canyon at night, Brutalist megastructure, Dark ocean, with AAA textures; a curated kit from fans / tunnels / sheets, shapes drawn in the air, lasers on surfaces, a liquid-sky ceiling
- [ ] Cymatics rebuild: travelling waves that visibly move the sand and stone as each wavefront passes; removed if the prototype doesn't sell it
- [ ] Cover as three modes: shatter and reassemble, cover terrain, infinite gallery

## Summary
**Review stop.** Open `verify/review-1.2/index.html` (every look: arc contact sheet, 24 s clip with audio, 9:16 still, gate rows; sizes; ASSETS.md).

- Built: Stage (Club / Arena / Cathedral), Cymatics (Stone / Sand / Liquid), Glass (Bubbles / Fins / Chrome), Cover, Echo (Glow / Trace), Memory (Forest / Coast / Desert), Silk Helix (Flat + Depth), Filter: Glyph / Reeded glass (Settings › Filter, (i) card, G). Hidden on the deployed site until `RELEASED_12` (D91).
- Gates: sync ≥ 90% on every new look (regional where the kick is local by design); flicker PASS everywhere; motion background step PASS everywhere (fine share 65–85%, like the shipped particle / raymarch family, D93); dt sweep PASS; colour: 7 of 9 presets clean everywhere, album colours 10/10, custom hue 9/12; per-palette flicker: all 162 pass (after trimming Echo Glow and Chrome exposure).
- Cost at 1080p Medium 0.97–3.90 ms (Cymatics heaviest; High 7.0 ms); filters +0.03–0.23 ms; compile ≤ 0.84 s (Voyage 2.5 s). Installer +28.5 MB raw of 35 (Memory 23.2).
- Didn't pass: Glyph over Cover paper (43% of kicks); Silk + filters one-frame step (Silk's own D68 inversion); colour near misses (Solar Helix Flat olive 6%, Aurora Cover dark chroma 0.093, hue 90° Helix, hue 180–210° Cover); Memory reads soft (CC0 photoscans: no bundle-safe splat scans exist) and its drop on house-124 lands in the walk's loop fade; Memory / Cover / Echo Low isn't lighter (already ~1–1.8 ms, not GPU-bound). Export / Recording with the new styles not exercised by a script.
- Next: wait for "Ship it" (tweaks, release 1.2.0 after 1.1.0, flip `RELEASED_12`, site sections, README table, Lighthouse, test:live).

## Progress (resume here)
- Built and pushed: filters (Glyph, Reeded glass), Silk Helix, Stage, Cymatics, Glass, Cover, Echo, Memory, catalog / Set Mode / settings wiring. Release gate: `src/app/release.ts` (`RELEASED_12` false: the deployed site hides 1.2 styles, looks and the Filter section).
- Gate runs live in `verify/gates-1.2/*.log` (`scripts/gates-12.sh filters|motion|dt|syncflicker|compile`, `scripts/cost.mjs`, `scripts/compile-time.mjs`); `verify --sync` with `SYNC_DEBUG=1` prints every kick.
- The motion gate's background step (≤ 0.02 a frame) found whole-background kick pulses in Stage (bass haze, room strobe, heads through the lens), Glass (studio lift incl. backdrop), Memory (fog clearing + 62% of splats glowing) and Cover paper (shadow skirt over the page), and Glass Fins' camera flying past the ribbon's end; all fixed (see the decisions). Glyph got a hit-frame kick response (Glass 83 → 100%, Memory 78 → 100%).
- Helpers: `scripts/luma-steps.mjs <style> <look>` (largest flicker steps, `CLIP=1` most blown-out frame); `scripts/snapshots.mjs` logs page errors (`SNAP_OUT`, `SNAP_COVER`, `SNAP_LIGHT`).

## Checklist
- [x] 0. Read the docs, references and engine; worktree; harness scripts honour `SONORA_HARNESS_PORT` (parallel runs)
- [x] F1. Filters: Glyph (atlas from bundled Plex Mono, per-cell hysteresis, edge glyphs) and Reeded glass (vertical / angled / radial); renderer hook after the composite; settings, controller, G key, (i) card; harness `--filter` / `SONORA_FILTER`
- [x] F2. Filter gates on every style's default look (sync, flicker, colour via the styles), cost ≤ 1 ms (+0.03–0.23 ms), 9:16 stills; Glyph kick lift as a per-style opt-in; Glyph × Cover paper 43% (reported)
- [x] H. Silk Helix look (Flat + Depth): sync, flicker, motion, dt, colour (Solar olive near miss), cost, media
- [x] S. Stage (Club / Arena / Cathedral): sync, flicker, background step (rebuilt kick light), dt, colour, cost, media
- [x] C. Cymatics (Stone / Sand / Liquid): sync, flicker, motion, dt, colour (palette in the key light), cost, media
- [x] G. Glass (Bubbles / Fins / Chrome): sync, flicker, background step, Fins camera fix, dt, colour, cost, media
- [x] V. Cover (album art; generated fallback; Set Mode only with a cover): sync (paper regional 96%), flicker, background step, dt, colour (Aurora / cyan near misses), cost, media
- [x] M. Memory (splat scenes from CC0 photoscans, ≤ 8 MB each, on demand): regional sync 100% (kick light ring), flicker, background step, dt, colour (light mode), cost, media
- [x] E. Echo (CMU mocap, retimed; time echoes): sync, flicker, motion, dt, colour, cost, media
- [x] P. Catalog words, (i) cards, Set Mode tags, media (thumbnails, loops, filter pictures, palette thumbnails), ASSETS.md, installer size per style (D98)
- [x] R. Review: `verify/review-1.2/index.html` (contact sheets, clips, 9:16 stills, gate tables, sizes, what didn't pass); summary; stop
- [ ] Ship: on "Ship it" — tweaks, release 1.2.0, site, README, Lighthouse, test:live

# 1.1 — export, recording, text in exports, AAA Voyage worlds, faster /live

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.
> Local-only media (songs, exports, recordings, masters): `local-media/` (git-ignored). Render scratch outside OneDrive.

## Shipped (after "Ship 1.1 without 1.2")
- **Release:** [v1.1.0](https://github.com/abdulaz06/sonora/releases/tag/v1.1.0), published 2026-11-22 22:33 UTC by the release workflow from branch `release-1.1` (tag `v1.1.0` on `28adf78`): 1.0.2 plus the 1.1 commits only (cherry-picked: no filters, Silk Helix, Stage or other 1.2 work), with the owner's LICENSE notice update and the harness-port chore. Assets: `sonora_1.1.0_x64-setup.exe` (28.3 MB), `sonora_1.1.0_x64_en-US.msi` (29.6 MB), each with its `.sig`, and `latest.json` (version 1.1.0; signatures equal the `.sig` files; key id EB16D8600B108A21 = the app's updater pubkey). Notes: `DOCS/release-notes/v1.1.0.md`.
- **Release branch checks:** `tsc`, clippy clean; `npm test` 52 passed; every non-Voyage style pixel-identical to 1.0.2 (Ink Glow Depth / Flat, Marble Depth, Sumi Flat, Silk Flat / Depth, Wisp Flat / Ground / Tunnel, Warp: 120 / 120 frames, `verify/gates-1.1/identical-release.log`).
- **Website:** production deployed from `release-1.1` (`site` workflow, `workflow_dispatch`): Download buttons "v1.1.0 · 28.3 MB · Windows 10 / 11", `/download` → the 1.1.0 installer (302); new **make videos** section (a 16:9 Voyage City and a 9:16 styles tour, rendered by Export from the demo track, corner mark visible; ~2 MB each, loaded and played only on screen); README "What's new in 1.1". Lighthouse on production: landing 100 / 100 (desktop / mobile), /live 99 / 100. `test:live` 321 / 321 (local) and passed in the deploy.
- **`main`:** `release-1.1` merged back (`-s ours`: main already held the 1.1 commits), then the version bump to 1.1.0 and the notes.
- **For the 1.2 session:** the site has failed to build from `main` since the 1.2 styles joined `ART_STYLES` (`site/src/pages/index.astro` maps `ART_STYLES` to `SCENES[id].options`, undefined for the new styles), so production deploys from `main` (pushes, releases, the daily refresh) fail and the live site stays the 1.1 build until that's fixed.

## Summary (review stop: waiting for Abdul)

Review page: `verify/review-1.1/index.html` (every file below, with paths).

### Try in `npm run tauri dev`
- **Export** (menu › Export, tray › Export a video…, **E**): pick a real song (an mp3 with embedded artwork gives album colours and the now-playing card's cover). Try a part (click a drop on the strip, drag, the three suggestions) and the whole track; each format (single style, styles tour, beat switch with "pick the bar", showcase); 9:16 with safe zones on in the preview, and 16:9; a title card (reel line, cinematic), a text line or two (fonts, sizes, snap to bars), now playing; outro on and off; Best quality once. Render, watch the progress / estimate / Cancel, then Open folder (`Videos\sonora`). The screen says "only export music you have the rights to use."
- **Record** with Spotify playing: F9 (or HUD › Record, tray › Record, the controller's Record). The indicator shows the time; stop with F9; the toast offers Open folder. Settings › Recording: size (as shown / 720p–4K), 30 / 60 fps, mark corner, outro. *Only measured with the click track through the development fake capture: real WASAPI capture with Spotify is yours to try.*
- **Voyage City and Ocean** in several palettes (1–9), Low / Medium / High; the wide shots come in breakdowns.

### Export and recording
| measurement | result |
|---|---|
| encoders (WebView2 / Edge 158, RX 7700S) | WebCodecs H.264 hardware (also AV1; no HEVC); **no AAC in WebCodecs** → Windows' Media Foundation AAC from Rust (192 kbps, no priming offset); mp4-muxer (MIT); D86 |
| render speed, 1080p60 | Ink Glow Depth 51 fps incl. the 8 s warm-up (0.85× real time); Voyage Void 30 fps; samples supersampled 1.5×: 9:16 tour 15.2 fps, 16:9 Voyage City 6.4 fps (GPU shared with another session's renders) |
| determinism | same plan → identical frames (hashes of the encoder's VideoFrames): Voyage City 3/3, Silk Depth 5/5 at 1080p |
| A/V sync, export | click track: 39/39 clicks, flash − click −16.5 … 0 ms (one frame 16.7 ms) PASS |
| A/V sync, recording | click track through the capture path: 30/30 (and 19/20, 29/29), −16.9 … +16.5 ms PASS |
| pacing with recording on (180 Hz) | 0 held frames, worst 5.8 ms, same as off; capture 0.19 ms CPU per recorded frame |
| installer | NSIS 17.6 → 29.6 MB (+12.0): Voyage textures 9.9 + transcoder 0.5 MB (Part D, budget 25); the rest ≤ 1.65 MB incl. export code, the analyser wasm, fonts, Rust and the 1.2 session's code (Part A budget 3) |

Sample exports (the real song, album colours from its embedded cover): `verify/review-1.1/exports/portrait.mp4` (9:16 tour, cinematic title, now-playing card, Instrument Serif line, outro on), `landscape.mp4` (16:9 Voyage City, reel title, outro off).

### Voyage worlds (D89)
- Sheets (5 palettes × 3 moments, before and after): `verify/review-1.1/voyage/city-before-sheet.jpg`, `city-after-sheet.jpg`, `ocean-before-sheet.jpg`, `ocean-after-sheet.jpg`; wide shot side by side per palette: `city-wide-before-after.jpg`, `ocean-wide-before-after.jpg`; clips of the wide shot: `city-clip-before.mp4`, `city-clip-after.mp4`, `ocean-clip-…`; the shipped thumbnails before / after: `media-voyage-*-before.webp`, `-after.webp`.
- Frame time at 1080p (ms; 1.0.2 → 1.1): City Low 1.4–1.9 → 1.7–3.2, Medium 2.8–3.6 → 4.4–4.8, High 9.2–12.8 → 10.7–12.7; Ocean Low 1.7–2.0 → 2.7, Medium 3.7–4.2 → 5.8–6.4, High 10.5–13.1 → 12.5–14.9 (another session's renders shared the GPU). Medium holds 60 fps with room.
- Shader compile + link (cold, D3D11): 1.0.2 median 4.4 s, 1.1 median 4.0 s (a first version took 25 s; fixed, D89).
- Textures: 9.9 MB KTX2, loaded only when City shows (site included). Licences: `ASSETS.md` (Poly Haven CC0, ambientCG CC0, USGS NAIP public domain; Basis transcoder Apache-2.0; fonts OFL).
- Palette in the light: every palette passes the recalibrated City / Ocean colour gate (light off-palette ≤ 8%, light chroma ≥ 0.095, L 0.44–0.48, L95 ≤ 0.70) and the flicker gates (≤ 0.75 swings/s, clip ≤ 0.5%).

### /live Lighthouse (D90)
Desktop 47 → **95** (Edge; 94 in Playwright's Chromium while Edge was mid-update), mobile 100 → **100** (TBT 0 ms). Landing page unchanged: 100 desktop, 99 mobile. `test:live` 321 / 321 (adds: Export and Record stay off the web).

### Gates, before → after
| gate | result |
|---|---|
| Ink look and motion | pixel-identical to 1.0.2: Glow Depth, Marble Depth, Sumi Flat 120 / 120 frames (`verify/gates-1.1/identical.log`) |
| Warp | identical 120 / 120 |
| Silk Depth, Wisp Tunnel | identical to 1.0.2 with all of 1.1 (`identical-mine.log`); **differ in current main** because of the 1.2 session's Silk Helix commit (`1047936`, `identical-prehelix.log`): see below |
| beat sync | Voyage City / Ocean 23 / 23 kicks on both tracks (1.0.2: 23 / 23); others unchanged by 1.1 (identical frames) |
| flicker | City / Ocean pass in all nine palettes |
| motion | Voyage City / Ocean equal to 1.0.2 (fine share 74–76%, Voyage's known baseline) |
| dt sweep | Ink Marble Depth PASS, same numbers as 1.0.2 (rise 23.4 / 24.1 / 24.7%, fine share 72%, pop p99 0.10–0.11) |
| pacing | 0 held frames at match and 1/2, same as 1.0.2 interleaved |
| palette gates | City / Ocean recalibrated (light), all pass; other combos unchanged (identical frames) |
| tests | `tsc` clean, clippy clean, `npm test` 52 passed (47 + 5 new) |

### For your decision
- **Current `main` includes the 1.2 session's work** (Glyph / Reeded filters, Silk Helix, Stage, release flag `RELEASED_12` hiding 1.2 styles on the website only). Silk Depth and Wisp Tunnel render differently from 1.0.2 in main because of the Helix commit (not 1.1). Releasing 1.1.0 from main would ship that work in the app; tell me if 1.1.0 should come from a branch without it.
- Ocean's quieter palettes (Neon / Violet / Sunset) read close to each other in the wide shot: the palette is in the sun, sky and glints only, as asked. Say if you want the light stronger.

## Checklist
- [x] 0. Baseline: gates and numbers before 1.1 (cost, sync, flicker, motion, Lighthouse /live + landing, installer size); Voyage before stills and clips
- [x] A1. Shared modules: analysis, window picking, bar snapping, cut plans, strip, overlays → `src/export/`; studio uses them and still works
- [x] A2. Rust: Videos\sonora files (positional writes), Media Foundation AAC encoder, disk space, open folder
- [x] A3. Offline renderer: fixed-step, warm-up from the song's start, per-shot warm-ups, supersampling, compositor, WebCodecs H.264 + mp4 muxer
- [x] A4. Export screen: file (tags, artwork, album colours), section strip (bars, markers, three suggestions), formats, visual, output, live preview with safe zones, progress / estimate / cancel, open folder; menu + tray + shortcut
- [x] A5. Corner mark (always) + optional outro; rights line; D-entry
- [x] A6. Measurements: render speed, determinism, encoder choice logged; installer growth ≤ 3 MB
- [x] B1. Rust: record audio ring (no allocation in the callback), sample clock on frames, AAC stream
- [x] B2. Recorder: async readback, hardware encoder, indicator + time, disk-space warning, clean stop; HUD, controller, tray, shortcut
- [x] B3. A/V sync check with a click track in the harness (≤ 1 frame); pacing with recording on (no held frames), cost logged
- [x] C1. Title card (reel / cinematic), text overlays (timing, bar snap, position, size, style), now-playing card; fonts (brand + OFL, licences)
- [x] C2. Safe zones respected; preview = render
- [x] D1. Voyage before: stills (palettes × lights), wide-shot clips, frame times per preset
- [x] D2. Assets (CC0 / public domain) → KTX2/Basis, `ASSETS.md`, lazy loading on the site
- [x] D3. City: irregular farmland, forests, roads, hedgerows, farm buildings; buildings, streets, parks, windows
- [x] D4. Lighting: GGX, heightfield soft shadows, AO, atmospheric scattering; palette lives in the light
- [x] D5. Water: Gerstner bands, Fresnel sky reflection, crest SSS, fold/shore foam, depth colour, glints, ripples (City + Ocean)
- [x] D6. Budgets: frame time per preset, compile time, installer ≤ +25 MB; palette metrics recalibrated for City/Ocean
- [x] D7. After stills and clips; `npm run media`, palette thumbnails
- [x] E1. /live code split: shell first, styles + shaders on demand; Lighthouse desktop 90+, mobile 100; `test:live` extended (Export hidden on the web)
- [x] R. Full gates; review summary; `verify/review-1.1/index.html`; stop

# Batch 1.0.2 — album-art colours, controller view, license, reel studio, "I Wonder" trailer — shipped (v1.0.2; trailer A2 on the site)

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.
> Local-only media (songs, covers, renders, reels, trailer drafts): `local-media/` (git-ignored). Render scratch: `C:/Users/abdul/sonora-palette-frames/`, `C:/Users/abdul/sonora-reel-frames/` (outside OneDrive, deleted after).

## Summary

### Shipped (after "Ship it, trailer A2")
- **Release:** [v1.0.2](https://github.com/abdulaz06/sonora/releases/tag/v1.0.2), tag on `40ba24d`, published 2026-11-21 07:56 UTC by the release workflow: `sonora_1.0.2_x64-setup.exe` (17.6 MB) and `sonora_1.0.2_x64_en-US.msi` (18.9 MB), each with its `.sig`, and `latest.json` (version 1.0.2; its signatures match the `.sig` files, signed with the updater key whose id matches the pubkey in `tauri.conf.json`). Release notes: `DOCS/release-notes/v1.0.2.md`.
- **Website:** the Download button and `/download` point at 1.0.2: the landing page's Download buttons read "v1.0.2 · 17.6 MB · Windows 10 / 11" and link `releases/download/v1.0.2/sonora_1.0.2_x64-setup.exe`; `sonoravisuals.com/download` redirects (302) to the same installer. The site workflow redeployed on the release (`workflow_run`), after the push that put the trailer live.

### Trailer files ("I Wonder", window A2)
- **16:9 master** (local): `local-media/sonora-trailer-iwonder-1080p60.mp4`, 1080p60, supersampled 1.5× (rendered at 2880×1620), High quality, CRF 15, AAC 320k, 209 MB. 3,614 frames, none held or repeated before the lockup (3,132 of 3,132 distinct). Render folder: `local-media/trailer/final/16x9/` (plan, meta, cover).
- **9:16, full length** (re-rendered in portrait, not cropped): `local-media/trailer/final/9x16/reel.mp4`, 1080×1920 at 60 fps, supersampled 1.333×, 231 MB; 3,614 frames, all accounted for.
- **9:16, ~30 s cut** opening on the drop: `local-media/trailer/final/9x16-30s/reel.mp4`, 134 MB, 2,068 of 2,068 frames distinct. 18 bars (0:35.1–1:09.6): Silk Depth through the drop and his line, Voyage, Ink, Warp, Silk Flat, Voyage under the lockup.
- **Web** (in the site, ≤ 5 MB as before): `site/public/media/sonora-trailer.webm` (4.3 MB VP9) and `.mp4` (4.2 MB H.264), both 720p30; poster `sonora-trailer-poster.webp`. The lightbox starts muted and follows the page's sound toggle; its controls can unmute.
- **README clip:** `DOCS/assets/sonora-trailer.webp`, 8 s silent animated WebP, 1.5 MB.
- **YouTube thumbnail:** `local-media/youtube-thumbnail-iwonder.jpg` (1280×720).
- **Drafts and plans:** `local-media/trailer/drafts/` (A, B, C, A2 and every plan JSON). Rebuild any of them with `npm run reel -- <plan.json>`, or `scripts/trailer/trailer-a2.mjs` (env `ASPECT=9:16`, `CUT=1`, `SS`, `CRF`, `NAME`, `OUT`), then `node scripts/trailer/finalize.mjs <master>` for the web encodes, README clip and thumbnail.

### If the trailer ever has to come down (takedown)
The original demo-track trailer is still in the repo:
- `site/public/media/sonora-trailer-demo.webm`, `.mp4` and `-poster.webp`;
- `DOCS/assets/sonora-trailer-demo.webp`;
- the master `local-media/sonora-trailer-1080p60.mp4`.

To swap back:
1. `site/site.config.mjs`: `export const TRAILER = 'sonora-trailer-demo';` (one line: the landing page's video sources and poster follow it).
2. `README.md` line 15: `<img src="DOCS/assets/sonora-trailer-demo.webp" …>` and the link `https://sonoravisuals.com/media/sonora-trailer-demo.mp4` (alt text: "The sonora trailer: the drop of the demo track across Warp, Ink and Silk").
3. Optional: `git rm` the "I Wonder" files `site/public/media/sonora-trailer.webm`, `.mp4`, `-poster.webp` and `DOCS/assets/sonora-trailer.webp` (they then also disappear from the deployed site).
4. Commit and push: the site workflow redeploys in a few minutes.

On YouTube, take the video down or set it private; the original upload (the demo track) can stay.

### YouTube text ("I Wonder" trailer)
- Title: `sonora — see your music (trailer)`
- Description:
  ```
  sonora is a free music visualizer for Windows. It listens to whatever your PC plays and paints it live, in time with every beat: liquid ink, threads of light, flames, hyperspace and a flight through a 3D fractal, in nine palettes or in the colours of the album you're playing.

  Everything in this trailer was rendered by the engine itself, frame by frame, from the song's audio. Nothing was added but the cuts. Here it takes its colours from the cover of Graduation.

  music: Kanye West — I Wonder

  Download for Windows: https://sonoravisuals.com
  Try it in your browser: https://sonoravisuals.com/live
  How it works: https://sonoravisuals.com/engineering
  Source: https://github.com/abdulaz06/sonora
  ```
- Tags: `music visualizer, audio visualizer, visualizer, kanye west, i wonder, graduation, windows, webgl, rust, generative art, vj, sonora`
- Files: `local-media/sonora-trailer-iwonder-1080p60.mp4` and `local-media/youtube-thumbnail-iwonder.jpg`. For Shorts / Reels / TikTok: `local-media/trailer/final/9x16/reel.mp4` or the 30 s cut.

### Try it in the app (`npm run tauri dev`)
Dev builds now keep their own settings (`settings.dev.json`), so the first run shows the intro; your installed settings are untouched.
- **Album colours with Spotify:** play an album. The palette crossfades to the cover's colours over 2.5 s, with the now-playing toast. The next song from the same album changes nothing; an advert, a podcast without art, or a black-and-white cover leaves your own palette. The **Album** tile comes first in every palette picker (settings, the quick switcher, the controller); **A** toggles it; picking a palette (or 1–9) turns it off. Settings › Colour › "Colours from album art" has an (i) card with a picture. A new install has it on; updating from 1.0.1 keeps your palette and shows "new: colours from your album art." once (try it · ×).
- **Controller on a second display:** put the visual full screen on one display. The first time, the controller opens on the other display asking "control sonora from this screen?" Later: **R**, Settings › Set Mode › Controller, or the tray's "Controller (second screen)". In it: the live preview, now playing, Set Mode (on, next now, lock to the style, how often, calm ↔ driving, what it can choose), style / look / view, palettes with Album, responsiveness, glow, camera, the output display chooser, blackout and freeze, and every setting (the app's own sheet). Keys pressed there act on the visual. Closing it never touches the visual; unplugging the TV brings the visual back to a display that's there.
- **Neon drift:** palette 4 with Colour drift on. Neon now sways between −15° and +35° instead of turning all the way round; every phase passes every colour gate (1.0.1: 7 of 12), and the flicker gates pass as for the presets.

### Look at
- **Album colours:**
  - Review sheets: `verify/album/review-1…6.jpg`, one row per cover: the cover, its colour clusters, the palette, and a frame in each style.
  - The 52-cover test set: 51 synthetic covers plus Graduation. Black-and-white, grey and near-black-only covers fall back to your own palette.
  - Colour gates and flicker: **colour gates 47 of 47 palettes** in every style / look / view (the full run passed 46; the cyan cover missed Warp's chroma floor (0.093) by less than 0.001 and passes since its secondary is light cyan, `verify/album-cyan.log`). **Flicker: 807 runs** (`verify/album-rerun.log`): every run outside Silk passes once the lighter floor starts at orange (the bright orange cover in Ink Glow Depth: 2.58 → 2.00 swings/s; the seven palettes that floor touches re-gated in full, 133 runs, `verify/album-orange.log`). Worst passing run: Graduation in Ink Glow Depth, 2.42 swings/s (gate 2.5), clip ≤ 4.3%. Silk fails only its known drop-inversion step (0.64–0.75, flash-guarded; D68), as every preset does: all 162 Silk failures are step-only. Metrics: `verify/palettes/album/`, `album-orange/`.
- **Controller:** `verify/controller/controller-1366x768.png`, `-1440x900`, `-1920x1080`, `-settings.png` (the reused sheet), `-offer.png`, `-blackout.png`. Link checks: 25 fps preview, 17 ms latency, changes apply both ways, keys act on the output, closing it leaves the output running.
- **Album colours UI:** `verify/ui/settings-album-*.png`, `visual-album-*.png`, `visual-quick-album-*.png`.

### Gates, before → after (idle GPU for the timing ones)
| gate | result |
|---|---|
| Ink look and motion | pixel-identical to the pre-batch code: 120 / 120 frames each for Glow Depth, Marble Depth, Sumi Flat, plus Silk Depth and Wisp Tunnel (`verify/gates-1.0.2/identical.log`) |
| beat sync, flicker, motion (every style / look / view, `verify/gates-1.0.2/style/gates.log`) | 67 of 67 Ink / Silk / Wisp / Warp results identical to the 1.0.1-era log; Voyage within its usual run-to-run spread (step budget follows frame time); idle-GPU Voyage motion identical to before |
| dt sweep (Ink Marble Depth, 60 / 120 / 165 fps) | PASS (seen 100%, rise 23.4 / 24.1 / 24.7%, fine share 72%, pop p99 0.10–0.11) |
| frame cost (interleaved, 3 rounds, 1080p Medium) | unchanged: −0.06 to +0.09 ms in all 12 combos (`verify/gates-1.0.2/cost.log`) |
| controller preview cost | +0.003 ms (Ink Glow Depth), +0.042 (Voyage Void), +0.132 (Silk Depth) per output frame at 60 Hz; gate ≤ 0.3 |
| pacing with the preview on | match and 1/2: 0 held frames, off and on, three interleaved rounds |
| palette colour gates | presets unchanged (no preset slot changed); Neon drift 12 / 12 phases; album set: 47 / 47 palettes pass the colour gates; flicker clean apart from Silk's known inversion step |
| Lighthouse | /live 100·100·100·100 mobile, 47·92·100·100 desktop (unchanged; the app shell's load); landing 99 mobile, 100 desktop; after the trailer swap: landing 99 mobile, 100 desktop; /live 97–100 mobile, 46–48 desktop over two runs (the usual spread; the swap only touches the landing page's lightbox) |
| tests | `npx tsc --noEmit` clean, `cargo clippy` clean, `npm test` 47 passed |
| desktop build | `npm run tauri build`: NSIS 17.6 MB + MSI 19.0 MB; the release exe opens its window and migrates a 1.0.1 settings file to v9 as designed (your file restored afterwards) |

### Reel studio
`npm run studio` (http://localhost:5300/studio.html) and `npm run reel -- <plan.json>` / `--queue`; the guide is `DOCS/REELS.md`. Demo outputs in `local-media/reels/out/`, each checked after an Instagram-like re-encode (SSIM vs the master):
- `2026-11-21-demo-song`: Silk Depth in album colours, 0:26.7, 29.5 s, with the toast. SSIM 0.91.
- `2026-11-21-demo-beatswitch`: Ink Glow → Voyage Void on the drop at 1:35.4. SSIM 0.97.
- `2026-11-21-demo-showcase`: Warp, a palette per bar. SSIM 0.62: Warp is Instagram's worst case (see below).
- `2026-11-21-origin-story`: the seven cards. SSIM 0.95.
- `2026-11-21-carousel`: the five slides, 1080×1350.

Each folder has `reel.mp4`, `reel-silent.mp4`, `cover.jpg`, `caption.txt` and `meta.json` (with the Instagram music start). Portrait framing checks: `verify/reels/portrait/`. Studio screenshots: `verify/reels/studio/`.

### "I Wonder" trailer drafts (`local-media/trailer/drafts/`, `DRAFTS.txt` has the full cut lists)
- **A** 0:21.0–1:21.2: the intro, the beat's first entry at 0:35.1, the verse. The planner's top pick: the strongest build → release arc.
- **B** 1:21.2–2:21.4: the second drop at 1:35.4.
- **C** 2:32.9–3:33.8: the late build and the last drop at 2:55.5.
- **A2** (after your notes): Wisp Flat → Silk Depth planet through the drop until his first line ends → Voyage Void at 0:42.7 → Ink Glow → Warp → Silk Flat → Voyage under the lockup. One colour family (Graduation's purple-pink, no yellow) for every style. Every shot warmed up from the song's start. 1080p60 High: 3,614 frames, none held or repeated before the lockup.

All have all five styles, cuts only on bar lines, a style label at each change, the toast at the start and once near the end, and the lockup over the last four bars.

### Unsure / for your eyes
- **Silk's drop response in A2:** holding Silk through the drop now shows its own drop inversion (bone for about 3 s). It's how Silk answers drops in the app. I kept it; I can switch it off for the trailer only.
- **Warp and Instagram:** a Warp-only reel keeps SSIM 0.62 after Instagram's re-encode (other styles 0.91–0.97). Softening it first made it worse. Extra dither didn't help any style either, so the export adds none. In trailers at full quality and in this palette Warp looks much better than in the drafts; in reels, use it as a short moment.
- **The "first sentence" cut:** the DSP's vocal detector doesn't fire on this track, so I took it from the voice band: his line ends about 0:41.0, quiet until 0:43.2, and the cut is on the bar at 0:42.7. If you'd rather it land at 0:40.85 (the bar at 19.9 s, on the line's last syllable), it's a one-number change.
- **Album colours rules that changed after the gates:** orange-to-teal primaries sit on a lighter floor (Ink Glow Depth flicker, as Aurora and Acid); far cover accents are capped at 100° from the primary (beyond that they whitened Wisp); a cover's cyan secondary is kept light. Graduation's palette moved by one degree.
- **Pacing measurements on a busy desktop:** two headed runs gave erratic held frames on different caps regardless of the preview; quiet interleaved A/B runs were clean. Worth a glance at the FPS readout (P) during your own test.
- **Another session worked in this checkout** during the batch (the /live picker fix, the story on the site): I committed by path and rebased before pushing; our decisions are numbered D81 (theirs) and D82–D85 (mine).

### Reply
Abdul: "Ship it, trailer A2". Release, final trailers and the site swap: "Shipped" at the top of this summary.

## Checklist
- [x] 0 Read CLAUDE.md, README, log, decisions, DOCS/16 §8, brand, colour engine + palette harness, now playing, Set Mode, settings, UI kit, trailer + media scripts; `.claude/settings.json` attribution off; committed the previous session's site stylesheet split (checked /live and / on the production build)
- [x] A1 Neon Auto Drift: drift window for wide-hue palettes, turn sweep in 5° steps, drift + flicker gates (D82)
- [x] A2.1 Extraction (OKLab k-means, area × chroma ranking) + palette builder through the OKLCH rules; unit tests
- [x] A2.2 Engine + controller: album palette crossfade (~2.5 s), same-album no-op, fallbacks (no cover, ads, podcasts, B&W), Auto Drift paused, Set Mode, Sumi paper bone
- [x] A2.3 UI: Album tile first (settings, quick switcher), cover thumbnail, greyed hint; setting + (i) card with picture; settings v9 (new installs on, existing users off + one-time toast)
- [x] A2.4 Web /live: embedded artwork from dropped files (ID3 APIC, MP4 covr, FLAC picture)
- [x] A2.5 Test set ≥ 40 covers (synthetic + local real), palette matrix + flicker for every album palette, review sheet
- [x] A3.1 Controller window (Tauri second window): state link, commands, keyboard forwarding, open from Set Mode / tray / shortcut, one-time offer on a second display
- [x] A3.2 Preview: GPU-side downscaled snapshot (createImageBitmap; the PBO + fence readback kept as an option) streamed to the controller; cost ≤ +0.3 ms, pacing unchanged, 20–30 fps, < 150 ms latency (measured)
- [x] A3.3 Controller UI: preview, now playing, Set Mode (on, lock style, next, interval, styles, calm/driving bias), style/look/view, palettes + Album, responsiveness / glow / camera, output display, blackout / freeze, all settings (reused sheet); screenshots at laptop sizes
- [x] A3.4 Output safety: closing the controller never touches the output; unplugging the TV brings the output back (runtime safety net)
- [x] A4 LICENSE (PolyForm Noncommercial 1.0.0), SPDX fields, README + site footer, third-party notices
- [x] A5 Full app gates (sync, flicker, motion, pop, jaggedness, dt sweep, pacing, palette gates, cost) before/after; `npm run tauri build` runs
- [x] B1.1 Reel studio: song analysis strip, window picking (drops, drag, presets, bar snap, 3 suggestions), 9:16 live preview + safe zones
- [x] B1.2 Formats (Song, Beat switch, Showcase, Styles tour, Album colours), portrait framing for every style / look / view (screenshots)
- [x] B1.3 Offline render (High, supersampled 1080×1920 60 fps, 8 s pre-roll), encodes, outputs, Instagram-like re-encode check, per-style export tuning, queue
- [x] B1.4 House style (title, style line, mark, text modes, now-playing toast, optional style labels at style changes), caption template
- [x] B1.5 Launch templates (origin story reel, 5-slide carousel), DOCS/REELS.md
- [x] B2 "I Wonder": analysis, three windows, cut plans (all five styles; Silk Depth planet on builds and Voyage Void on drops lead; Ink / Warp / Wisp at least one clear moment each), now-playing overlay, style labels, three low-res drafts in `local-media/trailer/drafts/`
- [x] R Review summary at the top of this section → stop and wait
- [x] S1 After "Ship it, trailer A2": album rules re-gated (cyan secondary, floor from orange), trailer variants (portrait, 30 s cut)
- [x] S2 Release 1.0.2: versions, release notes, tag, installers + signatures + latest.json, site Download and /download
- [x] S3 Final trailers: 16:9 1080p60 master, web encodes, 9:16 full and 30 s cut in portrait, README clip, YouTube thumbnail
- [x] S4 Site and README on the "I Wonder" trailer (sound off by default, the demo trailer as a one-line fallback, swap-back documented); Lighthouse re-run; YouTube text

## Notes

- **Coordination (Abdul, mid-batch):** another instance works in this same checkout (the /live style-picker fix, the story on the site). Before every push: fetch, and rebase onto origin/main if it moved (resolve conflicts keeping both sides' intent); commit only my own files by path, never stash or reset (their uncommitted edits live in the same tree). No /live picker changes until that fix is on main (my /live change, file tags → now playing in `playData`, is outside the picker and was committed before the note). The GPU is shared: timing-sensitive gates (frame cost, pacing, Voyage motion) only while no other render or gate job runs; re-run any that may have overlapped.
- **A1 result (D82):** exact-turn sweep of Neon (`verify/palettes/neon-turns/`): every turn from −20° to +40° passes every colour gate; −25° (Warp chroma 0.088) and +45° (0.0926 < 0.093) fail. Window −15°…+35° (Warp ≥ 0.100). The windowed drift sweep (`verify/palettes/drift-neon-window/`, 12 phases × 19 combos × 2 tracks): **12 of 12 phases pass** (1.0.1: 7 of 12). Flicker gates for those phases: see A5.
- **Dev builds and the real settings file:** the first `tauri dev` runs of this batch read and migrated Abdul's installed settings (v8 → v9; the one-time album toast consumed). Restored to v8 by hand (backup `%APPDATA%/com.abdul.sonora/settings.backup-devtest-v9.json`); debug builds now use `settings.dev.json`.
- **Controller preview technique (D84):** first fenced PBO readback: 0.6–0.8 ms of main-thread time per output frame in the desktop app (clientWaitSync and getBufferSubData are synchronous round trips in Chromium). A GPU-side `createImageBitmap(canvas, resize)` snapshot handed to the encoder worker: 0.03–0.05 ms per frame, preview 22–23 fps (now 25 with interval-stepped due times), 25–28 ms latency (desktop dev build, other GPU jobs running). The PBO path stays as `mode: 'pbo'` for comparison. Definitive cost and pacing numbers: A5 (idle GPU).
- **Timing gates, idle GPU (A3.2 / A5; `verify/gates-1.0.2/timing.log`, `pacing-ab.log`), re-run after the other session's GPU work stopped:**
  - *Controller preview cost* (1080p, synced frame cost, 5 interleaved rounds, the tap capturing every frame / 2nd / 6th; the real rate is every 2.4th frame at 60 Hz, every 6.6th at 165 Hz): Ink Glow Depth 1.72 ms → +0.003 ms per frame at 60 Hz (+0.001 at 165 Hz); Voyage Void 2.80 ms → +0.042 (+0.015); Silk Depth 2.56 ms → +0.132 (+0.048). Gate ≤ +0.3 ms: **PASS** everywhere.
  - *Pacing with the preview tap on* (headed, the real display, interleaved off / on, three rounds each): match display and 1/2 hold **0 frames off and on** in every round (one held frame in 1,880 on one preview run). Two earlier headed runs gave erratic holds on different caps (match passing, then failing; 1/2 failing, then passing) regardless of the tap: desktop / compositor interference while other windows were busy, not the engine.
  - *Preview rate and latency:* 25 fps (due times step by the interval), 15–28 ms latency in the browser link check and the desktop dev build (gate < 150 ms).
  - *Voyage motion:* identical to the 1.0.1-era log (fine share 76 / 78 / 76%, background step 0.020–0.032): Voyage has always sat above the generic 45% fine-share gate; no change.
  - *dt sweep* (Ink Marble Depth, planet, the private song at 20 s): 60 / 120 / 165 fps agree (seen 100%, rise 23.4 / 24.1 / 24.7%, fine share 72% each, pop p99 0.10–0.11): **PASS**.
- **Album colours test set (A2.5):** 51 synthetic covers (`scripts/album-covers.py` → `local-media/covers/test/`) + the Graduation cover. Extraction through the app's own path (`scripts/album-set.mjs`, harness): 47 of 52 give a palette; no palette (the chosen one stays) for both black-and-white covers, the grey photo, white-with-black-type, black-with-white-type and the dim violet near-black. Three rules refined from it (D83): yellow → gold not lime, gold accent on magenta kept (Graduation: magenta 343°, purple 320°, gold accent), cyan accents stay light cyan.
- **Bar grid:** drops and breakdowns re-anchor the bar grid (the event layer reports a drop ~0.2 s after its hit); "I Wonder"'s first drop starts mid-bar (a phrase shift), so every drop now lands on a bar line.
- **Ship order (after "Ship it, trailer A2"):** the album rules changed twice after the gates (cyan secondary, floor from orange), so the tag waited for the full album flicker run and the two re-gates; main was pushed first (the site went live with the trailer, CI green), then `v1.0.2` was tagged on the same commit once every gate was clean. Lighthouse ran on an idle GPU after the gates (no renders running). The engineering page no longer lists Neon's drift as a known gate miss.
- **Trailer rules (Abdul, mid-batch):** every candidate shows all five styles; Silk Depth (planet camera) carries the builds and Voyage Void the big drops, with the most screen time; Ink, Warp and Wisp each get one clear moment where the music suits them; cuts only on bar lines, never faster than the music. Style labels (`silk · depth`, lowercase IBM Plex Mono, Bone ~60%, one fixed corner inside the safe zones, same in 16:9 and 9:16; 0.3 s in, ~1.5 s hold, out; never over the now-playing toast or the lockup) on the drafts, and as a reel-studio option.

# Website, live demo, trailer, hosting — done, live on sonoravisuals.com

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.
> Site: `site/` (Astro, static). Review output: `verify/site/` (git-ignored). Trailer master: `local-media/` (git-ignored).

## Summary

**Live URL:** **https://sonoravisuals.com** (`www` redirects to it; D80). The site workflow deploys it to the Vercel project `sonora`, whose Root Directory is `site` (the workflow runs the CLI from the repository root for that). The repo homepage points there. Before it went live everything was verified on the local production build (`cd site && npm run build && npm run preview`, http://localhost:4321).

### Done by hand (kept for reference)
1. **Vercel login and link** (from the repo):
   ```
   cd site
   npx vercel login            # browser opens; sign in (GitHub is easiest)
   npx vercel link             # links the project `sonora` (Root Directory: site)
   cat .vercel/project.json    # PowerShell: type .vercel\project.json → note "orgId" and "projectId"
   ```
   If `link` offers to connect the GitHub repository, either answer is fine: `site/vercel.json` turns Vercel's own Git builds off (they would fail: no Rust there). The site's address is `SITE_URL` in `site/site.config.mjs` plus the Sitemap line in `site/public/robots.txt`.
2. **A Vercel token:** https://vercel.com/account/tokens → Create (your account, 1 year) → copy it.
3. **Three GitHub secrets** (repo root):
   ```
   gh secret set VERCEL_TOKEN                   # paste the token
   gh secret set VERCEL_ORG_ID --body <orgId>
   gh secret set VERCEL_PROJECT_ID --body <projectId>
   gh workflow run site.yml                     # first production deploy; the run summary shows the URL
   ```
   From then on: pushes to `main` that touch `site/` or the engine deploy to production, every release redeploys (so `/download` and the button move to the new installer at once), a daily run refreshes it, and other branches get preview URLs.
4. **Web Analytics** (cookieless, no banner): Vercel → project → Analytics → Enable. The script is already in production builds only.
5. **Repo homepage:** `gh repo edit --homepage https://sonoravisuals.com` (done; the README links it too).
6. **Custom domain:** `sonoravisuals.com` is the primary domain in Vercel → project → Settings → Domains, with `www` redirecting to it (308). `SITE_URL` in `site/site.config.mjs` and `site/public/robots.txt` match.
7. **YouTube** (you upload): `local-media/sonora-trailer-1080p60.mp4` (58.95 s, 1080p60, H.264 + AAC 256k, 169 MB), thumbnail `local-media/youtube-thumbnail.jpg` (1280×720).
   - Title: `sonora — see your music (trailer)`
   - Description:
     ```
     sonora is a free music visualizer for Windows. It listens to whatever your PC plays and paints it live, in time with every beat: liquid ink, threads of light, flames, hyperspace and a flight through a 3D fractal, in nine palettes.

     Everything in this trailer was rendered by the engine itself, frame by frame, on an original demo track made for sonora. Nothing was added but the cuts.

     Download for Windows: https://sonoravisuals.com
     Try it in your browser: https://sonoravisuals.com/live
     How it works: https://sonoravisuals.com/engineering
     Source: https://github.com/abdulaz06/sonora
     ```
   - Tags: `music visualizer, audio visualizer, visualizer, windows, wasapi, webgl, rust, webassembly, generative art, vj, music visualization, sonora`
   - Afterwards you could point the README's trailer link at the YouTube URL.
8. **LICENSE:** the repo still has none, so legally nobody may reuse the code. I didn't invent one. Pick one (MIT if you want it open, or keep "all rights reserved") and add it.

### Lighthouse (local production build; Lighthouse 13.6 in Edge with the GPU; performance · accessibility · best practices · SEO)
| page | mobile | desktop |
|---|---|---|
| landing `/` | 96 · 100 · 100 · 100 (FCP/LCP 0.8 s, TBT 230 ms, CLS 0; runs ranged 96–100) | **100 · 100 · 100 · 100** (FCP/LCP 0.3 s, TBT 0, CLS 0; three runs in a row) |
| `/engineering` | 100 · 100 · 100 · 100 | 100 · 100 · 100 · 100 |
| `/live` | 100 · 100 · 100 · 100 (phones get the fallback page) | 47 · 92 · 100 · 100 (LCP 4.0 s, TBT 2.5 s: the whole app shell, the WASM analyser and the first shader compiles on load; accessibility: the app's level meter lacks `aria-valuenow` and its dimmed menu text behind the picker; app code left untouched) |

Reports: `verify/site/lighthouse/<page>-<form>.report.html`. Run again with `bash site/scripts/lighthouse.sh` against `npm run preview`.

### Where to look
- **Screenshots:** `verify/site/shots/`: every page at 1440×900, 1920×1080 and 390×844 (the landing page one shot per section with the live engine; `*-full.jpg` full pages). Sheets: `verify/site/sheet-1920.jpg`, `verify/site/mobile-sheet1.jpg`, `mobile-sheet2.jpg`.
- **Scroll-through video:** `verify/site/scroll-through-1440.webm` (desktop, live engine, every section).
- **Trailer:** master `local-media/sonora-trailer-1080p60.mp4`; web `site/public/media/sonora-trailer.webm` (4.4 MB VP9) and `.mp4` (4.1 MB H.264), both 720p30, behind the hero's and Set Mode's "Watch the trailer"; README `DOCS/assets/sonora-trailer.webp` (2.9 MB, the first drop). Contact sheets: `verify/site/trailer-contact.jpg`, `trailer-build.jpg`.
- **Checks:** `verify/site/`: `reduced-motion-silk.jpg`, `nowebgl-landing-warp.jpg`, `nowebgl-live.jpg`, `live-mic-denied.jpg`, `live-tab-denied.jpg`, `live-demo-playing.jpg`; Lighthouse reports in `verify/site/lighthouse/`; app gates in `verify/site/gates/gates.log`.

### What's on the site
- **Landing** (`/`): the hero runs the live engine (Ink Glow Depth, Ocean) over a poster that is the engine's exact first frame; "it hears the song" has a live signals board (kick, snare, hats, bass, build, drop, breakdown, big hit, track change, tempo, section, intensity, timeline) driven by the real frames and event layer; five full-screen style sections with live look / view chips; nine palettes cycling, 24 custom hues and Auto Drift; Set Mode switching live with a log of why; real app screens; how it works; download with requirements and the SmartScreen note; footer (Coming to Steam, GitHub, version, © Abdul, the privacy line). Sound is off by default; the toggle plays the demo in sync.
- **/live:** the app's own shell (menu, detail, HUD, settings with (i) cards, Set Mode, keys) on the WASM analyser, with a picker for the demo track, a file (or drop), the microphone or a browser tab; plain advice when access is denied or sharing is cancelled; phones and browsers without WebGL 2 get engine recordings and an explanation.
- **/engineering:** the case study, with numbers from DECISIONS and this log, five real images (slow-motion evidence, 60 vs 165 fps, Voyage palettes) and an event timeline of the demo track built from the real events.
- `/download` → the latest installer (a real 302 on Vercel, resolved at build time; the buttons refresh client-side from the GitHub API, cached in sessionStorage), `/404`, sitemap, robots, canonical URLs, OG/Twitter images per page, favicons from the Glint.

### Measurements
- **Demo frames:** 4,399 frames (73.32 s), 153 KB, 23 signals; the events on the quantised frames match the unquantised ones. Demo audio 647 KB Opus / 726 KB AAC, loaded only when sound is turned on.
- **First load:** HTML with inline CSS, two fonts and the 17 KB poster; the landing script is 16 KB gzipped; the engine chunk (~80 KB gzipped) loads after first paint.
- **Shader warm-up (D76):** first creation Voyage 3.1 s, Wisp 0.6 s, Silk 0.4 s; from the cache 14–57 ms. The worker compiles everything but Voyage before the page goes live (live about 5 s after load here); Voyage compiles while nothing live is on screen, or behind its own loop.
- **Pacing (headed Edge, mouse-wheel scroll through every section and back up, live engine):** 1,073 rendered frames, median 5.6 ms, p99 22 ms; 3 frames of 50–72 ms, each at the black midpoint of a style crossfade, where the next style's GPU resources are built (14–57 ms even from the program cache). A second run: one frame over 34 ms (44 ms, Ink re-created when scrolling back up from Silk). The page scroll itself runs on the compositor and never waits for the canvas. Main-thread long tasks on load (desktop): one, 108 ms, creating the engine about 6 s in.
- **App unchanged:** `npx tsc --noEmit` clean, `npm test` 23 passed, `npm run test:smoke` all pass; style gates (`scripts/style-gates.sh`, sync / flicker / motion, all 15 style · look · view combos, `verify/site/gates/gates.log`): sync and flicker identical to the 1.0.1 log in every combo; motion identical for Ink, Silk within ±0.01, Wisp equal to the palette sprint's signed-off summary (Flat 50 / 72%; the log on disk predates its final Wisp tweak), Voyage varies run to run (its raymarch step budget follows measured frame time, and other GPU work ran alongside). Definitive check: the same Ink Glow Depth and Wisp sequences rendered with the pre-site renderer and with the current one are byte-identical (30 frames each). The one engine change (`maxPixelRatio`) is a no-op unless a page passes it.

### Unsure / for your eyes
- **The live engine fades in about 6 s after load**: it waits 2 s, then compiles every style in a worker before showing anything (the poster is its exact first frame, so the fade doesn't jump). The alternative was multi-second freezes the first time you scroll into Voyage or Wisp. Why it waits: while the worker compiles, the GPU process is busy, and the browser's teardown of the previous page's compositor (about 1 s after navigating) blocked the main thread for up to 0.9 s behind it (found in a trace; desktop Lighthouse was 72–93 before, 100 since).
- **Scrolling in the first seconds, while the worker compiles, can still hitch** if something repaints; after that, scrolling between sections measured clean apart from one frame per style switch (above).
- **/live scores lower on desktop performance by nature** (the app shell, the WASM analyser and its first compiles all on load); it's fully usable, and phones get the fallback.
- **The landing's Set Mode never picks Sumi** (a bone page between dark sections jarred); Sumi is one chip away in the Ink section, where the nav turns solid so it stays readable.
- **Silk's app thumbnail and loop catch its drop inversion** (white frames). The site uses its own Silk loop and still, cut from the trailer, for the phone and reduced-motion fallbacks. Worth re-rendering the app's Silk media at a calmer moment some day (`npm run media`).
- **The demo's intro reads as a "breakdown"** to the event layer when the track loops (a calm section after a full song). It's the real output, so the board shows it.
- The README links the website and the trailer now; both answer once you've deployed.

### Recommended next steps
1. Deploy (steps above), then set the repo homepage and enable Analytics.
2. Upload the trailer to YouTube and point the README's trailer link at it.
3. Choose a LICENSE.
4. A custom domain: one config line plus Vercel's Domains screen.
5. Code signing (removes the SmartScreen step from the site and the README), then the Steam page.

## Checklist
- [x] 0 Read CLAUDE.md, README, sprint log, decisions, DOCS/16 §8, brand, catalog, media manifest, web entry; attribution off in `.claude/settings.json`
- [x] 1.1 `site/` Astro scaffold importing the engine from `../src` (no fork), brand tokens, self-hosted fonts
- [x] 1.2 Demo track `demo-sonora` (generator), recorded frames via the WASM DSP (`site/scripts/prepare-demo.mjs`), Opus + AAC encodes
- [x] 1.3 Landing: hero, signals board, five style sections, palettes, Set Mode, app, how it works, download/footer; one engine handed between sections; shader prewarm in a worker
- [x] 1.4 Hero poster from the engine's own first frame (`site/scripts/poster.mjs`); app screens from the web build (`site/scripts/app-shots.mjs`)
- [x] 2 /live (the app shell in the browser: demo / file / mic / tab), banners, fallbacks, permission advice
- [x] 3 /engineering (real numbers and images from the logs)
- [x] 4 Download: build-time release, client refresh, `/download` redirect; Vercel deploy workflow; vercel.json
- [x] 5 Trailer (harness, 1080p60), web encodes ≤ 5 MB, README WebP ≤ 3 MB, YouTube steps
- [x] 6 SEO: OG/Twitter images, favicon/icons, sitemap, robots, canonical
- [x] 7 Verify: shots (3 sizes × pages), scroll video, Lighthouse, pacing, reduced motion, no-WebGL, permission denial, links, app gates
- [x] 8 README; summary at the top of this section
- [ ] 9 (yours) Vercel login + link + secrets → first deploy; repo homepage; Analytics; YouTube; LICENSE

## Notes
- Scripts (all in `site/scripts/`): `prepare-demo.mjs` + `record-demo.ts` (demo frames and audio, every build), `release.mjs` (latest release, every build), `poster.mjs`, `app-shots.mjs`, `eng-images.mjs`, `og.mjs`, `trailer.mjs`, `shots.mjs`, `verify-site.mjs`, `lighthouse.sh`.
- Decisions D73–D79.


# Palette overhaul + 1.0.1 — shipped

**Release:** https://github.com/abdulaz06/sonora/releases/tag/v1.0.1 — NSIS + MSI installers (unsigned), their updater signatures, and `latest.json` (version 1.0.1, both platform URLs on v1.0.1, signatures identical to the uploaded `.sig` files, signed with key EB16D8600B108A21 — the key and endpoint a 1.0.0 install checks, so "Check for updates" offers 1.0.1). Release and CI workflows green.

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.
> Frames: `C:/Users/abdul/sonora-palette-frames/<set>/` (outside OneDrive, delete at the end); sheets + metrics: `verify/palettes/<set>/`.

## Summary

**Look first:** `verify/palettes/review/` — `before-after.jpg` (every style / look / view, the 1.0 palettes left, the new set right), `voyage-before-after.jpg` (all three backdrops), `palette-<name>.jpg` (each palette in every style / look / view, two songs), `ink-before-after.jpg` (the only two Ink colour changes), `clips/<style>.mp4` (the same seeded passage once per palette, labelled 1–9) and `clips/drift-cycle-ink-glow-depth.mp4` (one full Auto Drift turn at 2×). In the app: keys 1–9.

### The set (OKLCH L C h; DOCS/16 §8)
| # | Palette | bg | primary | secondary | accent | highlight | notes |
|---|---|---|---|---|---|---|---|
| 1 | Ocean | .133 .014 284 | .572 .174 262 | .457 .174 294 | .770 .121 195 | .793 .099 232 | v0.1, unchanged |
| 2 | Aurora | .16 .022 200 | .66 .16 158 | .62 .11 195 | .62 .22 315 | .88 .12 170 | reworked: teal-green core, orchid accent |
| 3 | Ember | .142 .010 33 | .626 .198 37 | .655 .131 70 | .522 .173 17 | .847 .155 89 | v0.1, unchanged |
| 4 | Neon | .14 .012 302 | .669 .280 328 | .871 .148 195 | .952 .203 110 | .687 .200 353 | v0.1; bg .125 → .14 (Glow Depth flicker) |
| 5 | Crimson | .139 .012 6 | .591 .228 21 | .608 .167 38 | .627 .221 345 | .683 .174 28 | v0.1, unchanged |
| 6 | Solar | .15 .02 60 | .68 .155 68 | .63 .18 48 | .66 .22 355 | .90 .13 80 | Gold reworked: amber, never olive |
| 7 | Violet | .139 .012 308 | .548 .230 302 | .554 .199 328 | .490 .206 276 | .702 .178 313 | v0.1, unchanged |
| 8 | Sunset | .14 .025 330 | .64 .24 355 | .55 .24 315 | .72 .18 55 | .86 .09 50 | new |
| 9 | Acid | .16 .028 150 | .64 .21 145 | .70 .20 132 | .60 .24 280 | .86 .15 165 | new (ultraviolet accent, not magenta) |

Duotones gone; saved choices migrate by name (settings v8: Gold → Solar, Ember / Black → Ember, Crimson / Black → Crimson, Cold / Black and Ivory / Black → Ocean; custom hue and drift kept).

### Colour metrics, final set (content chroma · grey share; thresholds calibrated on the 1.0 palettes)
Every palette passes every colour gate (chroma, grey, off-palette, olive, exposure vs Ocean, separation) in all 19 combos, and every flicker / blown-out gate on dense-128 at Punchy (Silk's deliberate inversion cut excepted, unchanged from 1.0: 1-frame step 0.64–0.77 for every palette). Sumi and paper looks are ink on bone by design (low chroma for every palette, as in 1.0).

| combo | Ocean | Aurora | Ember | Neon | Crimson | Solar | Violet | Sunset | Acid |
|---|---|---|---|---|---|---|---|---|---|
| ink-glow-depth | 0.092 · 8% | 0.090 · 8% | 0.118 · 8% | 0.130 · 9% | 0.146 · 8% | 0.103 · 8% | 0.144 · 8% | 0.133 · 8% | 0.116 · 8% |
| ink-glow-flat | 0.089 · 8% | 0.087 · 9% | 0.114 · 8% | 0.126 · 9% | 0.140 · 8% | 0.099 · 8% | 0.140 · 8% | 0.129 · 8% | 0.113 · 9% |
| ink-marble-depth | 0.120 · 0% | 0.116 · 0% | 0.136 · 0% | 0.196 · 0% | 0.167 · 0% | 0.110 · 0% | 0.168 · 0% | 0.171 · 0% | 0.158 · 0% |
| ink-marble-flat | 0.120 · 0% | 0.116 · 0% | 0.137 · 0% | 0.196 · 0% | 0.167 · 0% | 0.110 · 0% | 0.169 · 0% | 0.171 · 0% | 0.158 · 0% |
| ink-sumi-depth | 0.007 · 100% | 0.008 · 100% | 0.009 · 100% | 0.008 · 100% | 0.009 · 100% | 0.009 · 100% | 0.008 · 100% | 0.009 · 100% | 0.008 · 100% |
| ink-sumi-flat | 0.008 · 100% | 0.008 · 100% | 0.009 · 100% | 0.009 · 100% | 0.009 · 100% | 0.009 · 100% | 0.008 · 100% | 0.009 · 100% | 0.009 · 100% |
| ink-glow-flat-light | 0.039 · 63% | 0.036 · 62% | 0.053 · 53% | 0.063 · 54% | 0.060 · 50% | 0.047 · 53% | 0.053 · 55% | 0.063 · 50% | 0.043 · 56% |
| ink-marble-flat-light | 0.075 · 5% | 0.079 · 1% | 0.092 · 0% | 0.136 · 0% | 0.112 · 0% | 0.073 · 1% | 0.107 · 0% | 0.117 · 0% | 0.102 · 0% |
| ink-sumi-flat-dark | 0.006 · 98% | 0.012 · 97% | 0.011 · 97% | 0.008 · 98% | 0.011 · 98% | 0.015 · 97% | 0.008 · 98% | 0.013 · 98% | 0.019 · 97% |
| silk-flat | 0.077 · 27% | 0.084 · 30% | 0.093 · 27% | 0.142 · 26% | 0.123 · 26% | 0.076 · 31% | 0.120 · 26% | 0.099 · 26% | 0.117 · 27% |
| silk-depth | 0.080 · 25% | 0.089 · 25% | 0.095 · 25% | 0.143 · 25% | 0.124 · 25% | 0.083 · 25% | 0.124 · 25% | 0.104 · 25% | 0.120 · 25% |
| silk-flat-light | 0.024 · 81% | 0.026 · 81% | 0.029 · 81% | 0.040 · 80% | 0.035 · 80% | 0.028 · 81% | 0.035 · 80% | 0.034 · 80% | 0.037 · 80% |
| wisp-flat | 0.073 · 8% | 0.080 · 11% | 0.103 · 1% | 0.111 · 2% | 0.125 · 1% | 0.085 · 10% | 0.120 · 0% | 0.091 · 12% | 0.098 · 2% |
| wisp-ground | 0.066 · 9% | 0.066 · 16% | 0.089 · 2% | 0.093 · 7% | 0.113 · 1% | 0.072 · 8% | 0.110 · 1% | 0.079 · 8% | 0.084 · 4% |
| wisp-tunnel | 0.070 · 3% | 0.063 · 11% | 0.095 · 1% | 0.085 · 3% | 0.124 · 0% | 0.076 · 3% | 0.119 · 1% | 0.084 · 3% | 0.082 · 3% |
| warp | 0.110 · 1% | 0.094 · 1% | 0.118 · 1% | 0.114 · 4% | 0.148 · 0% | 0.110 · 1% | 0.155 · 0% | 0.158 · 1% | 0.140 · 0% |
| voyage-void | 0.094 · 4% | 0.078 · 8% | 0.113 · 1% | 0.121 · 6% | 0.149 · 1% | 0.090 · 3% | 0.144 · 3% | 0.131 · 2% | 0.110 · 3% |
| voyage-city | 0.092 · 4% | 0.077 · 7% | 0.109 · 0% | 0.109 · 6% | 0.143 · 0% | 0.091 · 2% | 0.137 · 3% | 0.125 · 1% | 0.106 · 2% |
| voyage-ocean | 0.098 · 2% | 0.076 · 7% | 0.109 · 1% | 0.109 · 6% | 0.145 · 0% | 0.092 · 2% | 0.145 · 1% | 0.133 · 1% | 0.108 · 2% |

### What changed in each style's colour mapping, and why
- **Voyage (D69):** the stone was `mix(grey 0.64, tint, 0.42)` — 0.06–0.11 chroma for any palette, and an RGB average of a distant primary / secondary (Aurora, Neon) cancelled to grey. Bands now pick between the core colours with a chroma-keeping blend, the tint is normalised to a fixed value (78% of the albedo, ±10% value with the bands so the forms read), the nebula uses the core colours, and the sea / crest light take the secondary. Ocean: chroma 0.055–0.063 → 0.092–0.098, grey 12–20 → 2–4%, frame brightness +0.01–0.02. Aurora grey 57 → 8%, Neon 44–48 → 6%.
- **Wisp (D70):** the smoke's per-channel `1 − exp` greyed dense coloured trails; half of a hue-preserving version is blended in: grey Ocean Flat 21 → 8%, Tunnel 8 → 3%, at the same brightness.
- **Ink (signed off):** no slot changes for the presets. A derived `shade` slot (the primary's dark tone) feeds Marble on paper: identical to primary × 0.55 for every palette except golds, which it turns amber (Solar there was mustard-olive; stills in `ink-before-after.jpg`). Neon's background lift is the other Ink-visible change (invisible in the stills, fixes Glow Depth flicker).
- **Silk, Warp:** no mapping change (already saturated; their numbers are identical).
- **Custom hue / Auto Drift / crossfades (D71):** OKLCH everywhere; the RGB crossfade dipped to grey in 6 of 36 preset pairs (Ocean ↔ Solar to chroma 0.008), the OKLCH one never below 0.103.

### Gates at Ocean, 1.0 → now (`verify/palettes/gates/baseline-ocean.log`, `…/new-ocean.log`)
| look · view | sync house / song | flicker swings · step · blown-out | fine share house / song | bg step p99 |
|---|---|---|---|---|
| Ink (all six) | identical (Glow 100/100, Marble 100/96, Sumi regional 100) | identical | identical | identical |
| Silk Flat / Depth | 91/96 · 91/96, identical | identical (step = inversion cut) | identical | identical |
| Wisp Flat | 100/100 → 100/100 | 1.25 · 0.062 · 3.2% → same | 48/70 → 50/72% | 0.0125 → 0.0136 |
| Wisp Ground / Tunnel | 100/100 → 100/100 | same | 46/53 → 47/53, 67/68 → 66/68% | ≈ |
| Warp | identical | identical | identical | identical |
| Voyage Void | 100/100 → 100/100 (rise 35.8/80.1 → 32.6/71.9%) | 1.33 · 0.079 → 1.00 · 0.075 | 74/75 → 74/76% | 0.0133 → 0.0153 |
| Voyage City / Ocean | 100/100 → 100/100 (rise −1 to −3 points) | 0.50 / 0.83 → 0.50 / 0.67 | 78/75 → 77/75% | 0.033 → 0.025 |

### Custom hue and Auto Drift (`verify/palettes/hues/`, `…/drift*/`)
- **Custom hue, every 15° (24 × 19 combos × 2 tracks):** all 24 pass every colour gate. The primary skips the olive band (a pick at 65–140° becomes gold ~66° or lime ~138°) and the dull cyan band (162–245° → teal ~160° or azure ~243°, with the picked cyan kept as the secondary); the accent sits 70° away on the side that doesn't cross the olive band.
- **Auto Drift, every 30° of phase (12 × 19 × 2), from Ocean, Neon and Solar:** Ocean passes every phase (its one failing sample is tagged as a transition: the highlight mid-way through its quick band crossing). Solar misses by hairlines at 4 phases (Marble content chroma 0.101 vs floor 0.102; at one phase Marble / Warp exposure +0.08 vs ±0.07). **Neon fails at 5 of 12 phases:** turned 90–150° its wide triad becomes orange / blue-violet / teal / gold and the teal and gold flames and veins add up to olive in Wisp and Voyage (12–28%); at 270–300° Warp's streaks are dull (chroma 0.068–0.077 vs 0.093). Not fixed — see "Unsure".
- Crossings: Auto Drift turns the palette rigidly and passes quickly (12% of the stretch's width of phase, a few seconds) through turns that would rest the primary or secondary in the olive span or the primary in the cyan band; samples taken inside a crossing are tagged `-crossing` and not judged.
- Crossfades between presets: OKLCH, never below chroma 0.103 (RGB dipped to 0.008, Ocean ↔ Solar).

### Frame cost (interleaved, 3 rounds, 1080p Medium, house-124 drop, median; `scripts/palette-cost.mjs`)
1.0 → now: Ink Glow Depth 1.50 → 1.50 ms, Glow Flat 1.34 → 1.33, Marble Depth 1.61 → 1.60, Sumi Depth 1.38 → 1.40, Silk Flat 2.87 → 2.92, Wisp Flat 1.35 → 1.35, Ground 1.46 → 1.47, Tunnel 1.22 → 1.24, Warp 1.43 → 1.43, Voyage Void 2.98 → 2.98, City 3.11 → 3.13, Ocean 2.94 → 3.03. Unchanged within noise (largest +0.10 ms, Voyage Ocean's palette sea).

### Beat sync per palette (house-124, every style / look / view)
Every palette keeps ≥ 90% of kicks seen in every look (lowest: Silk 91%, as in 1.0); Sumi by region 100% for every palette.

### Desktop build
`npm run tauri build` (updater artifacts off): `sonora_1.0.0_x64-setup.exe` (17.5 MB) and the MSI build; the release exe starts, opens its window, runs 12 s, settings v8 (no `inkLegacy`), closes cleanly. (The local settings file was already v8, so the v7 → v8 path is covered by the unit test, not this run.)

### Unsure / for your eyes
- **Voyage's sea and stone now carry the palette strongly** (a violet sea with Ocean, an amber sea with Ember / Solar, a lime one with Acid). It's what the brief asked for, but it changes Voyage's character more than any other style; the before/after sheet shows it.
- **Wisp Flat's fine-detail share rises 2 points** (48 → 50%, 70 → 72%; the ≤45% gate already failed at 1.0). Saturated trails show more texture; half of the hue-preserving build-up is the compromise (fully: +3; none: the old grey).
- **Custom hue and drift skip two narrow regions:** a custom pick in the olive band becomes gold or lime, one in the cyan band teal or azure (the picked cyan stays as the secondary), and Auto Drift passes those turns quickly instead of resting there. sRGB simply has no vivid dark yellow and no vivid mid-light cyan; resting there failed the gates in every style.
- **Auto Drift on Neon** still fails at 5 of 12 phases (olive gold + teal mixes in Wisp / Voyage at 90–150°, dull Warp streaks at 270–300°). Neon's colours span a wide triad (magenta / cyan / yellow); turned rigidly they land on complementary pairs whose light adds up to olive. Options: drift Neon-like wide palettes over a narrower range, or turn only their core and keep the accent; I didn't want to pick for you. Every preset at rest, every custom hue, and drift on Ocean pass.
- **Silk's 1-frame step** (the drop inversion cut) still exceeds 0.12, for every palette, exactly as in 1.0 (flash-guarded and deliberate).
- **The olive metric** was widened after looking at frames (dark yellows from 75°, lightness-dependent); the baseline was recalibrated with it before the final set was judged.

## Checklist
- [x] 0 Read CLAUDE.md, sprint log, decisions, DOCS/16, brand, colour engine, every palette-reading shader, PALETTE-RESEARCH.md + images; attribution off in `.claude/settings.json`
- [x] 1.1 Palette matrix tool (`npm run verify -- --palette-matrix`, `scripts/palette-matrix.mjs`): every palette × 19 style/look/view combos × 2 tracks (house-124, ref-song), 6 shots each; batch flicker gates (`--flicker`)
- [x] 1.2 Colour metrics (`scripts/palette-metrics.py`): chroma, M, grey share, off-palette, olive, exposure L/L95, separation; contact sheets per palette / per combo / overview
- [x] 1.3 Baseline: current 11 palettes, matrix + flicker gates (every palette × combo) + Ink/Voyage gates at the default palette
- [x] 1.4 Calibrate thresholds on the baseline (good: Ocean/Neon/Crimson/Violet; bad: Ivory / Black, Aurora in Voyage); write them here
- [x] 1.5 Diagnose: Voyage grey stone, distant-hue mixing, olive yellows, HSL lightness; anything else
- [x] 2.1 OKLCH palettes in the engine (gamut map by chroma), the 9-palette set, duotones removed
- [x] 2.2 Prove every palette in every combo (metrics + flicker); fix or replace failures
- [x] 2.3 `paletteFromHue` (analogous core + accent, OKLCH), 15° sweep; Auto Drift in OKLCH, crossfade without a grey dip
- [x] 3.1 Voyage stone carries palette colour (all backdrops), before/after + gates
- [x] 3.2 Ink: Marble with the accent as ink B, Sumi tint; slot changes only if a palette fails (before/after)
- [x] 3.3 Strands / Wisp / Warp: additive build-up stays saturated; gates
- [x] 4.1 Settings migration by name (v8) + test; Set Mode duotone logic removed
- [x] 4.2 Picker swatches (core + accent), palette thumbnails/media regenerated, (i) text, UI shots
- [x] 4.3 Docs: CLAUDE.md, DOCS/16 colour section, PALETTE-RESEARCH.md "What the real engine showed", decisions
- [x] 5 Remove "Ink: previous behaviour" + legacy path, `../sonora-baseline` worktree; re-run Ink gates (no change)
- [x] 6.1 Full gate run, review package `verify/palettes/review/` (sheets, before/after, Voyage, clips, Auto Drift cycle)
- [x] 6.2 Desktop build runs; summary at the top of this section; stop and wait for "Ship it"
- [x] 6.3 (on "Ship it") 1.0.1 version bump, release notes, tag, release assets + latest.json checked

## Notes

### Baseline (current 11 palettes, before any change) — `verify/palettes/baseline/`
Matrix: 11 palettes × 19 combos (Ink Glow/Marble/Sumi × Depth/Flat, Glow/Marble light, Sumi dark, Silk Flat/Depth/light, Wisp Flat/Ground/Tunnel, Warp, Voyage Void/City/Ocean) × house-124 + ref-song, 6 shots each (build, 4-frame drop strip, calm), 640×360, medium quality, seeded. Metrics per frame on the content pixels (lit on dark looks, ink on paper looks and during Silk's inversion cut).

**Calibrated thresholds** (`scripts/palette-thresholds.json`, `python scripts/palette-metrics.py calibrate|gate`). Good references: Ocean, Neon, Crimson, Violet (Neon left out in Voyage — measured to fail there by the same mechanism as Aurora, below). Per combo: chroma ≥ 0.85 × the lowest good palette; grey share ≤ highest good + 10 points; off-palette ≤ highest good + 10 points; olive ≤ highest good + 5 points; k-means separation ≥ 0.8 × lowest good. Exposure: content L and whole-frame L within ±0.07 of Ocean in the same combo (widest loved palette: Neon in Voyage City, +0.06). Ink A vs B ΔE×100 ≥ 10 (loved minimum: Violet 11.7).

| combo | chroma ≥ | grey ≤ | off ≤ | olive ≤ | sep ≥ |
|---|---|---|---|---|---|
| ink-glow-depth | 0.079 | 19% | 15% | 20% | 9 |
| ink-glow-flat | 0.076 | 19% | 12% | 24% | 9 |
| ink-marble-depth / flat | 0.102 | 10% | 10% | 5% | 8 |
| ink-sumi-depth / flat (ink on bone by design) | 0.006 / 0.007 | 100% | 10% | 5% | 21 |
| ink-glow-flat-light | 0.033 | 73% | 14% | 5% | 16 |
| ink-marble-flat-light | 0.064 | 15% | 10% | 5% | 10 |
| ink-sumi-flat-dark | 0.005 | 100% | 10% | 5% | 16 |
| silk-flat / depth | 0.066 / 0.068 | 37% / 35% | 10% | 5% | 22 |
| silk-flat-light | 0.021 | 92% | 10% | 5% | 30 |
| wisp-flat / ground / tunnel | 0.052 / 0.051 / 0.053 | 31 / 26 / 19% | 14 / 18 / 22% | 12 / 11 / 10% | 22 |
| warp | 0.093 | 14% | 25% | 7% | 11 |
| voyage-void / city / ocean | 0.046 / 0.053 / 0.053 | 30 / 23 / 22% | 13 / 25 / 17% | 5 / 9 / 5% | 12 |

Gate result on the baseline: Ocean, Ember, Crimson, Violet pass everywhere. Ivory / Black fails all 19 combos (grey 78–100%). Aurora fails Voyage ×3 (grey 56–57%, chroma 0.038–0.042) plus Marble/Warp exposure (+0.09–0.10 L). Neon fails Voyage ×3 (grey 44–48%, off-palette 29–37%). Gold fails 16 (olive 14–53%, Marble/Warp exposure). Ember / Black, Cold / Black, Crimson / Black fail Wisp (grey 36–72%: low-chroma highlights turn the flame cores white).

**Diagnosis (research findings vs measurements)**
1. *Voyage's grey stone desaturates every palette* — confirmed. Content chroma for the loved palettes in Voyage 0.079–0.091 vs 0.13–0.16 in Warp and 0.14–0.20 in Marble; Ocean is 12–20% grey there. The stone albedo is `mix(grey 0.64, tint, 0.42)`: computed albedo chroma is only 0.06–0.11 for any palette.
2. *Distant primary/secondary hues mix toward grey* — confirmed. RGB midpoint chroma loss: Aurora −70% (0.055), Neon −35%, the rest ≤4%. On the stone that leaves Aurora 0.016 and Neon 0.051 albedo chroma: Voyage grey 56% / 48%. Warp's additive streak overlap gives Aurora 16% grey (others 0–4%).
3. *Yellows go olive when darkened* — confirmed. Gold is 14–53% olive (yellow hue darker than L 0.62) in every look; its primary darkened by Marble-light / Sumi (×0.55) lands at OKLCH L 0.52 h 84. Also: Neon's and Aurora's yellow accents read olive where Glow's ink B is thin (15–20% of Glow's content).
4. *HSL lightness makes brightness uneven* — confirmed. OKLCH L of the primaries spans 0.548 (Violet) to 0.801 (Gold); Gold/Aurora/Ivory render +0.07–0.12 brighter (whole-frame L) in Marble and Warp than Ocean.
5. *Also found:* Ink Glow Depth's flicker swings depend on the palette (dense-128, Punchy): Ocean 2.33/s, Violet 2.42, but Neon 2.58, Aurora 2.75, Gold 2.50 (step 0.126), Ivory 2.83, Ember / Cold / Black 2.67 — over the 2.5 gate; bright accents make Glow's hits jump more. Silk's 1-frame step 0.62–0.77 is its deliberate drop inversion cut (flash-guarded, a known issue since 1.0, every palette alike). Sumi's palette tint is effectively invisible (content chroma 0.006–0.009). City / Ocean backdrops keep fixed colours (warm windows, teal sea): Ocean is 15% off-palette in City.

# Ink smoothness fix (spawn pops, jagged lines, frame pacing) — done (awaiting review)

## Summary

**Watch first:** `verify/ink-fix/videos/` — for each look (Depth, Ember palette, your song at 20 s), the same seeded passage rendered at 165 fps timing with the previous behaviour (left) and the fix (right): `<look>-depth-realtime-165fps.mp4` and `<look>-depth-slow4x.mp4`; `marble-highlight-landing-slow8x.mp4` is the moment class from the slow-motion evidence (a highlight hit landing in Marble Depth). In the app: Settings › Advanced › "Ink: previous behaviour" switches live between the two (fix is the default). **The switch is temporary: it gets removed once you sign off.**

### Root causes (with the measurements that proved them)
1. **Frame pacing.** The cap defaulted to 60 on a 165 Hz display; no offered cap divided 165, so frames were held 3-3-3-2 refreshes. Measured with the new real-time pacing check (renderer's own rAF loop on this 165 Hz display): cap 60 → refreshes per frame {3/2} alternating; match display → {1}, 0 held frames in 1319; 1/2 → {2}; 1/3 → {3}.
2. **Frame-rate dependence (Ink + engine), five per-frame assumptions**, each confirmed with the new `--dt-sweep` (same seeded passage at 60/120/165 fps):
   - landing counted in frames (18 ms at 165 fps instead of 50 ms);
   - the one-frame push (2.75× weaker at 165 fps);
   - **the soft advection resampled the ink once per rendered frame**: at 165 fps the ink was blurred ~2× as much per second as at the tuned 60 fps (Glow Flat passage: 60 vs 165 fps brightness +28%, picture difference 61%; Glow's median kick rise 47% → 39%; Marble's large-shape motion 3.3% → 5.5%) — this predates the fix (the previous behaviour shows it too);
   - hits decided per rendered frame (a cooldown could expire on a different audio frame);
   - the flash guard's running mean assumed 60 observations per second.
3. **Spawn pops.** Three mechanisms: (a) the frame-counted landing above (a full-size blob in 18 ms); (b) the 2nd and 3rd shares of a hit landed at the hit's original spot while the 1st had already flowed on (visible as ghosted, triple-stacked bands in Sumi); (c) a full-size blob fading in instead of entering the flow. Marble's highlight was also a third colour (mint glow ×2) against its duotone intent. New pop score (new ink unexplained by the flow or by a brightness change, % of the frame per 1/60 s) at 165 fps, p99: previous **Glow 5.57 / Marble 4.03 / Sumi 4.80** (the evidence shows 4.3% in 21 ms).
4. **Jagged, breaking lines.** One factor at a time on the same seeded sequence (dye resolution ×2, sharpening off, bilinear / Catmull-Rom / B-spline display filtering, smooth sampling of the blurred field, MacCormack vs soft advection, grain off, dither off, veins off): only **Marble's veins** moved the numbers (Marble Depth fine-detail change 11.2% → 5.6% with veins off; display-sampling factors < 0.1). The veins are a sine of the ink ratio; where the ratio is steep (fast-stretched boundaries) several vein lines fall inside one pixel and alias into dashed, saw-toothed lines that change every frame. Close-ups show it directly. Near-camera magnification and dye resolution were not the cause. Sumi has no veins; none of the display factors moved its numbers; its "breaking" was the ghosted landing (3b).

### What changed and why it's minimal
- **Frame cap (D61):** default "match display" (refresh measured from rAF intervals, also probed on the menu), even divisor caps (every 2nd/3rd refresh), common caps marked "may stutter on this display" in the (i) text when they don't divide it; settings v7 migrates a saved 60 to match, keeps other choices (test). "Unlimited" not offered (the WebView shows one frame per refresh; extras are thrown away).
- **FPS readout (D62):** Settings › Performance › Show FPS (off) or P: tiny Bone/42% mono text in a chosen corner, fps · cap · worst frame, twice a second, DOM only.
- **Frame-rate independence (D63):** landing and push in seconds; advection in fixed 1/60 s steps with the display sampling the ink along the flow in between (identical to before at 60 fps — 0.00 difference; less sim work at 165); hits per analysis frame; flash guard in real time. Harness: audio fed in whole hops with the fraction kept (it ran 0.1% slow at 165 fps, and partial hops shifted the analysis windows).
- **Pops (D64):** hits start as a seed (45% radius) on the frame of the hit and spread to full size (Glow 50 ms so kicks keep their punch; Marble and Sumi 100 ms), carried by the flow (CPU copy of the curl field) — the final shape is exactly the old blob's. Marble's highlight lights the marble in its own colours. Motion model, speeds, fades, thresholds, timing of hits, camera and palettes untouched.
- **Jagged lines (D65):** veins thinner than a pixel fade to their average tone; veins wide enough to draw are unchanged.

### Gates (60 fps, the harness rate; baseline → fix). Logs: `verify/ink-fix/baseline/gates/gates.log`, `verify/ink-fix/final/gates/gates.log`
| look · view | sync seen, house / song (regional) | median rise · peak lag | flicker (dense-128, Punchy): swings · max 1-frame step | fine share house / song | background step p99 |
|---|---|---|---|---|---|
| Glow · Flat | 100 / 100 (100 / 100) → 100 / 100 (100 / 100) | 27.4 / 61.2% · 62 / 54 ms → 24.0 / 56.7% · 62 / 70 ms | 2.08/s · 0.102 → 2.00/s · 0.066 | 43 / 43 → 44 / 44% | 0.0044 / 0.0040 → 0.0028 / 0.0025 |
| Glow · Depth | 100 / 100 (100 / 100) → 100 / 100 (100 / 100) | 20.1 / 45.0% · 64 / 70 ms → 28.2 / 67.3% · 70 / 96 ms | 2.42/s · **0.121 FAIL** → 2.33/s · 0.081 | 48 / 45 → 47 / 46% | 0.0054 / 0.0040 → 0.0042 / 0.0040 |
| Marble · Flat | 100 / 96 (100 / 100) → 100 / 96 (100 / 100) | 16.0 / 31.0% · 54 / 66 ms → 14.5 / 26.4% · 62 / 77 ms | 0.00/s · 0.062 → 0.00/s · 0.051 | 75 / 74 → 71 / 71% | 0.0299 / 0.0153 → 0.0212 / 0.0070 |
| Marble · Depth | 100 / 96 (100 / 100) → 100 / 96 (100 / 100) | 15.9 / 35.8% · 56 / 64 ms → 13.0 / 30.8% · 67 / 101 ms | 1.00/s · 0.101 → 1.17/s · 0.041 | 71 / 71 → 67 / 68% | 0.0029 / 0.0031 → 0.0025 / 0.0028 |
| Sumi · Flat | regional 100 / 100 → 100 / 100 | — | 0.00/s · 0.043 → 0.00/s · 0.014 | 48 / 53 → 52 / 57% | 0.0099 / 0.0075 → 0.0028 / 0.0026 |
| Sumi · Depth | regional 96 / 96 → 100 / 100 | — | 0.00/s · 0.055 → 0.00/s · 0.025 | 42 / 54 → 50 / 60% | 0.0097 / 0.0063 → 0.0039 / 0.0036 |

Sync ≥ 90% everywhere (Sumi regional). Flicker passes everywhere (it failed once at baseline). Fine share: Glow ±1, Marble 3-4 points better, Sumi 4-8 points worse (see "Unsure"). Peak lag grows by up to 37 ms in two cases (the spread delays the peak; kicks are still seen within the 133 ms window on the frame of the hit).

### dt sweep (165 fps vs 60 fps, same passage). `verify/ink-fix/dt-sweep/*/dt-sweep.json`
Fix → previous behaviour (165 fps vs its own 60 fps run):
- Marble Depth: **PASS**, drift 3.0%, pop p99 0.09 vs 0.10, step 0.023 vs 0.018 → previous FAIL: drift 22.9%, pop p99 1.33 vs 0.15 (9×), step 0.069 vs 0.035.
- Glow Depth: rise 44.7 vs 47.5%, swings 1.25 vs 1.50, step 0.035 vs 0.034, fine share 51 vs 51, drift 7.8%; **pop p99 1.63 vs 0.75 (2.2×, gate ≤2×)** → previous: pop 7.29 vs 1.43 (5×), step 0.066 vs 0.035, swings 1.75 vs 0.75, drift 22.8%.
- Sumi Depth: **PASS**, drift 1.0% → previous drift 6.2%, pop p99 4.79 vs 2.87, step 0.041 vs 0.023.
- Flat (fix): Marble **PASS** (drift 5.8%), Sumi **PASS** (1.0%), Glow pop p99 3.65 vs 1.68 (2.2×), everything else within tolerance (drift 10.9%).
- Glow's remaining pop gap is mostly sampling phase: at 60 fps the 1/60 s window ends exactly on the hit frame (the seed appearing); at 165 fps the 18 ms window can include 12 ms of Glow's 50 ms spread. The landing curve is the same in time.
- Still comparison (`verify/ink-fix/stills/marble-depth-60-vs-165.png`): previous @60 vs @165 pixel difference 17.5 (darker, smoother at 165); fix @60 vs @165: 5.0.

### Pop score at 165 fps (p99 / peak, % of the frame per 1/60 s; your song at 20 s, Depth, Planet, Ember; final code vs previous behaviour)
Glow 7.29 / 11.46 → 1.63 / 4.87 · Marble 1.33 / 2.55 → 0.09 / 0.15 · Sumi 4.79 / 6.13 → 1.92 / 2.28. (Earlier 2 s passage, before the advection fix: Glow 5.57 → 2.10, Marble 4.03 → 2.48, Sumi 4.80 → 1.84.)

### Frame cost (interleaved, 3 rounds, Medium 1080p, median): unchanged within ±0.05 ms (1.2-1.6 ms every look and view). Pacing: PASS (above).

### Unsure / for your eyes
- **Sumi's fine-share number rises** (42-54% → 50-60%; it already failed the ≤45% gate at baseline). Two causes, both measured: ink no longer smeared by the ghosted landing (crisper bands, +3 points), and drops spreading as a moving rim (+5). Its absolute fine change stays tiny (≈2% vs Glow's ≈5%) and spread evenly, no spikes at hits. Judge with the A/B switch.
- **The look at 165 fps changes**: the previous behaviour was blurrier at 165 fps than at the 60 fps you tuned and approved in earlier rounds; the fix restores the 60 fps look at any refresh, so Marble at 165 is crisper than what you saw with the cap at max.
- A small 165-vs-60 difference remains from Glow's 50 ms seed spread (drift 7.8% Depth / 10.9% Flat; 0.2% brightness and 1.6% difference with the spread off; Marble and Sumi 1-6%). I couldn't pin it down further; Glow's sync, flicker and motion numbers agree, its pop p99 is 2.2× (gate 2×, likely sampling phase, explained above).
- The analyser reads the latest window whenever a hop is pending, so its frames depend on how audio is chunked (harness only — the live app's audio callback doesn't depend on the render rate). Worth knowing for future DSP work.
- Disk: C: hit 0 bytes mid-run; scratch renders now go outside OneDrive. 2.1 GB of older output in `verify/frame-seq/` left alone.

## Checklist
- [x] Read CLAUDE.md, D46/D47, rounds 6-7, Ink code + shaders, renderer; slow-motion evidence (`DOCS/reference/ink-bugs/`); originals moved to git-ignored `local-reference/ink-bugs/`
- [x] Baseline worktree pinned at the pre-fix commit (`../sonora-baseline`, eec9f5c); baseline gates `verify/ink-fix/baseline/gates/gates.log`
- [x] Tooling: `frame-seq.mjs` any render rate + debug flags + JPEG; `ink-metrics.py` (pop, jag, motion at 1/60 s, compare); `ink-gates.sh`; `ink-exp.sh`; `ink-cost.mjs`; `find-hits.mjs`; `ink-ab-video.sh`
- [x] Legacy switch reproduces the baseline (max 1/255 per pixel)
- [x] P1 frame cap: match display default, divisor caps, settings v7 + migration test, (i) text, refresh probe on the menu, FPS readout (P), UI shots at 3 sizes
- [x] P1 frame-rate independence: landing/push in seconds, fixed-step advection + display warp, hits per analysis frame, flash guard; harness audio fixes
- [x] P2 pops: seed spread carried by the flow (additive stages), Marble highlight in its own colours; pop score per look
- [x] P3 jagged lines: one-factor experiments; Marble vein anti-aliasing
- [x] Permanent harness checks: `--dt-sweep`, `--pacing`, pop score, jaggedness (`ink-metrics.py`)
- [x] All gates re-run, 3 looks × Flat/Depth (table above); dt sweeps; pacing; cost
- [x] Videos `verify/ink-fix/videos/` + stills; desktop build (`npm run tauri build`, updater artifacts off) runs: audio capture started, settings migrated to v7 (backup `%APPDATA%\com.abdul.sonora\settings.backup-before-v7.json`)
- [x] Abdul reviewed and signed off; the switch and legacy path were removed in the palette overhaul (D72); release with 1.0.1


---


# Prompt 3 summary — sonora 1.0.0 shipped

**Release:** https://github.com/abdulaz06/sonora/releases/tag/v1.0.0 (NSIS + MSI, signed updater artifacts, `latest.json`). CI and release workflows green.

**What shipped**
- Home menu as the front door: film-strip style cards with hover loops, style detail (big preview, looks and views as labelled thumbnails, Start), Continue, Set Mode card, live audio status with plain guidance, now playing, and the thumbnail-expands-into-the-visual transition. The engine stops rendering on the menu; analysis keeps meters live.
- First run (once): what sonora is, an audio check with a "got it" moment and troubleshooting, style / look / view / palette defined, the keys that matter.
- In-visual bar that hides itself (Menu, quick switcher with look / view / palette thumbnails, Set Mode, palette, fullscreen, settings); H clean mode; D signals.
- Settings rebuilt: sections, every control with an (i) card (pictures or loops for Responsiveness, Depth vs Flat, camera presets, Light/Dark, Quality), palettes shown on the current style, per-style vs global labelled. Settings v6 with migration tests.
- Set Mode (autopilot), now playing from the Windows media session (overlay, controls, real `trackChange`), tray (Show, Menu, Set Mode, Fullscreen, Quit), fullscreen display choice, devices pinned by endpoint id, strict CSP and minimal capabilities, GPU fallback screen, brand icons, updater with a one-click notice.
- Design system with bundled fonts and a UI kit (`kit.html`); media pipeline `npm run media` (13.3 MB shipped, manifest for the landing page).
- Tests: DSP on synthetic signals (cargo), settings v1 to v6, Set Mode, event layer on generated tracks (vitest), Playwright smoke test. README rewritten. Decisions D50–D60.

**Screenshots:** `verify/ui/` (`npm run ui:shots`, 17 states at 3 sizes); media contact sheets in `media/sheets/`.

**Try first:** install from the release, let the intro run with music playing; on the menu hover each card, open Voyage and compare Void / City / Ocean, press Start; in the visual press M (Set Mode) and leave it running through a few tracks in Spotify (watch the song card on each change).

**By hand**
- Install the published NSIS build (it asks for admin, which this session can't approve) and give it a quick run. The update notice can only be seen once a newer release exists.
- Sonora 0.1.0 is still installed in Program Files; the 1.0 installer installs into the same folder.
- Decide on a LICENSE (none in the repo).
- Back up the updater signing key and password in `~/.tauri/` (also in the repo's Actions secrets): losing them means installed copies can't update.

**Known issues**
- Ink Glow's largest one-frame luminance step on dense-128 is 0.121 (gate 0.12) and Silk's drop inversion cut is 0.76. Both are identical on the engine from before this sprint (measured), so not regressions, but Ink Glow sits on the gate's edge.
- Now playing was not seen live (no media session was open during the desktop check); the reader builds clean and is covered by review only.
- Physical device plug/unplug and multi-monitor fullscreen weren't testable here (one display).
- `C:/Users/abdul/sonora-media` is a git worktree pinned to the pre-UI engine, used for media renders; remove it with `git worktree remove C:/Users/abdul/sonora-media` when no longer needed.

---

# Prompt 3: the product (menu, onboarding, UI, Set Mode, now playing) → v1.0.0

> Resume rule: read this section and `git log`, continue from the first unchecked item. Never redo checked work.

## Checklist

### 0. Ground rules
- [x] 0.1 Caught up (local working notes, sprint log, decisions, DOCS/16, brand, registry, UI, controller, settings, scripts); commit attribution disabled in the local tool settings

### 1. Design system
- [x] 1.1 Fonts bundled locally (Inter, Inter Display, IBM Plex Mono) with OFL licences
- [x] 1.2 Tokens (colour, type, spacing, motion) + components: button, segmented, slider, toggle, select, card, thumbnail card, sheet, toast, kbd hint, info (i)
- [x] 1.3 Motion language (one easing family, reduced motion)
- [x] 1.4 UI kit page (`kit.html`), screenshot-reviewed at 1920×1080 / 1366×768 / 2560×1440

### 2. Media
- [x] 2.1 `npm run media` pipeline (masters in git-ignored `media/`, shipped WebP 1280/640 + WebM loops in `public/media/`, manifest)
- [x] 2.2 Candidates rendered, contact sheets reviewed, picks curated (styles, looks, views, classic)
- [x] 2.3 Voyage hero (inside the fractal) + vistas per backdrop (Void / City / Ocean)
- [x] 2.4 Settings explainer media (responsiveness, quality, light/dark, camera presets)
- [x] 2.5 Budget checked (≤ 25 MB) and logged

### 3. Home menu
- [x] 3.1 Launch moment (glint lines extend, lockup settles; skippable, shorter on later launches)
- [x] 3.2 Style cards (hero), classic row, hover loops
- [x] 3.3 Style detail (big preview, looks, views, Start)
- [x] 3.4 Resume, Set Mode card, audio status (device, live meter, guidance), settings/about/shortcuts
- [x] 3.5 Expand-into-visual transition; Esc/Menu back; keyboard + arrow navigation
- [x] 3.6 Engine paused on the menu (no rAF), analysis keeps running; "Open straight into my last visual" setting

### 4. First run
- [x] 4.1 Onboarding (what it is / audio check / styles-looks-views / shortcuts), skippable, first launch only

### 5. Visuals screen and settings
- [x] 5.1 Auto-hiding in-visual bar (menu, quick switcher, Set Mode, fullscreen, settings); H clean; D debug
- [x] 5.2 Settings rebuilt: sections, (i) cards with copy + media where useful, palette swatches on a thumbnail, per-style vs global labels
- [x] 5.3 Settings v6 migration + test (keeps every per-style value)

### 6. Now playing
- [x] 6.1 Rust GSMTC reader (title/artist/album/art/state, change events) + transport controls
- [x] 6.2 Overlay (settings: on/off, position) + menu display
- [x] 6.3 `trackChange` from real media info (gap detection fallback)

### 7. Set Mode
- [x] 7.1 Autopilot: switches on trackChange / long-build drops, min interval, music-suited choice, no repeats, hard cut on the drop beat or crossfade, flash-guarded
- [x] 7.2 Settings (include list with thumbnails, interval, palettes), menu card, in-visual button, M key, tray item, corner label

### 8. Brand and hardening
- [x] 8.1 Icons (tauri icon + hand-tuned .ico), window title "sonora", tray 32 px
- [x] 8.2 Tray: Show, Menu, Set Mode, Fullscreen, Quit
- [x] 8.3 Multi-monitor fullscreen display choice (remembered)
- [x] 8.4 Strict CSP; opener removed; minimal capabilities
- [x] 8.5 Output devices pinned by endpoint ID (name fallback)
- [x] 8.6 GPU fallback message
- [x] 8.7 Shortcuts consolidated (F/F11, Esc, H, M, S, V, 1–9, D) and listed
- [x] 8.8 Regression checks (device switching, capture recovery, off-screen net, persistence, fps cap, quality presets)
- [x] 8.9 Engine gates re-run: verify-art, flicker-art, perf-art, sync — unchanged

### 9. Updater, CI, tests
- [x] 9.1 tauri-plugin-updater + signing keys (secrets) + in-app update notice
- [x] 9.2 CI workflow (typecheck, clippy, cargo test, build, migration tests)
- [x] 9.3 Release workflow (v* tag → NSIS + MSI, signed updater artifacts, latest.json, Release)
- [x] 9.4 Tests: DSP synthetic, event layer on generated tracks, settings v1→v6, Playwright smoke (menu → detail → visual → menu)

### 10. README and release
- [x] 10.1 README rewritten (portfolio grade)
- [x] 10.2 Version 1.0.0, tag, Release with both installers + latest.json
- [ ] 10.3 Installed NSIS build smoke-tested (needs you: the per-machine installer asks for admin, which this session cannot approve; the same commit's release build was smoke-tested by hand, and the published installer was downloaded and its signing key checked)
- [x] 10.4 Summary at the top of this log

## Notes (Prompt 3)
- Design system in `src/ui/ds/`, screens in `src/ui/screens/`, shell in `src/app/shell.ts` (D50, D51). Fonts bundled (Inter variable with opsz = Inter Display, IBM Plex Mono). UI kit: `kit.html`.
- Screenshots: `npm run ui:shots` → `verify/ui/<state>-<w>x<h>.png` (17 states × 1920×1080 / 1366×768 / 2560×1440), all reviewed; fixes from review: CSS reset specificity (grey cards, oversized buttons), hidden labels showing, source chooser auto-opening over the menu, palette swatch collapsed, stage layout, nav wrapping, card caption height on short windows.
- Media (D52): 35 named assets + 55 palette thumbnails, 15 loops; total shipped 13.3 MB (budget 25). Picks from contact sheets in `media/sheets/`. Voyage vistas are the breakdown wide shots. Loops at 1024×576: 960×540 showed a green stripe from this GPU's VP9 decoder padding (also in WebView2).
- Desktop app (release build) checked by hand on this machine with a fresh settings file: launch → intro → audio check heard a test track ("got it") → menu → detail → live Ink → Esc → menu; settings persisted (onboarded, v6); your settings were backed up and restored.
- Tests: `cargo test` (DSP synthetic: silence, bands, 124 BPM kick train, loudness), `npm test` 13 tests (settings v1→v6, Set Mode, events on generated tracks), `npm run test:smoke` 14 checks pass.
- Updater keys: generated with the Tauri CLI, private key + password in `~/.tauri/` and in Actions secrets `TAURI_SIGNING_PRIVATE_KEY(_PASSWORD)`; public key in tauri.conf.json.
- Tagline changed mid-run to "see your music" (D60): About, first intro screen, README, brand doc.
- Engine gates re-run after all engine-side changes (transition(), requestFlash(), float-target check): sync house-124 Ink Glow/Marble 100%, Sumi 96% regional, Silk 91%, Wisp Ground/Tunnel, Warp, Voyage 100%; flicker on dense-128 (palette 0, resp 0.6 and 1) swings 0.5–2.42/s, blown-out ≤ 4%; perf 1.05–3.41 ms (Low/Medium). Two one-frame steps sit at/over 0.12 (Ink Glow 0.121, Silk 0.76 = its flash-guarded drop inversion): the pre-Prompt-3 engine (8bddd7a, worktree) measures exactly the same, so nothing moved.
- Regressions: default-device capture, persistence (v6), fps cap and quality presets checked in the release build; capture recovery, device auto-switch and the off-screen safety net are untouched code paths (no physical plug/unplug test).
- No LICENSE file exists in the repo (left alone as asked).

---


# Feedback round 7 — done (awaiting review)

Notes: Ink still did not hit like v0.1: the background "wave" movement constantly moves and pushes hits away; shapes were blobs; Sumi lost its black-on-bone look and flickered; Marble's hits teleported. Abdul recorded current Ink on the same song as his v0.1 clip. Also: Silk's Planet preset; settings per style with an option to share colours; Wisp Depth flames going off screen; embers not reactive and always the same pattern.

- [x] Measured both recordings aligned by audio: fine-detail share of motion 73% (round 6) vs 34% (v0.1); difference images show v0.1's change in big areas
- [x] Harness: `motion-check.py` (fine share, background step), flicker gates both directions, regional sync, frame sequences, private local tracks (your song) (D47)
- [x] Engine: flash guard counts darkening; exposure hold smoothed and bounded (it rang white/grey on paper) (D47)
- [x] Ink: v0.1 motion model for all looks; per-look drops; Glow fine share 42% (D46)
- [x] Settings per style + same-colours option; Silk Planet preset (D48)
- [x] Wisp Depth: flames kept in view; embers drift on their own, swirl in wakes, ride rings (D49)
- [x] Verified: Ink sync 96-100% (Glow, Marble), Sumi 100% regional; flicker gates pass for all Ink looks and Wisp Ground/Tunnel; Flat Wisp and Flat Silk pixel-identical; frame cost Ink Glow 1.3 / 1.6 ms, Wisp Ground 1.75 ms, Tunnel 1.4 ms (Low / Medium); live desktop app with your song (all Ink looks, Wisp Ground/Tunnel, per-style palettes)

---

# Feedback round 6 — done (awaiting review)

Notes: Ink doesn't hit like the original Flat Flow Ink (shapes pop and immediately spread, clashing pumps); Silk Depth is good (the dust shows the planet), Planet preset should look further down with full curve; Wisp Depth lacks depth cues; Depth height seemed to carry into Flat. Decided with Abdul after studying a v0.1 recording frame by frame against its audio: kicks in a focus zone near the centre at random spots; all Ink looks and views at once; Wisp Depth gets two looks, Ground (light pools + embers, calm camera) and Tunnel (chase camera, endless tunnel, own camera); Flat zoom kept apart and saved, default marked on the slider.

- [x] Ink: one kick per beat as a solid shape + beat light that streams off with the ink (one-beat fade on the tempo) + brief flow hold; no outward blasts; quasi-steady flow (standing sheets) and v0.1-style ambient drizzle; anchors removed (D43)
- [x] Flat Zoom slider (saved, default in the middle, double-click resets), wheel drives it; Planet preset 0.6 / 0.75 / 1 (D44)
- [x] Wisp Depth Ground: flame-lit ground (ray-traced pools), floating embers (D45)
- [x] Wisp Depth Tunnel: chase camera, stateless lane/ring tunnel, flame-path trails, beat rings, pace follows the song (D45)
- [x] Flat Wisp and Flat Silk pixel-identical to before
- [x] `scripts/beat-strip.mjs` (50 ms frame strip across two beats); `snapshots.mjs` takes `SNAP_DEPTH`
- [x] Verified: Ink sync Glow 96-100% (Flat 100%), Marble 100%, Sumi 100% on all tracks; Wisp Ground and Tunnel 100%; flicker Ink Glow 0.5-0.8, Marble/Sumi 0, Wisp Ground 0.75, Tunnel 1.5 swings/s, blown-out ≤5.3%; frame cost (Low / Medium) Ink Glow 1.6 / 3.0 ms, Marble 1.5 / 2.8, Wisp Ground 1.2 / 1.7, Tunnel 1.05 / 1.4; Planet preset on Ink and Silk; live desktop app (Ink Flat/Depth, Wisp Ground/Tunnel, Punchy, Ocean, dense track)

---

# Phase 2 — Silk and Wisp Depth views — done (awaiting review)

Rules from round 2: Depth/Flat toggle with Flat as the default; the 2D path untouched; Silk and Wisp assessed separately.

- [x] Silk Depth: ribbons float as thin sheets whose height rolls with position, dust as stars above, under the shared 3D camera (presets, drag, scroll, curvature, fog) (D42)
- [x] Wisp Depth: flames at changing heights circling a point near the camera; smoke keeps its shedding height and rises; projected flames (D42)
- [x] Flat unchanged: Flat renders pixel-identical to before on house-124
- [x] Close-up particles spread the same light as they grow (Silk blown-out max 6.8% → 2.0%, Wisp 10.2% → 5.2%)
- [x] Verified: both views × five tracks; sync Silk Depth 91–100%, Wisp Depth 100% (Flat unchanged); flicker 0.83 / 1.0 swings/s; Silk 1.8 / 4.6 ms, Wisp 1.1–1.7 ms Low/Medium; presets Planet and Overhead; Silk paper look; live desktop app (Depth and Flat, Punchy, Ocean, dense track)

---

# Feedback round 5 — done

Notes: Voyage backdrop too low-res and flat (needs 3D grass, buildings, proper cities; buildings stood on water); show a city hanging upside down; wide shots too long, sometimes covering main sections; add backdrop choices (Void with stars, Ocean with huge waves, the City world). Decided with Abdul: Void / City / Ocean looks with Void as default; City alternates axis and look-up shots; return when the music picks up (cap ~12 s); fast dive on drops; Void wide shots show the fractal in the stars; no low flyovers, but high-quality 3D at viewing distance.

- [x] Looks Void / City / Ocean (D40)
- [x] City rebuilt: baked layout texture, 3D terrain and crags, tree canopies, street-grid cities with setback towers and parks, never on water, axis lighting, radius 30 (D40)
- [x] Ocean: four swell trains rolling down the axis, chop, crests, foam (D40)
- [x] Wide shots per backdrop incl. the upside-down city; music-driven return retracing the exit; sharper wide shots (D41)
- [x] Verified: three looks × five tracks, sync 100% each, flicker ≤1.1 swings/s, 3.3–3.5 ms Medium (wide shots ≤5.8 ms), live desktop app

## Phase 2 (next, unchanged)
- [x] Silk Depth view (Depth/Flat toggle, Flat default; 2D path untouched)
- [x] Wisp Depth view (same rules)

---

# Feedback round 4 — done

Notes: "stable world" in Voyage meant only the backdrop; the backdrop looked like low-res pastel blocks; add wide shots so the curve can be seen, with buildings hanging off it; Warp needs slow-motion sections. Decided with Abdul: fractal fold breath + corkscrew back; wide shots in breakdowns (or after ~60 s at a calm moment) with a dive back on the drop; natural textures + modern clustered cities; Warp slow-mo in breakdowns and quiet intros.

- [x] Warp slow-motion sections (D39)
- [x] Voyage fractal beat reactions restored, backdrop stays still (D37)
- [x] Voyage wide shots: planner-steered exit, vista drift, dive back on the drop (D38)
- [x] Voyage land: fields, grass, forests, rock/snow, shores, water, clustered 3D cities (D38)
- [x] Verified: Voyage and Warp on five tracks, sync 100%, flicker 0.6 / 1.3 swings/s, vista cost 4–8 ms Medium, live desktop app (Voyage wide shot during the breakdown)

## Phase 2 (next, unchanged)
- [x] Silk Depth view (Depth/Flat toggle, Flat default; 2D path untouched)
- [x] Wisp Depth view (same rules)

---

# Feedback round 3 — done

Abdul's notes after Phase 1: Silk's beat ripple/zoom overdid it on bass-heavy songs; Wisp drifted off screen and went blank on a second visit; Ink hit the beats but looked scattered; Voyage's backdrop reacted to beats and read as a thick dome, and the Kaleido drop replaced the best camera moment; Mosh still not good. Decided with him: remove Silk's ripple/zoom; Ink fixed anchors; Voyage thin curved world, stable on beats, drop = dive + barrel roll, beats = roll sway + FOV breath; scrap Mosh.

- [x] Wisp: fixed view (zoom only); second-visit blank fixed — cause was a fresh instance spawning at its world origin while the shared camera had drifted (D33)
- [x] Silk: beat zoom, ripple ring and thread pluck removed (D32)
- [x] Ink: beat anchors, all-anchor bloom every 4th kick, satellites, anchored drop (D34)
- [x] Voyage: world stable on beats, Kaleido drop removed, barrel-roll drop, roll sway + FOV breath, thin analytic cylinder landscape (D35)
- [x] Mosh removed (D36)
- [x] Verified: all styles × five tracks, sync, flicker, perf (1.1–3.3 ms Medium), live desktop app (Punchy, Ocean, dense track)

## Phase 2 (next, unchanged)
- [x] Silk Depth view (Depth/Flat toggle, Flat default; 2D path untouched)
- [x] Wisp Depth view (same rules)

## Notes
- Voyage's landscape is seen through the fractal's openings, so the "curving up" reads best when the flight passes near the box's edges; a fly-out vista was the alternative not chosen.

---

# Feedback round 2 (after Prompt 2) — Phase 1 done

Abdul's review of every mode: Punchy flickered and several palettes blew out (all styles); Ink lost the original's tight sync; Silk is the favourite but friends could not see the sync on a phone video; Lumen, Starry Night, Turing and Kaleido not worth keeping; Wisp looked blank; Warp should follow the song's pace; Mosh repetitive and Concrete ugly; Voyage the most promising but should be more warped, with an endless curving world. Decisions taken with him first: lineup Ink/Silk/Wisp/Warp/Voyage/Mosh, Glow as Ink's default look, Punchy = motion not flashes, Silk sync via pluck + beat camera + drop transformation, Voyage cylinder world + beat folds, fixes first and 3D (Depth toggle, Flat default) as a separate phase.

## Phase 1 checklist
- [x] Flicker and exposure: hue-preserving tonemap, auto exposure, Responsiveness → motion only, `intensityGlow`, harness `--flicker` + `dense-128` (D25, D26)
- [x] Lineup and names; settings v4 migration (D27)
- [x] Ink: one kick, one splash (D28)
- [x] Silk: display-pass beat zoom / snap / ripple, pluck, build knot → drop starburst (D29)
- [x] Wisp: coloured smoke, bigger flames, bolder rings
- [x] Warp: pace follows the song; no blow-out at speed
- [x] Mosh: twisting palette-mapped Signal tunnel that reverses with the music (D30)
- [x] Voyage: cylinder backdrop world, melting space, beat corkscrew, drop Kaleido fold (D31)
- [x] Verified: all styles × five tracks, sync, flicker, perf, live desktop app (Punchy, Ocean, dense track)

## Phase 2 (next)
- [x] Silk Depth view (Depth/Flat toggle, Flat default; 2D path untouched)
- [x] Wisp Depth view (same rules)

## Notes
- Root cause of the live flicker: Ink's beat pulse scaled brightness up to 2× at Punchy (45% of the frame blown out in a live capture) and the Punchy follower passed per-frame intensity noise into brightness. Live after the fix: no whiteouts on any style.
- The harness's sparse tracks did not reproduce real-music loudness; `dense-128` (16th hats, sidechained chords, heavy mastering) now backs the flicker / exposure checks.
- Silk: moving particles on the beat barely showed (trail buffer keeps 84% of the last frame); the beat motion now warps the whole image in the display pass. The harness "motion on kicks" figure did not capture this well; `scripts/kick-frames.mjs` frame sequences were used to judge it.
- Live desktop checks run on the primary display while Abdul works on the second; settings are backed up and restored around each run.
- Perf (1080p Medium): 1.4–4.5 ms for every style.

---

# Prompt 2: the art styles

## Summary (Prompt 2 complete)

**What shipped**
- Four new art styles after Flow Ink, in registry order: **Strands** (Silk, Lumen, Wisp, Starry Night, Warp), **Turing** (Coral, Bioluminescent), **Mosh** (Concrete, Signal), **Fractal** (Voyage, Kaleido). Aura and Halo stay hidden under Classic. Every look has a plain-language hint in Settings and a preview in `src/assets/previews/`.
- **Flash guard** (WCAG 2.3.1): deliberate flashes need `ctx.flash.request()` (at most 3 per second), and a GPU luminance probe damps any source that swings more than 3 times a second (D19).
- **Turing text seeding**: track titles grow into the pattern as readable words. Sources are the media session, files played on the dev page, and the new **Seed text** button (D22).
- **Fractal**: a raymarched Mandelbox flight on a spline planned by a CPU copy of the distance estimator. It marches at half resolution with a temporal upscale and an adaptive step budget (D24).
- **Frame rate** setting (added on request): 30 / 60 (default) / 90 / 120 / 144 / max. Auto quality judges frame time against the cap.
- Shared GL toolkit for styles (`src/styles/shared/`), plus scripts: `verify-art.sh`, `perf-art.sh`, `make-previews.py`.
- The desktop settings loader accepts files saved with a BOM (Notepad).

**Verification**
- All 11 new looks were rendered on all four test tracks (`scripts/verify-art.sh all`) and the contact sheets reviewed. Fixes from that review: Lumen redrawn as filament streaks, Turing thins out in breakdowns, Fractal's camera prefers open lines of sight, Starry Night is cheaper.
- Beat sync (`--sync`, house-124): every art look sees 91–100% of kicks, peaking 38–88 ms after each kick. Per-hit luminance jumps stay under the flash threshold.
- Performance, RX 7700S at 1080p Medium: 1.7–7.6 ms per frame for every look (budget 16.7 ms). Low is 1.2–3.7 ms. Full table in DOCS/16 §7.
- `npm run tauri build` produces the MSI and NSIS installers. In the built app with real system audio, Flow Ink, Silk, Starry Night, Coral, Concrete, Voyage and Kaleido all ran and reacted.

**What to look at**
- `npm run dev:web`: pick a test track, open Settings and try each Style and Look. Use **Seed text** with Turing. Settings › Quality › Frame rate sets the cap.
- `npm run verify -- --style fractal --variant voyage --track house-124`, then open `verify/fractal-voyage-depth/house-124/`.

**Known issues / follow-ups**
- Lumen's filaments are softer than the reference's hair-thin strands. Its colour comes from the palette, not true iridescence.
- Mosh's composition is centred on its vanishing point (it wanders slightly); variety between sections comes from smear and glitch more than from framing.
- Turing breakdowns thin the maze slowly (about 2.5 s ease), so the breakdown screenshot still shows mostly maze.
- At a drop on bright palettes, Kaleido can get very bright (drop flash now softened).
- The harness output folder still says `-depth` for styles without a depth view (cosmetic).


## Checklist
- [x] P2.1 Flash limiter (≤3 large luminance flashes/s), registry order Flow Ink, Strands, Turing, Mosh, Fractal
- [x] P2.2 Strands engine (GPU particles, density accumulation, quality-scaled counts)
- [x] P2.3 Strands: Silk (inversion cut on drop), Lumen, Wisp, Starry Night, Warp
- [x] P2.4 Turing (Gray-Scott, regimes, seeds, drop inversion) + Coral, Bioluminescent
- [x] P2.5 Turing text-seeding hook via trackChange + dev-page button
- [x] P2.6 Mosh (feedback, smear, glitch, freeze-release) + Concrete, Signal
- [x] P2.7 Fractal (raymarched, spline flight, adaptive, half-res + temporal) + Voyage, Kaleido
- [x] P2.8 Every variant verified on all four tracks; Quality Bar pass; perf at 1080p Medium
- [x] P2.9 Preview images src/assets/previews/<style>-<variant>.webp
- [x] P2.10 Docs: local notes, DOCS/16, decisions
- [x] P2.11 `npm run tauri build`; every style in the desktop app with system audio

## Notes (Prompt 2)
- Flash guard: request() tokens (≤3/s, 0.25 s gap) + async luminance probe with damping (D19). Overlay shows flashes/s.
- Strands: GPU particle engine shared by five looks. Lumen redrawn as instanced filament streaks after the first all-track review showed only a flare.
- Turing: Gray-Scott; title seeding with a cleared moat so words stay readable (D22); breakdowns thin the pattern.
- Mosh: analytic Droste tunnel after the resampling-feedback version blurred to mush (D21).
- Fractal: negative Mandelbox scales were nearly solid at flyable clearance (measured); Voyage 2.9, Kaleido 2.6. Planner keeps clearance and prefers long lines of sight (D24).
- Beat sync: first pass had Silk 22%, Wisp/Warp 9%, Starry/Coral 0% of kicks; added frame-accurate hit brightening/swelling → 91–100% everywhere, kept per-hit luminance jumps under the flash threshold.
- Perf (1080p Medium): 1.7–7.6 ms per frame for every look; Starry halved its strokes (12 → 7.6 ms). Table in DOCS/16 §7.
- Added: Frame rate setting (30/60/90/120/144/max, default 60) on Abdul's request; Auto quality judges against the cap.
- Verified: scripts/verify-art.sh all (11 looks × 4 tracks), contact sheets reviewed; previews via scripts/make-previews.py.

---

# Sprint log — Prompt 1: engine reset + Flow Ink 2.0

## Summary (Prompt 1 complete)

**What shipped**
- `crates/sonora-dsp`: the whole analysis pipeline as a platform-free crate, used by the desktop app (WASAPI) and compiled to WebAssembly for the browser. Native vs WASM parity verified frame by frame. Signal fixes along the way: per-band adaptive normalisation (hats/air now register), relative intensity, and a rewritten beat tracker (locks 124 BPM exactly).
- Browser front-end: `npm run dev:web` plays test tracks, any audio file (pick or drag & drop), the microphone or tab/system audio through an AudioWorklet into the WASM analyser. One `FrameSource` interface, Tauri and WASM implementations.
- Verification: procedural test tracks (`npm run gen:audio`), `npm run verify` (real GPU via system Edge, audio-time rendering, marker screenshots, 8-frame drop strip, FPS + synced frame cost), `npm run check:parity`, `npm run events`.
- Engine: event layer (drop / build / breakdown / bigHit / trackChange), world camera (2D drift and 3D glide with fog, beat bank, drop lurch), colour system (6 cinematic presets + 4 duotones, custom hue, Auto Drift, paper colour), real quality presets + Auto, style interface v2 + registry, new art post pipeline (highlight-only bloom, filmic/none tonemap, grain).
- Flow Ink 2.0: stable fluids on a periodic world, MacCormack ink advection, vortex-pair jets, Depth (default) and Flat views, Ink / Sumi / Marble with light/dark.
- Aura and Halo live in a hidden Classic group ("Show classic styles"). Settings panel restyled to the brand. README rewritten. `npm run tauri build` produces MSI + NSIS; the built app captured real system audio and rendered Flow Ink.

**What to look at**
- `npm run dev:web` → pick `house-124`, press `D` for the debug overlay (events, section, fps), `V` toggles Depth/Flat, try Sumi and Marble, and Background light/dark.
- `npm run verify -- --variant marble --palette 6 --track house-124` then open `verify/…/4-drop.png` and the `5-drop-strip-*` frames.
- Desktop: `npm run tauri dev` with music playing.

**Performance (RX 7700S, 1080p, synced frame cost)**: Low 1.37 ms · Medium 2.40 ms · High 3.62 ms · Flat (Medium) 2.21 ms. Real-time harness bench: ~105 fps (capped by headless rAF).

**Known issues / follow-ups**
- Depth view foreground is slightly soft at the very bottom of the screen (ink texture magnified ~4–5 px per texel at the closest point).
- Ink and Sumi go fully empty in true silence (intentional negative space); Marble keeps a slow-moving field.
- Builds can also fire on ambient swells; half-time music reads at half BPM in its drop.
- Brand fonts (Inter Display, IBM Plex Mono) are referenced but not yet bundled; the UI falls back to system fonts.
- Tauri npm packages were aligned to the Rust crates (2.12 / 2.7) after the workspace lockfile refresh.
- README video still shows Flow Ink v0.1.

## Feedback round (after Prompt 1) — done
Abdul's side-by-side video (v0.1 vs 2.0, same song) showed 2.0 had lost beat sync, Flat was weaker than v0.1, colours looked wrong, controls were unclear, and asked for camera control and planet/bowl curvature.
- [x] Measured sync: DSP fine (95–100% kicks, ~30 ms); visuals responded to 9% of kicks (Flat). Added `npm run verify -- --sync`.
- [x] Beat response: dye-only kicks, energy glow channel, ink pulse (D13). Now 100% of kicks seen in Ink/Marble, 40–66% luminance jumps, 33–60 ms.
- [x] Flat: bolder v0.1-like ink masses (bigger soft splats, closer view, less decay) with filament detail; no more starburst splats.
- [x] Colours: v0.1 palettes restored in order; drift off by default + settings migration (D14). The video showed drift cycling hue every ~70 s.
- [x] Camera: presets Glide/Horizon/Planet/Valley/Overhead, Height/Tilt/Curve sliders, drag/scroll/double-click, `C` key (D15).
- [x] Controls explained: every setting has a plain-language hint; "Cycle" became "Drift speed — one full colour cycle every N minutes"; quality and background options describe what they do. Responsiveness now actually scales kick strength and pulse.
- [x] Live input latency: AudioWorklet block 1024 → 256 samples.
- [x] Bug: settings panel closed itself when a button re-rendered it.

## Audio selection round — done
- [x] Desktop: capture reopens on stream errors and after 3 s without samples; silence is analysed so visuals decay instead of freezing (D17).
- [x] Web: source chooser (tab recommended / whole computer / mic + device list / file / test tracks), status chip with level meter, reconnect banner, raw-audio constraints, mic auto re-acquire, remembered last source (D18).
- [x] Settings → Audio: level meter on both builds; desktop wording explains that the default follows Windows' current speakers/headphones; web button opens the chooser.
- [x] Tested: getDisplayMedia path in Edge with auto-accept flags (live → simulated device change → silence → reconnect banner; continued sound → no banner). Physical jack plugging not testable here.

## Quality Bar — Flow Ink 2.0 (self-assessed from harness screenshots, all four tracks)
1. Layered: inflow ← mid presence, jets/splats ← bass hits, sparkle ← high hits, turbulence + camera ← intensity, surface breathing ← beat. Pass.
2. Never static: camera drift, evolving flow, Auto Drift, seeded variation. Pass.
3. Wallpaper test: build, drop and breakdown frames on every variant. Pass (silence is intentionally empty).
4. Arc-aware: silence → sparse fade-in → denser build → drop burst + lurch → thin streams in breakdowns. Pass.
5. Texture over blur: filaments, curls, pigment grain, Marble stipple; highlight-only bloom. Pass (see foreground note).
6. Palette logic: presets, duotones, custom hue, Auto Drift (RGB crossfades). Pass.
7. Light and dark: all three looks. Pass.
8. Performance: far above 60 fps at 1080p Medium; Low is ~57% of Medium's cost. Pass.
9. Self-verified with `npm run verify` on house-124, halftime-140, ambient-pad, silence-fadein. Pass.

> Resume rule: read this file and `git log` first, then continue from the first unchecked item. Never redo checked work.

## Checklist

### 1. Repo reset
- [x] 1.1 Audit code/docs; remove superseded docs
- [x] 1.2 New local working notes (architecture, art-style system, Quality Bar, brand, git rules, harness)
- [x] 1.3 Aura + Halo moved to hidden Classic group ("Show classic styles", off by default)

### 2. Shared DSP crate + browser build
- [x] 2.1 `crates/sonora-dsp` platform-free analysis crate; Tauri app uses it
- [x] 2.2 WASM build of the same crate (`crates/sonora-dsp-wasm`)
- [x] 2.3 Browser audio front-end: AudioWorklet → WASM; file / mic / tab audio
- [x] 2.4 `FrameSource` interface with Tauri + WASM implementations
- [x] 2.5 `npm run dev:web` dev page (source, style/variant, FPS, debug overlay)
- [x] 2.6 Native vs WASM frame parity check

### 3. Verification harness
- [x] 3.1 `test-audio/` generator: house 124, half-time 140, ambient, silence + fade-in
- [x] 3.2 `npm run verify` Playwright harness (timestamps, 8-frame drop strip, FPS)

### 4. Shared engine features
- [x] 4.1 World camera (2D drift/zoom/rotate; 3D perspective + fog; intensity speed; drop lurch)
- [x] 4.2 Event layer (drop, build, breakdown, bigHit, trackChange) + debug overlay
- [x] 4.3 Colour system (cinematic presets, duotones, custom hue, Auto Drift, light/dark)
- [x] 4.4 Real quality presets (render scale, sim size, steps) + Auto
- [x] 4.5 Style interface v2 (category, variants, supportsLight, supportsDepth, event/camera hooks), documented

### 5. Flow Ink 2.0
- [x] 5.1 Stable-fluids sim (advection, divergence, Jacobi pressure, vorticity), hi-res dye
- [x] 5.2 World bigger than screen + camera drift
- [x] 5.3 Depth view (displaced surface, 3D camera, fog) + Flat toggle
- [x] 5.4 Fine detail (filaments, sharpened dye, grain, highlight-only bloom)
- [x] 5.5 Audio mapping per DOCS/16 §5
- [x] 5.6 Variants Ink / Sumi / Marble
- [x] 5.7 Verified on all four test tracks; Quality Bar pass; performance

### 6. Wrap-up
- [x] 6.1 `npm run tauri build` succeeds; desktop runs with system audio
- [x] 6.2 README refreshed; summary at top of this log

## Notes / decisions in flight
- DSP: per-band normalisation + beat tracker rewrite were needed for signals to be usable (see DECISIONS D3/D4). Parity native vs WASM: max diff one rounding quantum (1e-3).
- Event detector verified offline (`npm run events -- <track>`): house-124 build@40.4 drop@49.7 breakdown@83.2; halftime-140 build@16.2 drop@23.0 breakdown@52.8; ambient builds only on swells; silence-fadein no false drop.
- Harness runs on the RX 7700S via system Edge (Playwright's bundled browser build not cached). House track, 1080p Medium: ~165 fps.
- 4.5 interface is in code; documented in the local working notes ("Art-style system") and in `src/styles/visual-style.ts`.
- 1.1: the repo only tracked DOCS/14 (kept) besides assets; the superseded material was the README's old modes/limitations sections, rewritten. Older planning docs referenced by DOCS/16 (05, 15) were never committed.
- The working-notes file is gitignored by design (D12) and exists locally.
- 6.1: release build OK (MSI 3.5 MB, NSIS 2.3 MB); built exe captured "Speakers (Realtek(R) Audio) 48000 Hz" and rendered Flow Ink with a quiet test clip.

## Blocked on Abdul
- Nothing blocking.
