# Avatar quality plan: model, actions and animation

*Version 2, 5 Dec 2026. Version 1 was reviewed the same day; this version closes the review's ten required amendments (section 11 lists what changed). Documentation only: no application code was changed to write either version.*

**Progress:** Phase 0 (baseline) and Phase 1 (natural reactions) done 5 Dec 2026: see [avatar/baseline/README.md](avatar/baseline/README.md). Still open from Phase 0: your ratings, and real frame-rate and memory numbers from your devices. Phase 2 (action list, compositor, motion tests) done the same day: see LEARNINGS. Differences from this plan as written: no request queue (the newer or higher action simply replaces the old one), no hips lock (it would make the feet slide; a head-following camera in Phase 3 instead), limits for the spine are 22° so the bow still works. Phase 3 (gaze targets, idle life, camera follow in close views, reduced motion) done the same day; listening nods at pauses are left for later. Phase 4 (look) done the same day: studio reflections made in code, glossy eyes, less chalky teeth, 30° face lens; add `?oldlook` to compare. Waiting for your rating. Phase 5 (lip sync in three timing classes, emphasis dips with the natural voice) done the same day; the exact class still needs a check with real Kokoro audio on your laptop. Phase 6 (adaptive quality, `?debug` readout, soak test, one leak fixed) done the same day; real frame rates and the 30-minute soak are still to be run on your devices. Phase 7 prepared the same day: a likeness page (`/likeness.html` in dev) and a decision guide ([avatar/MODEL-DECISION.md](avatar/MODEL-DECISION.md)). The decision itself waits for your photos and ratings.

**Scope:** the 3D character only: model, face, actions, animation and its speed. Not in this plan: the Director, generated UI, pointing at single UI elements, any agent framework.

**Status words:** EXISTS · PARTIAL · MISSING · UNVERIFIED (not checked yet). "Computed" means worked out from the code, not yet measured on video.

---

## 1. What the audit found (facts from the files)

### 1.1 Model: `Frontend/public/models/me.glb`

| Item | Value | What it means |
|---|---|---|
| Size | 2.9 MB, Ready Player Me export | Under the 5 MB target |
| Triangles | about 14,600 in total; the head is 4,094 | A low-detail game model |
| Bones | 67 | Normal for RPM |
| Face shapes | 67 on head, teeth and both eyes (52 ARKit + 15 visemes) | Everything needed for expressions and lip sync |
| Textures | 1024 px skin, top and trousers; 512 px normals; hair colour is a flat 2 px image; all JPEG, skin image 37 KB | Little fine detail in the pictures |
| Skin | No normal map, one roughness value 0.7 | Smooth, flat skin |
| Eyes | Roughness 1.0 (fully matte) | No wet highlight. Fixable in code |
| Teeth | Roughness 1.0 | Chalky. Fixable in code |

These numbers describe the file. They do not by themselves prove how close the likeness can get (see Phase 7).

### 1.2 Clips: `Frontend/public/models/animations.glb`

Seven clips: `idle` (10 s), `happy` (3 s), `sad` (2.8 s), `dance` (4.8 s), `jump` (2.6 s), `kiss` (4.6 s), `loser` (3.3 s). Each has 249 tracks, moves every bone including the hips' position, and has no face tracks. Interpolation is LINEAR and STEP (no cubic). The clip file has 82 bones against the model's 67, so some tracks have no target (UNVERIFIED whether that logs warnings).

### 1.3 Who decides what plays today (all producers)

A reply reaches `Avatar.jsx` as a message with three loose fields: `facialExpression`, `animation` (a clip name) and `gesture`.

| Producer | File | What it sends |
|---|---|---|
| Virtual Me answer function | `Frontend/netlify/functions/ask.mjs` `mood()` | Regex on question and answer → face + clip + gesture |
| Portfolio agent | `portfolio_3D/netlify/functions/agent.mjs` `animationFor()` | Model picks emotion (12 allowed) and gesture (9 allowed); clip = `happy` for laugh/proud, `sad` for sad, else `idle` |
| Local instant answers | `Frontend/src/lib/local.js` | Fixed face + clip + gesture per line |
| Action buttons | `local.js` `ACTIONS` (14 buttons) | Same |
| Tap on the avatar | `local.js` `POKES` | Same (one plays `jump`) |
| Client errors | `hooks/useChat.jsx` | `sad` face, `idle` |
| Avatar itself | `components/Avatar.jsx` | `think` while loading; `point` when a panel appears; brow flash and look-at-viewer on each sentence; half smile when a sentence ends |

