# Avatar baseline and Phase 1 result (5 Dec 2026)

Recorded with `cd tests && LABEL=<name> npm run baseline` (see `tests/baseline/`). `before/` is the site before Phase 1 of [AVATAR-PLAN.md](../../AVATAR-PLAN.md); `after/` is the same inputs after it. Each run makes 30 frame strips (8 frames, 0.45 s apart, full-body and face views), `measurements.json`, `manifest.json` (browser, GPU, seed, file hashes) and `face-shapes.jpg`. Only the six strips that changed most are kept in git, to keep the repo small; run the recorder to get the rest.

## Read this first: limits of these recordings

- They were made in a cloud test browser with **software graphics, about 2.4 frames per second**. Poses and reactions are real; smoothness, frame rate and anything timing-sensitive are **not** measurable here.
- The test browser has **no speech voice**, so each sentence lasts about 1 second. Faces are held much shorter than on the real site, and long clips are cut off early.
- Blink and breathing counts are sampled at that low frame rate, so they are rough.
- `hipsTravelCm` is "hips movement × 100 in the skeleton's own units". Whether one unit is a metre has not been checked, so use it only to compare before and after.
- The face-shape sheet is badly framed (the idle clip sways the head out of the crop). The crop is wider for the next run.

Your own eyes on the real site are still needed: see "To check on your laptop" below.

## What changed in what the avatar does

Same inputs, before and after. "Head speed" is the fastest head turn seen, in degrees per second.

| Input | Before | After | Head speed |
|---|---|---|---|
| Answer with "merged" (old server message: proud + `happy` clip + nod) | Full-body celebration: head thrown back | Stays standing; proud face (small) + one small nod | 54 → 19 |
| Hobby answer (laugh + `happy` clip + laugh) | Head whips to the side, celebration clip | Stays upright; smile, half-size laugh bob, no laugh sound | 75 → 17 |
| "Brain offline" error (sad + `loser` clip) | Hand to the forehead, body swings | Stays standing; apologetic face + small head dip | 127 → 15 |
| Laugh button | `happy` clip + laugh | Laugh face (medium) + laugh gesture + sound, no clip | 38 → 18 |
| Proud button | `happy` clip + nod | Proud face (medium) + nod, no clip | 43 → 10 |
| Sad button | `sad` clip | Sad face (medium) + slow head tilt, no clip | 30 → 12 |
| Jump button | `jump` clip | Unchanged (button-only joke) | 68 → 73 |
| Greeting, technical, "why", "don't know" | Small gestures | Same gestures; nod is now one small nod, shrug is 70% size | about the same |

Strips to compare: `before/server-achievement-full.jpg` vs `after/…`, and the same for `server-hobby-face`, `server-error-offline-full`, `button-laugh-full`, `button-proud-face`, `button-sad-face`.

**Not yet proven by these strips:** that the small smile and the apologetic face *read* well. The sentences are too short in the test browser to hold a face. That needs the real site with voice.

## Scorecard: current values

| Group | Metric | Value | How / confidence |
|---|---|---|---|
| Technical | `me.glb` size | 2.9 MB | File |
| Technical | `animations.glb` size | 1.2 MB | File |
| Technical | Triangles | about 14,600 (head 4,094) | `gltf-transform inspect` |
| Technical | Bones | 67 (clip file has 82) | File |
| Technical | Face shapes | 67, present on all four face meshes, none missing | Recorder |
| Technical | Textures | 16 images, largest 1024 px | File |
| Technical | Frame rate, draw calls, load time | **Not measured on real devices** | Open the site with `?debug` on your laptop and phone and read the box in the corner |
| Technical | Geometries / textures after 6 busy minutes | 39 / 29, unchanged | Soak test, cloud test browser |
| Technical | Geometries after 20 avatar remounts | 39 → 139 before, 39 → 39 after the fix | Soak test (glasses were never disposed) |
| Technical | JS heap over 6 busy minutes | 25.7 → 26.7 MB, flat from minute 3 | Soak test; too short for the growth rule |
| Motion | Blink rate | about 14–16 per minute | Rough (low frame rate); target 10–25 |
| Motion | Spine cycles in idle | about 17 per minute | Rough; includes the idle clip's own sway; target for breathing 12–20 |
| Motion | Fastest head turn on an ordinary answer | 54–127 °/s before → 15–19 °/s after | Recorder, same inputs |
| Motion | Idle sway | Head moves far enough to leave a face-view crop | Seen in strips; Phase 2 (hips rule) |
| Motion | Pops on clip change, foot sliding, trigger delay | **Not measured** | Needs 60 fps capture and the Phase 2 state log |
| Behaviour | Full-body clips on ordinary answers | 3 of 7 server cases before → 0 of 7 after | Strips + `reactions.spec.js` |
| Behaviour | Unknown or retired clip names executed | 0 | `unit-avatar-events.spec.js` |
| Behaviour | Stuck actions / drift after 50 gestures / recovery after 50 interrupts | 0 / 0° / 50 of 50 | `unit-compositor.spec.js` (simulated skeleton, manual clock) |
| Technical | Console errors at load | 48 → 0 | Clip tracks for missing bones dropped (Phase 2) |
| Behaviour | Right reaction on the 40-input set | **Not measured** | Set is built in Phase 2 |
| Visual | Likeness, materials, lighting | **Not rated** | Your rating; Phase 4 and 7 |

## To check on your laptop (5 minutes)

On the deployed site, with sound on:

1. Ask "What open source has he merged?" → he should smile and nod once, **not** celebrate.
2. Say "Great work, congratulations!" → a slightly bigger smile and a nod.
3. Press Laugh, Proud, Sad → face and head only, body stays in place.
4. Press Jump → still jumps (kept as a joke button).
5. Rate each: too little / right / too much. Tell me which feel wrong.