### 1.4 Where the "silly dance" comes from (EXISTS, wrong)

`happy` is a full-body celebration and plays for ordinary moments: answers containing "merged", "shipped", "first"… (`ask.mjs`), hobby questions, every laugh or proud beat from the agent, and the Laugh and Proud buttons. "Brain offline" errors play `loser`, which looks like mocking the visitor. It is a mapping problem.

### 1.5 Animation code as it is

| Area | Status | Evidence |
|---|---|---|
| Frame order | EXISTS | Mixer (drei `useAnimations`) → cursor look → one gesture → talk sway → breathing → face shapes → visemes → blinks, all in `Avatar.jsx` `useFrame` |
| How layers combine | PARTIAL | Every code layer **adds** to the bone rotation (`+=`). This only works because the playing clip rewrites all 67 bones every frame. Nothing enforces it |
| Gestures | EXISTS | `lib/gestures.js`: nod, shake, shrug, think, bow, wave, laugh, lookAround, lean, point. One slot: a new gesture replaces the running one with no fade. Each fades itself in and out |
| Clip changes | PARTIAL | `.reset().fadeIn(0.5)` and `fadeOut(0.5)`: always 0.5 s, restarts at frame 0, hips move |
| Emotion engine | EXISTS | `lib/emotion.js`; blends face shapes with a smoothing rate of 5 (about 0.6 s to settle, computed) |
| Smile uses cheeks | EXISTS | `smile`, `laugh`, `proud` include `cheekSquint` and `eyeSquint` (`lib/expressions.js`) |
| Breathing | EXISTS | Period about 4 s = about 15 per minute (computed); `Spine.rotation.x` ±0.012 rad |
| Blinks | EXISTS | Random gap 1.5–5.3 s = about 18 per minute (computed) |
| Gaze | PARTIAL | Head and neck follow the **cursor** all the time; eye saccades; eyes go up while thinking; `lookAtViewer` on each sentence. No named targets; eyes do not lead the head |
| Conversation state | MISSING | `lib/conversation.js` only numbers the turns. "Listening / thinking / speaking" exist as scattered flags (`loading`, `isSpeaking()`), not as one state |
| Action list | MISSING | No single list of approved actions |
| Expression extras | PARTIAL | `angry` and `crazy` faces exist with weights at 100% (cartoon level). The agent cannot pick them; the setup panel can |
| Lip sync | PARTIAL | One viseme at 70% at a time; Kokoro gives real timings; the browser voice guesses from text and re-syncs on word events |
| Motion tests | PARTIAL | 60 tests; none for drift, stuck gestures, rapid triggers, unmount, tab sleep |
| Reduced motion | MISSING in 3D | `lib/capabilities.js` detects it and CSS respects it; the avatar ignores it |
| Tab sleep | PARTIAL | Gestures use the wall clock, so an old gesture simply expires. Clip time and the scene clock can jump |

### 1.6 Look

| Area | Status | Evidence |
|---|---|---|
| Lighting | PARTIAL | `Experience.jsx`: ambient + hemisphere + one key light with shadows + two back spotlights (one green). No environment map |
| Camera | EXISTS | fov 40 in every view |
| Tone mapping and colour | UNVERIFIED | Nothing set in code; R3F defaults apply |
| Speed controls | MISSING | No pixel-ratio cap or automatic step-down; the mirror floor draws the scene twice |

---

## 2. Decisions taken from the two reviews

| Point | Decision |
|---|---|
| Baseline before any change | Phase 0 |
| Fix happy mapping before architecture | Kept: Phase 1 |
| Action registry, full contract | Section 5 |
| Bone-level rules and a small compositor | Section 4. Built by tidying `Avatar.jsx`, `gestures.js`, `emotion.js`; no new framework |
| One normalising step for every producer | Section 6 |
| Typed events | Section 6.3, only the events the avatar itself needs |
| Complete emotion matrix | Section 7 |
| Gaze targets | Section 8 |
| Lip-sync accuracy classes | Section 9, Phase 5 |
| Director, generated UI, element pointing | Out of scope; own spec later. `point` stays "toward the panel" |

---

## 3. Phases at a glance

| Phase | Work | Depends on |
|---|---|---|
| 0 | Baseline recordings and scorecard | Nothing |
| 1 | Natural reactions: normaliser + matrix + sizes | 0 |
| 2 | Foundation: registry, compositor rules, lifecycle, tests | 1 |
| 3 | Idle life and gaze targets | 2 |
| 4 | Look: materials, light, camera | 0 (can run beside 2–3) |
| 5 | Lip sync and gesture timing | 2 |
| 6 | Speed and stability | 2–5 |
| 7 | Model decision | 4, 6 |

Each phase: own branch, full test suite green, "after" clips recorded and watched.

---

## 4. Composition rules (who may change which bone, and how)

**One rule above all:** the base clip is the only layer that *sets* a pose. Every other body layer *adds* a small offset on top, in a fixed order, after the mixer has run. No layer reads a value another layer wrote.

**Guard that makes adding safe:** the base clip must have a rotation track for every bone that any layer adds to. Checked once at load; if a bone has no track, the compositor resets it to its rest pose each frame before adding. (Today this holds by luck: every clip has all tracks.)

### 4.1 Order each frame

1. Base clip (mixer) sets all bones.
2. Posture offset for the conversation state (Phase 3).
3. Gesture offsets.
4. Gaze offsets (head, neck).
5. Talk sway.
6. Breathing and weight shift.
7. Clamp: total offset per bone limited (section 4.3).
8. Face shapes: emotion → speech mouth → blink.

### 4.2 Per bone

| Bones | Base clip | Gesture | Gaze | Talk sway | Breathing / shift | Rule when two want it |
|---|---|---|---|---|---|---|
| Hips position | Sets. **Locked to the idle clip's values in standing states** | Never | Never | Never | Never | Exclusive to base |
| Hips rotation, legs, feet | Sets | Never | Never | Never | Weight shift adds ≤ 2° to hips only | Exclusive to base (+ shift) |
| Spine, Spine1, Spine2 | Sets | Adds (bow, lean) | Never | Never | Adds (breath ≤ 1°) | Sum, then clamp |
| Neck | Sets | Never | Adds (35% of head turn) | Never | Never | Gaze only |
| Head | Sets | Adds (nod, shake, tilt) | Adds | Adds (small) | Never | Sum, then clamp; while a head gesture runs, gaze share drops to 50% |
| Shoulders | Sets | Adds (shrug) | Never | Never | Adds (rise ≤ 1°) | Sum |
| Right arm chain | Sets | Adds: **one gesture owns the chain** | Never | Never | Never | Exclusive among gestures |
| Left arm chain | Sets | Adds: **one gesture owns the chain** | Never | Never | Never | Exclusive among gestures |
| Fingers | Sets | Never (for now) | — | — | — | Base |
| Eyes (look shapes) | — | — | Sets through face shapes | — | — | Gaze engine only |
| Brows, lids, cheeks, nose | — | — | — | — | — | Emotion engine: weighted blend of expressions, then brow flash |
| Mouth and jaw shapes | — | — | — | — | — | Speech wins: emotion's mouth part × 0.35 while speaking |
| Viseme shapes | — | — | — | — | — | Speech only |
| Blink shapes | — | — | — | — | — | Blink/wink only: max(emotion, blink) |

"Adds" always means added rotation in radians on the bone's local axes. No layer adds translation.

### 4.3 Limits

Total added rotation per bone is clamped: head ±35° turn, ±20° nod, ±12° tilt; spine ±12°; neck ±15°; shoulders ±20°. Values are starting points to tune in Phase 2 on video.

### 4.4 Body clips other than idle

Full-body clips (`jump`, `sad`…) are *base* clips, not overlays. They are not converted to additive clips in this plan. If a later phase wants an additive or masked clip, that clip is first inspected track by track and tested on video; masks are built from the real skeleton tree.

### 4.5 Compositor duties

Small module (`lib/compositor.js`) called from `Avatar.jsx`. It: accepts action requests; checks them against the registry; resolves conflicts; applies the order above; fades cancelled actions out; restores the base pose; logs state changes and rejected requests (in memory, for tests and a debug panel). Components other than `Avatar.jsx` never touch bones or face shapes.

**Accept when:** tests in section 10.2 pass; a grep shows bone and morph writes only in the compositor path.

---

## 5. Action registry and lifecycle

### 5.1 Fields

| Field | Meaning |
|---|---|
| `id` | Stable name, e.g. `nod_small` |
| `category` | emotion · gesture · attention · reaction · easter-egg |
| `priority` | Higher wins a conflict (0–100) |
| `layers` | What it needs: `face`, `head`, `armR`, `armL`, `spine`, `base` |
| `durationMs` | Expected length |
| `timeoutMs` | Hard limit; after it the action is ended |
| `interruptible` | May a higher or equal priority action replace it |
| `cooldownMs` | Minimum gap before the same id runs again |
| `entryMs` / `exitMs` | Fade in and fade out |
| `conflicts` | Derived from `layers` (same exclusive layer); extra ids can be listed |
| `compatible` | Everything not in conflict; listed only for exceptions |
| `fallback` | Smaller action to use if this one is refused |
| `completion` | `time` (ran its length) · `speechEnd` · `stateExit` (e.g. thinking ends when the answer starts) |
| `allowedSources` | `agent`, `local`, `button`, `avatar` — easter eggs are `button` only |

### 5.2 Life of an action

`requested → accepted | rejected(reason) → entering → active → exiting → done | cancelled(reason) | timedOut`

- **Rejected** when: unknown id, source not allowed, on cooldown, or a conflicting action with higher priority that is not interruptible. A rejected action tries its `fallback` once.
- **Conflict:** same exclusive layer. Higher priority wins; equal priority, the newer wins if the old one is interruptible. The loser exits over its `exitMs` (min 200 ms), never cut.
- **Cancel during a fade:** the exit starts from the current weight, so there is no jump.
- **Interrupt** (visitor barges in, Stop, Esc): every action except blinks and breathing exits within 300 ms; state goes to listening.
- **Rapid triggers:** at most one pending request per layer; later ones replace the pending one.
- **Finished animation ≠ success:** an action is `done` only when its `completion` condition is met. If what it refers to is gone (for example the panel closed during `point`), it is `cancelled(target-gone)` and exits.
- **Unmount:** all actions cancelled, timers cleared, mixer stopped and its cached actions released.
- **Tab sleeps and wakes:** frame time is capped at 50 ms. On wake, actions whose time has passed are marked `done` without being played; the body goes to the posture of the current conversation state. Nothing is replayed.

**Accept when:** every action in a 200-step seeded random run ends in `done`, `cancelled` or `timedOut`; none stays active past `timeoutMs`.

---

## 6. One doorway for every producer

### 6.1 Flow

```
any producer's message (old or new fields)
        ↓
normalise()            lib/avatarEvents.js, the only place that knows old names
        ↓
validated events       emotion + size, action ids, gaze target
        ↓
registry check → compositor → avatar
```

`normalise()` runs in the browser, so all five producers behave the same without being changed at the same time. Phase 1 then updates the two server functions to send the new fields directly; the old fields keep working.

### 6.2 Old values → new

| Old field | Old value | Becomes |
|---|---|---|
| `animation` | `idle` or missing | Nothing (base stays idle) |
| `animation` | `happy` | Emotion happy, size **small** from servers; **medium** from the Laugh/Proud buttons |
| `animation` | `sad` | Emotion sad, small |
| `animation` | `loser` | `apologise_small` (neutral error reaction) |
| `animation` | `jump`, `dance`, `kiss` | Allowed only from a button; from any other source: ignored and logged |
| `animation` | anything else | Ignored and logged. Never guessed |
| `facialExpression` | one of the 12 agent emotions | Same emotion, size small unless the event says otherwise |
| `facialExpression` | `angry`, `crazy`, unknown | `default`, logged |
| `gesture` | one of the 10 known | Matching action id |
| `gesture` | unknown | Ignored, logged |

### 6.3 Events inside the avatar

`emotion {emotion, size, eventId}` · `action {actionId, eventId}` · `gaze {target, eventId}` · `speech {start|stop, timing: exact|estimated, eventId}` · `interrupt {reason, eventId}` · `state {idle|listening|thinking|speaking}`.

Every event carries the turn id that `conversation.js` already makes, so events from an old turn are dropped. No event carries bone values.

**Accept when:** a table-driven test feeds every existing message from `ask.mjs`, `agent.mjs`, `local.js` (all 14 buttons, all pokes, all canned lines) and the error paths through `normalise()` and checks the exact output; unknown values produce a log entry and no motion.

---

## 7. Emotion and reaction matrix

**Emotion and gesture are independent.** An emotion sets the face (and at most a small head move). A body gesture happens only if the event asks for one. Happy never forces a body clip.

### 7.1 Faces by size

| Emotion | Small (default) | Medium | Big |
|---|---|---|---|
| happy (`smile`) | Smile with cheeks at about 40% strength, 0.6 s in, hold 1–2 s, 0.8 s out | 70%, brows lift, + `nod_small` | 100% open smile + `yes_small` (contained hand gesture at chest height, about 2 s). Max once per 3 minutes |
| laugh | Smile medium + short exhale head bob, no sound | Laugh face + `laugh` gesture + laugh sound | Same as medium (no bigger tier) |
| proud | Soft smile, chin up 3° | + `nod_small` | + `yes_small`, rare |
| confident | Slight one-sided smile | + `lean` | — |
| curious | Brow up, slight head tilt | + `lean` | — |
| thinking | Eyes up and aside, brows together | + `think` gesture | — |
| surprised | Brows up, eyes wider, 0.2 s in | + small head pull-back | Button only |
| sad / sympathetic | Inner brows up, gaze down 5–10° | + slow head tilt, slower blink | — (no `sad` clip) |
| embarrassed | Pressed-lip smile, gaze down | + `shrug_small` or head dip | — |
| apologetic (new, built from `embarrassed` + `sad`) | Brows up, small head dip | — | — |
| love, funnyFace | As today, small only | Button or joke lines only | — |
| default | Rest face | — | — |
| angry, crazy | Not available to any producer | — | — |

"Confused" is covered by `curious`; no separate face.

### 7.2 Every existing event

| Event (source) | Today | New |
|---|---|---|
| Greeting (`ask.mjs`, local) | smile + wave | happy small + `wave` |
| "Can't / don't know" (`ask.mjs`) | embarrassed + shrug | embarrassed small + `shrug_small` |
| "Open to / yes" (`ask.mjs`) | smile + nod | happy small + `nod_small` |
| Achievement words (`ask.mjs`) | proud + **happy clip** + nod | proud small + `nod_small`; medium only if the visitor's message was praise or congratulations |
| "Why / how come" (`ask.mjs`) | thinking + think | thinking small + `think` |
| Technical answer (`ask.mjs`) | confident + lean | confident small + `lean` |
| Hobby question (`ask.mjs`) | laugh + **happy clip** + laugh | happy medium (no clip, no laugh sound) |
| Answer ends with a question | curious + lean | curious small + `lean` |
| Default | confident + nod | confident small + `nod_small`, with cooldown so it does not nod on every sentence |
| Agent beat, any emotion | face + clip from `animationFor` | emotion small; `animation` no longer sent; gesture as chosen, validated |
| Agent: nothing found | embarrassed + shrug | embarrassed small + `shrug_small` |
| Agent: off-topic | smile + shrug | happy small + `shrug_small` |
| Server or network error | sad + **loser clip** / sad | apologetic small |
| Loading | thinking + think | state `thinking` (gaze aside), `think` gesture only after 1.5 s of waiting |
| New panel | point | `point` (cancelled if the panel closes) |
| Sentence starts / ends | brow flash, look at viewer / half smile | Same |
| Buttons: Wave, Nod, No, Think, Shrug, Bow, Wink, Look | gesture | Same ids, sizes as registered |
| Button: Laugh | laugh + **happy clip** | laugh medium |
| Button: Proud | proud + **happy clip** + nod | proud medium |
| Button: Sad | sad + **sad clip** | sad medium (clip removed unless you choose to keep it as an easter egg) |
| Button: Jump | surprised + jump clip | **Your decision** (section 13) |
| Buttons: Dance, Kiss | locked, joke reply | Unchanged |
| Tap on avatar | random line; one plays `jump` | Same lines; the `jump` one follows the Jump decision |

**Accept when:** the confusion table (section 10.1) for a fixed set of 40 inputs shows the intended reaction for each; no ordinary answer plays a full-body clip.

---

## 8. Gaze targets (Phase 3)

| Target | When | Behaviour |
|---|---|---|
| `viewer` (the camera) | Default; listening; start and end of each sentence | Eyes and head toward the camera |
| `panel` | A panel just appeared, or `point` is active | Head turns toward the panel side for 1–2 s, then back |
| `away` | Thinking; brief moments in long answers | Eyes up and to one side 5–15°, head follows a little |
| `glance` | Idle, at random every 6–14 s | Small look aside for under 1 s |
| `cursor` | Only when the pointer moved in the last 2 s, and only on devices with a mouse | Weak pull (30% of today's strength) on top of the current target |

Rules: one target at a time plus the optional weak cursor pull; changes are eased over 0.25–0.5 s; a target must hold at least 0.4 s before the next change (no jitter); eyes move first, the head follows about 80 ms later; saccades stay as now.

**Accept when:** seeded test shows no target change faster than 0.4 s and the head never moves more than 60°/s; on video, the avatar looks at the viewer while listening and away while thinking.

---

## 9. Phases in detail

### Phase 0: Baseline (no app changes)

- `tests/tools/record-baseline.mjs` (Playwright): every button, every emotion via the setup hook, every clip, 2 min idle, one talking sample with a fixed audio text; face, half and full views; fixed random seed.
- Each run writes `manifest.json`: commit id, browser and version, OS, GPU string, resolution, pixel ratio, cold or warm cache, SHA-256 of `me.glb` and `animations.glb`, voice used, and for each clip the trigger and its timestamp.
- Face-shape report: for each of the 67 names, which meshes have it, and a still at 100% on the head. Flags missing, mirrored or broken shapes.
- Scorecard "current" column filled where it can be measured in the test browser (file sizes, triangles, draw calls, rates, delays, pops). Real fps and memory come from your laptop and phone through a small on-screen readout.
- You rate the clips.

**Done when:** `docs/avatar/baseline/` has the clips, manifest, shape report and scorecard.

### Phase 1: Natural reactions

Build `normalise()` (section 6), the matrix (section 7) with the three sizes, and the neutral error reaction. Update `ask.mjs` and the portfolio `agent.mjs` to send emotion + size. Big clips leave all reaction paths.

**Done when:** section 6 and 7 acceptance tests pass; before/after clips for every row of 7.2; you rate happy small, medium and big as "right".

### Phase 2: Foundation

Registry (section 5), compositor rules (section 4), lifecycle, conversation state as one value, clip changes that blend from the current pose and never restart a playing clip, hips position locked in standing states. Tests of section 10.2.

**Done when:** all section 10.2 tests pass; Phase 1 clips look the same or better.

### Phase 3: Idle life and gaze

Gaze targets (section 8). Blink and breathing rates measured and kept inside 10–25 and 12–20 per minute (tuned to the character, not forced to the middle). Weight shift every 5–15 s on a different rhythm from breathing. Listening posture. Reduced-motion mode: blinks, breathing and lip sync only; no gestures, no gaze swings, no clip changes.

**Done when:** section 8 acceptance; 2-minute idle clip with no predictable repeat; reduced-motion test passes.

### Phase 4: Look

Eye highlight, teeth, skin tuning; environment map (Poly Haven, CC0); key, fill and rim lights; tone mapping checked in code first; face-view lens test. The green rim light is tested **with** the new setup first and only changed with your approval. Live eyes are judged together with Phase 3 (movement, blinks), not by gloss alone.

**Done when:** you rate materials and lighting 4 of 5 or better on matched stills; no new artefacts.

### Phase 5: Lip sync and gesture timing

Three timing classes, each with its own target:

| Class | Source | What we do | Target |
|---|---|---|---|
| Exact | Kokoro viseme timestamps | Overlapping visemes, start 30–80 ms early, jaw cap | No one-frame flicker; mouth closed on P/B/M in stepped clips; your rating 4 of 5 |
| Estimated words | Browser voice with word events | Guessed visemes re-synced per word, lower strength (about 50%), heavier smoothing | No flicker; mouth stops within 150 ms of audio end; rating 3 of 5 |
| Guessed | Browser voice without word events | Gentle generic mouth movement from text length | Never claims sync; mouth stops with audio |

Emphasis gestures on stressed words only in the Exact class.

### Phase 6: Speed and stability

- Pixel-ratio cap; automatic step-down (mirror floor, then shadows).
- 30-minute scripted session in Chrome with `--js-flags=--expose-gc`: heap sampled every 60 s after a forced GC, plus `renderer.info.memory` (geometries, textures) and mixer action count.
- 20 mount/unmount cycles of the avatar.
- Asset optimisation only if needed, with a before/after check of 67 shapes, 67 bones, all tracks and materials.

**Done when:** laptop 60 fps and phone 30 fps or better in all three views; heap trend under +2 MB per 10 minutes after the first 5 minutes; geometry, texture and action counts identical at minute 5 and minute 30; counts return to the starting value after the mount cycles; any steady rise is explained or fixed.

### Phase 7: Model decision

Decided on evidence, not on triangle count:

1. Three reference photos (front, three-quarter, side), matched by camera angle and lens in the app.
2. Side-by-side stills of the improved RPM model and each candidate.
3. Checklist per pair: face outline, eye shape and spacing, nose, mouth, hairline, skin tone, proportions.
4. Blind rating by you and at least two other people: "which looks more like the photo", 1–5.

| Option | Cost | Effort | Licence note |
|---|---|---|---|
| Keep RPM (improved) | Free | None | Existing file |
| MetaPerson, one selfie export | First export free, 1K textures | Medium | Terms written for businesses: read first |
| MPFB2 in Blender | Free, CC0 | High | Cleanest |
| LAM head (Stage 4 lab) | Free | Prototyped | Non-commercial; head only |

No option is chosen in this plan. Your decision after the ratings.

---

## 10. Tests and scorecard

### 10.1 Behaviour scorecard

| Metric | Definition | Target |
|---|---|---|
| Right reaction | Fixed set of 40 inputs (greeting, small success, praise, milestone, bad news, hard question, error, off-topic, unknown…), intended vs actual in a confusion table. Set grows with real questions later | ≥ 90% match; 0 full-body clips on ordinary inputs |
| Completion | `done` ÷ accepted actions, 200-step seeded run | ≥ 99%; the rest `cancelled` with a reason |
| Stuck | Actions active past `timeoutMs` | 0 |
| Interrupt recovery | 50 seeded interrupts at random points (including mid-fade) | 100% reach listening posture within 300 ms |
| Unknown values | Run through `normalise()` | 0 executed; all logged |
| Pose drift | After 50 gestures + 60 s idle, each bone vs the same idle frame at start | ≤ 0.5° per bone; hips position ≤ 1 mm |
| Idle stability | Per-frame bone angular speed in 2 min idle | No frame above 5× the median |
| Memory | Phase 6 method | As stated there |
| Reduced motion | Test | Passes |

Scores are reported per group (works · looks natural · keeps working · speed · easy to extend), never as one total.

### 10.2 New automated tests (seeded, deterministic)

Conflicting actions on one arm · conflicting head gestures with gaze · repeated interruption · cancel during fade-in and during fade-out · gesture finishing while speaking (lips keep moving) · speaking + pointing together · rapid triggers (20 in 1 s) · unknown or malformed action definitions · missing clip falls back to idle · unmount while an action runs (no errors, no timers left) · tab sleep 60 s then wake (no jump, no replay) · every producer through `normalise()`.

Test hooks: the compositor exposes a read-only snapshot (bone angles, face weights, active actions, state log) under the existing `window.__vm` debug object, and accepts a seed and a manual clock.

Screenshots in tests compare with a tolerance (pixel difference under 2% of the frame in fixed views) because GPUs render slightly differently; numbers from bone snapshots are the primary check.

---

## 11. What changed from version 1

| # | Section | Change | Why |
|---|---|---|---|
| 1 | 4 (new) | Per-bone table: who sets, who adds, clamps, order | V1 layers overlapped on the spine and head |
| 2 | 4.5, 5.2 | Compositor duties and action lifecycle | V1 named a compositor but not its job |
| 3 | 5.1 | Registry grew: category, priority, timeout, entry/exit, conflicts, completion, allowed sources | V1 fields could not resolve conflicts or stuck actions |
| 4 | 7 | Full matrix: every emotion, button, producer, error | V1 detailed only "happy" |
| 5 | 6 | One `normalise()` step and an old→new table | Five producers would have drifted apart |
| 6 | 5.2 | Interrupt, cancel, rapid trigger, unmount, tab wake rules | Were only test ideas in V1 |
| 7 | 10 | Deterministic tests, tolerances, confusion table | "No drift" and "99%" had no definition |
| 8 | 8 | Gaze targets; cursor demoted to a weak, optional pull | V1 kept cursor-following as "looking at you" |
| 9 | 9 Phase 5 | Three lip-sync timing classes with separate targets | One target for all was misleading |
| 10 | 9 Phase 6 | Sampling method and numeric limits for memory | "Stays flat" was not testable |
| 11 | 1.1, Phase 7 | Likeness judged by matched photos and blind ratings | Triangle count is not proof |
| 12 | 1.3, 1.5 | More audit facts: all producers, add-on-top bone writes, smile already uses cheeks, blink and breathing rates computed, reduced motion missing in 3D, conversation state missing | Checked for this revision |
| — | 7.2 | `loser` on errors replaced by a neutral apology | An error must not look like mockery |

Corrections to V1: it said conversation states existed in `conversation.js` (only turn ids do); it listed smile composition as unverified (cheeks are used).

## 12. Remaining risks

- The clamps, sizes and timings are starting values; only video review settles them.
- Hips lock may make `idle` look stiff if the clip relies on hip sway; fall back to locking only the horizontal position.
- Two repos change in Phase 1 (Virtual_Me and the portfolio agent). `normalise()` in the browser makes the order of the two deploys safe.
- Test-browser rendering (no GPU) can hide or invent visual problems; final judgement needs your laptop and phone.
- The 82-bone clip file against a 67-bone model may log warnings or waste time each frame (to check in Phase 0).
- Ratings by one person are subjective; Phase 7 asks for two more raters.

## 13. Decisions needed from you

1. **Jump button and the jump poke:** keep as a button-only easter egg, or remove?
2. **Sad button:** face and head only (recommended), or keep the `sad` clip as an easter egg?
3. **Big happy:** allow at all (max once per 3 minutes, only on explicit milestones or praise), or stop at medium?
4. **Rating:** about 20 short clips before and after each phase: OK?
5. **Green rim light:** may it change if the new lighting tests better with a neutral rim? (It stays unless you say so.)
6. **Start:** approve Phase 0 and Phase 1?

## 14. Not verified yet

Tone-mapping defaults; warnings from the bone mismatch; which face shapes are broken, if any; real fps and memory on your devices; smile onset time on video (computed about 0.6 s); MetaPerson's free-export terms for a personal site.

## 15. Implementation dependencies

- Phase 1 touches: `lib/avatarEvents.js` (new), `Avatar.jsx`, `lib/expressions.js`, `lib/local.js`, `netlify/functions/ask.mjs`, portfolio `netlify/functions/agent.mjs` + `shared/beats.mjs`, tests.
- Phase 2 touches: `lib/actions.js`, `lib/compositor.js` (new), `Avatar.jsx`, `lib/gestures.js`, `lib/conversation.js`, tests.
- No new packages are needed for Phases 0–3. Phase 4 adds one CC0 HDRI file. Nothing paid.
- Stage 4 face-lab work is separate and unaffected; `lib/arkitFace.js` reuses `expressions.js`, so its unit tests run in Phase 1 too.

Sources for the numbers are in the research guide (Krumhuber & Kappas 2005, smile timing; Lee, Badler & Badler 2002, "Eyes Alive"; Andrist et al. 2013, gaze aversion; NIH StatPearls, breathing rate; three.js and R3F docs; Poly Haven licence).

**No application code was changed for this document.**
