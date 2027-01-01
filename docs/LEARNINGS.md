# What we learned building Virtual Me

A running log of decisions, gotchas and numbers, so future work (and future assistants) don't relearn them. Newest first. Add to it whenever something surprises you.

## 2027-01-01 (Voice input on the device: TinyASR)

- **What it is.** Telegram's TinyASR (Apache 2.0) compiled to WebAssembly, run in a worker (`src/lib/localVoice.js`, `localVoice.worker.js`). The engine (0.9 MB) and the pause detector (1.9 MB) are in `public/asr/`; the language packs (33 to 39 MB) come from the model's Hugging Face page and are kept in the Cache API (`vm-voice-10`).
- **Ask first.** Nothing downloads until the visitor says yes in the card (`VoiceSetup.jsx`). The yes is remembered (`vm-local-voice`); on the next visit the first mic tap brings the model back from the cache. "Turn off and delete" removes both.
- **When it is used.** Mic tap: on-device if turned on, else the browser's own recognition, else (Firefox and others) the card. So nobody pays the download without choosing it.
- **One thread only.** The threaded build needs cross-origin isolation headers, and those would break the room's Browser app (an iframe of the portfolio). One thread ran at 0.6 to 0.9 of real time on a slow test machine, about 90 MB of memory with a model loaded.
- **Ending the turn.** The library reports an end-of-turn score; above 0.5 we send. On flat, robotic test audio the score stayed under 0.5, so there is also a plain rule: 1.3 s with no new words sends the question. 8 s of nothing gives up.
- **One language per session.** Changing language means another pack, so only one is loaded at a time.
- **Not proven.** Tested with synthetic English speech only. Sinhala and Tamil load and start, but synthetic voices for them came out as nonsense and the project publishes no accuracy number for Sinhala: they are marked beta. Context biasing (`tinyasr_session_set_context`) made no difference in tests, so it is not used. The Hugging Face download could not be reached from the test machine; the same files were served locally.
- **Testing.** `tests/voiceText.test.mjs` covers turning events into text. For a browser test, Chrome's `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=file.wav%noloop` feeds a recording in as the microphone, and `window.__VM_ASSETS = { asrModels: '/local/' }` points the packs at local copies.

## 2027-01-01 (The room: computers, books, tour; see ROOM.md)

- **A box with a different material on each side is six draw calls.** Seven books built from such boxes cost more than the whole room (about 140 of 251 calls). One plain material for the boards plus a flat plane for each picture, and a single block per book while nobody is at the shelf: 251 to about 132 calls.
- **Look at triangles per mesh before blaming the scene.** Two bed sheets and a mattress were over 60% of the "low poly" room. Simplifying only meshes above 30,000 triangles (meshoptimizer, error 0.002) took 178,000 to 82,000 with no visible change; low-poly parts must be left alone.
- **Camera-controls counts the azimuth from 0 to 2π after `normalizeRotations()`.** Our limits were written around a negative angle from `atan2`, a full turn away, so the first drag (or any `rotate()`) threw the view about 26 degrees to the nearest limit. Limits must be in the same range as the camera's own angle. Found only because a new idle sway called `rotate()`.
- **A page laid on 3D glass beats a texture for anything to read or click.** The desktop is ordinary DOM with a CSS `matrix3d` computed from the monitor's projected corners each frame, snapped to whole pixels at rest. Text is sharp, links and the keyboard work, and it is accessible.
- **Do not show two versions of one thing.** The monitors showed a fake terminal until clicked, then the real desktop. Painting the real desktop's look on the idle canvas, at the pixel size the real one will have, makes the change invisible.
- **A software renderer tells you nothing about frame rate.** All time went into emulating the GPU; JavaScript was negligible. Draw calls and triangles can be measured there, smoothness cannot.
- **Test scripts that click by button text break when labels change.** Prefer roles and stable names.
- **The link preview (`og.jpg`) should be the 3D picture alone.** Sites show the title and description as text beside it anyway.
- **Text for search engines belongs under the loading cover, not `display: none`,** and with JavaScript off it should become the page (a `noscript` style removes the cover).

## 2026-12-05 (Avatar plan, Phase 7 prepared: model decision)

- Guide: [avatar/MODEL-DECISION.md](avatar/MODEL-DECISION.md). The decision waits for your photos and ratings; nothing was replaced.
- **Likeness page** (`Frontend/likeness.html`, dev only, not in the production build): loads any GLB (the current model by default, or a MetaPerson / MPFB2 / Avaturn export), renders it from front, three-quarter (35°) and side with the same neutral light and a 25° portrait lens, next to up to three photos you pick. Overlay slider, 1–5 ratings per feature, a blind A/B mode, results copied as JSON. Photos stay in the browser tab; nothing is uploaded or written to disk.
- It uses plain three.js, not the app, so a candidate model does not need the app's bone or mesh names. The head is found from a bone named "Head" (or "mixamorig:Head"), else the top 13% of the model.
- It shows each file's own colours: the current model's file has brown hair (the site recolours it), so judge shape more than colour.
- **Options re-checked 5 Dec 2026:** MetaPerson's first avatar and export are free, but its page does not say whether a personal site may use it (commercial integration needs a paid plan). MPFB2 2.0.17 was released 22 Jul 2026 (CC0 assets). Avaturn: production needs PRO ($800/month); current status not confirmed by Avaturn itself.
- Rule proposed: keep the current model if your overall rating is 3 of 5 or more, or if a candidate does not win at least 2 of 3 blind rounds.

## 2026-12-05 (Avatar plan, Phase 6: speed and stability)

- **Adaptive quality** (`lib/quality.js` + drei `PerformanceMonitor` in `Experience.jsx`). Three steps: **high** (pixel ratio up to 2, mirror floor, shadows) → **medium** (1.5, plain floor) → **low** (1, no cast shadows). Phones and small machines (touch, ≤ 4 GB or ≤ 4 cores) start on medium; others on high. Under about 32 fps it steps down, above 55 back up, never above where it started; after flipping 3 times it stays on the lower step. Face textures and face animation are never reduced.
- **Why the mirror goes first:** `MeshReflectorMaterial` draws the whole scene a second time. Before this, every device paid for it, and nothing capped the pixel ratio beyond R3F's default of 2.
- **Readout:** add `?debug` to the address: frame rate, frame time (median and 95%), quality step, pixel ratio, draw calls, triangles, geometries, textures, JS memory. Draw calls count every pass of a frame (`gl.info.autoReset = false` in debug).
- **Leak found and fixed:** every remount of the avatar left **5 geometries** behind (39 → 139 after 20 remounts). They were the code-made glasses (`Glasses.jsx`: rim, lens, two arms, bridge), never disposed. Now freed when the avatar is removed; 20 remounts: 39 → 39. In practice a remount only happens when the persona changes, so the impact was small, but it grew without limit.
- **Soak test:** `cd tests && SOAK_MIN=30 LABEL=laptop npm run soak` (not part of `npm test`). Gestures, questions and interruptions non-stop; memory sampled each minute after a forced GC; then 20 remounts. Pass rules: geometries, textures, animation actions and bindings identical at the end; back to the start after the remounts; with 15+ minutes, heap growth under 2 MB per 10 minutes after minute 5.
- **Result in the cloud test browser, 6 minutes** (`docs/avatar/baseline/soak-cloud-test-browser.json`): geometries 39, textures 29, actions 1, bindings 201, all unchanged; JS heap 25.7 → 26.7 MB, flat from minute 3. Six minutes is too short for the growth rule; the 30-minute run is for your laptop.
- **Not measured here:** real frame rates. The test browser renders at 2–4 fps in software, so the scene always drops to "low" there. Asset optimisation was not needed (2.9 MB model, 14.6k triangles) and not done.
- Tests: `unit-quality.spec.js` (4): suite **183 passed, 3 skipped**.

## 2026-12-05 (Avatar plan, Phase 5: lip sync and emphasis)

- **Before:** exactly one mouth shape at a time at 70%, the same for every voice, whether its timing was exact or a guess.
- **Now** (`lib/lipsync.js`, pure): the voice says which shape is due now, which is next and how soon; the lips blend toward the next shape before the current one ends. Three classes, because the timing quality differs:

  | Class | Voice | Peak | Next shape starts | Feel |
  |---|---|---|---|---|
  | exact | Kokoro (real viseme timestamps) | 0.70 | 60 ms early, and looked up 40 ms ahead of the audio | crisp |
  | words | Browser voice that reports words | 0.50 | 90 ms early | softer |
  | guessed | Browser voice without word events | 0.38 | 120 ms early | gentle only |

- Lips shut fast for P/B/M (open shapes let go at once). The total opening is capped at the class peak. After the audio ends the mouth is at rest within about 150 ms.
- A browser voice counts as "words" from its first word event on (`speech.js` `reportsWords`); before that, and with voices that never send events, it is "guessed". **Lip sync with the browser voice is an estimate and is not claimed to be accurate.**
- **Emphasis** (natural voice only, because only it has word times): a tiny head dip (`beat`, about 3°, 0.42 s, peak early) and a small brow lift, requested 120 ms before the word so it peaks as the word starts. Words chosen from the text: numbers and content words of 6+ letters, at least 1.5 s apart (`pickBeats`). There is no pitch data, so this is a guess at where the stress falls. `beat` has the lowest priority, so it never interrupts a real gesture; a beat that is already late is skipped.
- `window.__vm.mouthClass()` and `.lips()` (with `?debug`) show the class and the current weights.
- **Could not be tested here:** the natural voice needs WebGPU, which the test browser lacks. Exact-class behaviour is tested on a hand-made timeline (unit tests); how it looks with real Kokoro audio needs your laptop.
- Tests: `unit-lipsync.spec.js` (9) + 1 in `reactions.spec.js`. Full run: 173 passed with one new expectation wrong (it sampled the P closure too late); fixed and those specs re-run green, so the suite stands at **177 passed, 3 skipped**.

## 2026-12-05 (Avatar plan, Phase 4: look)

- **Checked first, nothing to fix:** the renderer already uses ACES Filmic tone mapping, sRGB output and correctly tagged colour textures (R3F 8.13 defaults with three 0.153; `useLegacyLights` is true).
- **Studio reflections without a download:** drei `<Environment>` with four `<Lightformer>` panels (warm key front-right, cool fill left, top, and a green ring matching the rim light), drawn once into a 256 px reflection map. No HDRI file, no third-party request, no licence to track. Ambient 0.5 → 0.3 and hemisphere 0.85 → 0.6 to make room for it. The key light, both rim lights (incl. the green one) and shadows are unchanged.
- **Surfaces** (`lib/looks.js` `SURFACES`): eyes roughness 1.0 → 0.08 (they were fully matte), teeth 1.0 → 0.35, skin 0.7 → 0.6 with reflections at 40%. **Hair stays matte** (0.78): a glossier value looked like plastic. **Clothes reflect at 20%**: the file marks them metallic, and full reflections made the collar look like satin.
- **Face lens:** face view now uses a 30° camera angle instead of 40°, with the camera 1.36× further back so the framing is the same. Flatter, more portrait-like. Other views stay at 40°.
- **Compare on any device:** add `?oldlook` to the address to see the previous look.
- Before/after stills: `docs/avatar/look/`. Honest reading: the face has more shape (soft shadow under the cheeks and chin) and a slightly warmer tone; the change is modest, and the eye highlight is small because the eye texture already had a painted one. Likeness is unchanged: that is the model (Phase 7).
- Not done: skin detail (the model has no skin normal map), a real shadow tune, sheen on skin (would need MeshPhysicalMaterial; judge the current result first).
- Tests: no new ones (visual phase); suite still **155 passed, 3 skipped**.

## 2026-12-05 (Avatar plan, Phase 3: gaze, idle life, camera follow, reduced motion)

- **Gaze targets** (`lib/gaze.js`, pure): `viewer` (default, listening, each sentence start), `away` (up and to one side while thinking), `panel` (1.6 s when a panel appears), `glance` (a short look aside every 6–14 s when idle). A target is held at least 0.4 s; the eyes go first and the head follows 80 ms later; the head never turns faster than 60°/s.
- **The cursor no longer steers the head.** It only pulls weakly (30% of before) for 2 s after it moved, and never on touch screens.
- Eyes: `emotion.js` got `aim(x, y)`; the gaze module's eye offset is added to the existing small eye movements. Once `aim` is used, "eyes up while thinking" comes from the gaze module.
- **Listening** is now a real state (`conversation.js` `setListening` / `isListening`, set by the mic button): eyes on the viewer, no glances, a slight lean forward (Spine1 +0.05 rad).
- **Posture shift:** a new small lean of the spine (at most 1.4°) every 5–15 s, on its own rhythm. Spine only, so the feet stay where the clip puts them.
- **Camera follows the head in close views** (face, bubble, phone-with-panel): `Experience.jsx` moves the camera sideways and up/down by 75% of the head's slow drift from its average position (`setFocalOffset`). Measured first: in face view the idle clip carried the head across **18% of the screen width** (about 19 cm of sway). With the follow on it was 13.5% in the test browser, which runs at 2 frames per second and so lags; at normal frame rates it should be about a quarter of the original. **camera-controls: focal offset +y moves the view down.**
- **Reduced motion** (system setting): gestures are refused by the compositor, no clip other than idle, no head gaze, sway, lean or posture shift. Blinks, breathing, eyes, face and lip sync stay.
- Blink and breathing code is unchanged: computed rates (about 18 and 15 per minute) are already inside the targets.
- **Not done:** nods at the visitor's pauses while listening (needs pause detection from the mic), blinks timed to speech pauses.
- Tests: `unit-gaze.spec.js` (8) + 2 in `reactions.spec.js` (reduced motion; looks away while waiting, back when the answer arrives): suite **155 passed, 3 skipped**.

## 2026-12-05 (Avatar plan, Phase 2: action list, compositor, motion tests)

- **Action list** (`lib/actions.js`): 14 approved actions, one per code gesture. Each has a priority, the one body part it owns (`head`, `armR`, `armL`, `spine`), length, time limit, fade-out time, cooldown, optional fallback and who may ask for it. `checkAction()` refuses broken definitions.
- **Compositor** (`lib/compositor.js`, no three.js, manual clock for tests). Frame order in `Avatar.jsx`: clip sets the pose → `begin()` remembers it → gaze → gestures → talk sway → breathing → `end()` clamps the total added rotation per bone (head 35° turn / 20° nod / 12° tilt, spine 22°, shoulders 20°).
- **Rules:** two actions that own the same part can't run together. Higher priority wins (equal: newer). The loser **fades out** (at least 200 ms) from its current weight, so there is no jump. Different parts run together (pointing + nodding). A refused action tries its fallback once (`yes` → `nodSmall`). There is no queue: simpler, and nothing can pile up.
- **Life of an action:** accepted → active → done, or cancelled / timedOut with a reason; all logged (`window.__vm.compositor.snapshot()` with `?debug`).
- **Interrupt:** a new turn (asking again, Stop, any button) fades everything out within 300 ms. **Thinking** is a held action: it starts only after 1.5 s of waiting, holds, and finishes its pose when the answer starts. **Point** is cancelled if the panel closes.
- **Tab sleep:** actions run on the wall clock, so after a sleep they are simply over. Nothing is replayed.
- **Gaze** gives way: while a head gesture runs, cursor-following drops to half, so a nod stays readable.
- **Clip changes** blend from the current pose (0.25 s into a clip, 0.5 s back to idle) and a clip that is still playing is never restarted. First load has no fade (no T-pose blend).
- **Cooldowns moved** from `avatarEvents.js` to the action list (`nodSmall` 5 s, `yes` 3 min; buttons skip them).
- **Bug fixed: `npm run dev` crashed** since the Stage 4 merge. Vite's dev server scans every HTML file in `Frontend/`, found `face-lab.html`, and failed on its renderer (needs a newer three). `vite.config.js` now scans `index.html` only. Production builds were never affected.
- **Bug fixed: 48 console errors at load.** The clip file has tracks for 15 end-bones and the Armature wrapper that are not in the rendered skeleton ("PropertyBinding: node not found"). Those tracks are now dropped when the clips load; they never moved anything.
- **Not done on purpose:** no hips lock. Scaling the idle clip's hip sway without leg IK would make the feet slide. The face-view framing problem is better solved by a camera that follows the head (Phase 3).
- **Checked in dev mode too** (React StrictMode mounts twice): the compositor accepts requests after the second mount (`resume()`), zero console errors.
- Tests: `unit-compositor.spec.js` (16: conflicts, fallback, cooldown, cancel mid-fade, 50 interrupts, rapid triggers, 200 random steps, held action, drift after 50 gestures, clamps, tab sleep, dispose) + 3 new in `reactions.spec.js`: suite **135 passed, 3 skipped** (button tests run on desktop only).

## 2026-12-05 (Avatar plan, Phase 0 + 1: baseline and natural reactions)

- Plan: [AVATAR-PLAN.md](AVATAR-PLAN.md). Results and limits: [avatar/baseline/README.md](avatar/baseline/README.md).
- **The "silly dance" was a mapping problem.** The `happy` clip (a full-body celebration) played for any answer with "merged", "shipped", "first"…, for hobby questions and for every laugh/proud beat from the agent. Errors played `loser`.
- **One doorway:** `lib/avatarEvents.js` `normalise()` turns every message (server, agent, local, button, poke, error) into emotion + size + gesture. Old clip names are translated there and nowhere else: `happy` → smile, `sad` → sad face, `loser` → apologetic + head dip. Unknown values are dropped and noted, never guessed. **Emotion never forces a body clip.**
- **Sizes:** small 0.6 (default), medium 0.85, big 1.0 of the face's strength (`emotion.js` `set(name, strength)`). Medium adds one small nod; big adds a contained "yes" (hand to chest height) and is limited to once per 3 minutes.
- **Clips now:** only `jump`, only from its button (and the "tickles" tap). `dance` and `kiss` stay locked.
- **New small gestures** (`gestures.js`): `nodSmall` (one nod, about 8°), `dip` (apology), `tilt` (sympathy), `yes`. Server nods become `nodSmall` with a 5 s cooldown, so it does not nod on every sentence. Gestures can play at reduced size (Avatar applies the gesture, then keeps only `scale` of what it added).
- **Arm axes for `yes`** (found by screenshots): `RightForeArm.rotation.z` negative bends the forearm forward and up; `RightArm.rotation.z` negative lifts the elbow. `rotation.x` on the forearm (used by wave) swings it out sideways instead.
- **Servers:** `ask.mjs` `mood()` sends `size` and always `animation: "idle"`; praise in the question ("congratulations", "great work"…) makes it medium. Portfolio `agent.mjs` `animationFor` always returns `idle`. Old cached clients and old server messages still work through the doorway.
- **Baseline recorder:** `cd tests && LABEL=before npm run baseline` (not part of `npm test`; about 17 minutes). `BASELINE_URL=` records an already running site.
- **Limits of the cloud recordings:** software graphics at about 2.4 fps and no speech voice (each sentence lasts about 1 s), so smoothness, frame rate and how well small faces read are not proven there.
- **Found on the way:** the idle clip sways the head a lot (it leaves a face-view crop); all 67 face shapes exist on all four face meshes; fastest head turn on an ordinary answer went from 54–127 °/s to 15–19 °/s.
- Tests: `unit-avatar-events.spec.js` (17) + `reactions.spec.js` (4): suite **101 passed, 1 skipped** (the button test runs on desktop only).

## 2026-12-05 (Stage 4: face experiment, first findings)

- Full write-up: [research/2026-12-05-stage4-face-lab.md](research/2026-12-05-stage4-face-lab.md).
- **Licence:** LAM weights are **CC-BY-NC-4.0** (repo `LICENSE_WEIGHT`). OK only while the portfolio stays personal, ad-free and non-commercial. FLAME flavour (`flame2023.pkl`, Open or not) still unknown.
- **Driving the head in the browser works without Audio2Expression:** `@myned-ai/gsplat-flame-avatar-renderer` 1.4.0 (MIT) reads 52 ARKit weights per frame. `lib/arkitFace.js` builds them from our emotion engine + current viseme + blinks; expressions moved to `lib/expressions.js` (shared with `Avatar.jsx`, which is unchanged otherwise). Mouth test screenshots: PP, aa, O, U all visible on the sample head.
- **three:** the renderer's `three >= 0.150` claim is wrong (needs `RGBIntegerFormat`, not in 0.153). The face lab uses a second copy, `three-lab` (three 0.173.0), via `vite.face-lab.config.js`, so the site keeps 0.153 + R3F 8.
- **Canvas gotcha:** in a container without a fixed height the renderer's canvas keeps growing it (each resize makes it taller); give the container a fixed height and the canvas `position: absolute; inset: 0`.
- Face lab is dev only (`npm run face-lab`); the production build has no splat code (checked `dist/`). The sample head is git-ignored (`npm run face-lab:sample`).
- **Any face:** the lab takes any LAM head ZIP (file picker or drop). The renderer needs one folder with `skin.glb`, `offset.ply`, `vertex_order.json`, `animation.glb` (+ optional `iris_occlusion.json`) and uses the *last* folder in the ZIP; the Hugging Face demo's `h5_render_data.zip` has no `animation.glb`. So the lab rebuilds a clean ZIP in the browser (JSZip) and borrows the sample's body clips. The renderer only accepts a path ending in `name.zip` (a blob URL fails its check) and loads it with `fetch`, so the lab serves the file from a made-up local path through a small `fetch` wrapper. Tested with an H5-shaped ZIP (loads) and a non-LAM ZIP (clear error).
- FPS in the cloud test browser (software WebGL) is 5–8: meaningless; measure on real devices.
- Tests: `unit-arkit.spec.js` (52 keys in 0..1, only real ARKit names, lips only while speaking, expressions + blinks): suite **60/60**.

## 2026-12-05 (Stage 3, third slice: phone, panel buttons, timing)

- **Phone layout:** with a panel open on a phone in portrait, the panel sat over the avatar's face. Now the camera switches to an `under` view (`Experience.jsx`: aims above the head) so the face sits in the gap between the panel and the captions. It goes back to the chosen view when the panel closes. Checked with Pixel 7 screenshots: diagram, chart, Lab, full screen.
- **Loading state:** while Mermaid or ECharts loads, the panel says "Drawing the diagram…" / "Drawing…" instead of an empty box (on a phone the first diagram took over 1.5 s).
- **Panel buttons:** **Explain this** asks the agent about what is on screen (the panel's own text goes in the question, max 480 chars) and keeps the panel up while he explains. Trading diagrams (FIX, order, exchange, gateway…) also get **Simulate an exchange outage**, which opens the Lab. Both are counted on /insights (`vm_panel`).
- **Timing the first panel:** the portfolio's `npm run agent:eval` now reads the stream as it arrives and prints the time to the first spoken beat and the panel's delay after it (median and max). Over 3 s is flagged. It also now counts panels the server sends as their own `show` event (timeline, open-source chart); before, those were missed.
- Tests: `stage3.spec.js` + panel-buttons test: suite **52/52**.

## 2026-12-05 (Stage 3, second slice: point, diagrams, dashboards)

- **Point gesture** (`lib/gestures.js` `point`, 2.4 s): head turns toward the panel (+0.4 rad Y) and the left arm lifts and swings out (`LeftArm` x -0.75, z +0.3; `LeftForeArm` x -0.25). The axes were found by trying variants and screenshotting (`window.__vm.GESTURES` can be overridden live). `Avatar.jsx` plays it once whenever a *new* panel appears (a `lastPanel` ref); not in bubble view, where the arm is off screen.
- **Real diagrams with Mermaid 12.3.0** (`components/stage/MermaidDiagram.jsx`): the agent's `{nodes, edges}` become Mermaid text in our code (`toMermaid`, labels escaped), so the model never writes Mermaid. `securityLevel: 'strict'`, `htmlLabels: false`. Loaded with `import('mermaid')` only when a diagram panel shows (own chunks, not in the first load). If it fails, the old list diagram shows instead.
- **Template dashboards with ECharts 6.1.0** (`components/stage/EChart.jsx`): core + bar chart + grid/legend/tooltip + SVG renderer only, lazy-loaded. Horizontal stacked bars, `role="img"` with a text summary for screen readers, a text list if loading fails. Bigger in full screen.
- **Charts come only from data, never from the model.** `beats.mjs` still refuses `type: chart` from the LLM. The portfolio builds the open-source chart itself (`ossChart`: PRs per project, merged vs in review, from the portfolio's own open-source entries) and sends it when the visitor asks about open source and the model gave no panel. Labelled *From his portfolio*, with sources. 22 agent unit tests.
- Chart height is 24 px per project + 44, so 8 projects fit the half-screen panel without scrolling.
- Tests: `stage3.spec.js` now also checks the Mermaid SVG and the ECharts image: suite **50/50**.

## 2026-12-05 (Stage 3, first slice: studio)

- **One stage panel** (`components/stage/StagePanel.jsx`) replaces the floating card: the current panel, a **history tray** ("Earlier in this chat": every panel of the conversation, click to bring one back), a close button and **full screen**. Agent panels and the Lab share it.
- **Full screen:** the panel fills the screen with bigger text and the 3D canvas shrinks into a **round bubble** in the corner (`App.jsx` wraps the Canvas; R3F resizes with its container). A dedicated `bubble` camera view frames head and shoulders; the previous view comes back on exit.
- **Modes** above the suggestions: **Talk** (topics as before), **Explain** (explain-style questions; on desktop an empty stage panel invites "how does X work"), **Lab** (simulation), **Learn** (shown as "soon": quizzes come in Stage 5).
- **Lab: FIX order lifecycle** (`lib/sim/fixLifecycle.js`, pure + unit-tested; `components/stage/SimPanel.jsx`): NewOrderSingle → risk checks → journal → exchange → ack → partial fill → fill. **Exchange outage** scenario: missed heartbeats → TestRequest → session down, order held → Logon → ResendRequest replays from the journal → fills. Play / Pause / Step / Reset, choose the scenario first or **Inject outage now** while the order is still on its way (only before the exchange acks). Node lights and order state update per step.
- **Narration:** with Narrate on, the avatar says each step and the next one starts when it has finished talking (`idle` from `useChat`); off, steps run every 1.1 s.
- Labelled **Simulation**; generic textbook FIX only (no real firm's design or numbers).
- Tests: `stage3.spec.js` (tray, full screen bubble, modes, Lab outage run, inject outage) + `unit-sim.spec.js`: suite **48/48**.

## 2026-12-05 (clean-up)

- **One package manager: npm.** `yarn.lock` and `pnpm-lock.yaml` (both from the 2024 init) replaced by `package-lock.json`; tests install with `npm ci`.
- **Dependencies:** removed `@react-three/xr` (never imported); `@react-three/drei` 9.75 → **9.122.0** (fixes the high-severity `lodash.pick` advisory), `vite` 4 → **5.4**, `@vitejs/plugin-react` 3 → **4**. `npm audit` for Frontend: 5 → 2, and the remaining two are dev-server only (esbuild in vite ≤ 6; fixing needs vite 7). three stays at 0.153 (drei 9.122 shows a peer warning from `@monogrid/gainmap-js` wanting a newer three; nothing we use loads gain maps). Build 1,360 kB / 397 kB gzip; all 32 tests pass.
- **Fonts self-hosted:** Poppins 500/600/700 and Work Sans 400/500/600 (latin, woff2, 108 KB total, OFL-1.1, from @fontsource 5.3.0) in `public/fonts/`. The smoke test now fails if the page requests **any** third-party host on load, and checks Poppins is available.
- **Removed:** the old `Backend/` (Express + Rhubarb + ffmpeg binaries, 666 files, ~500 MB locally; most of GitHub's 85 Dependabot alerts came from its `package-lock.json`) and `public/models/rpm.fbx` (2 MB, never loaded). Both remain in git history.
- **Secret in history:** `Backend/service-account.json` (a Google Cloud service-account key for project `neural-map-430119-j5`) was committed in 2024 and deleted from the tree in Oct 2026, but it's still in the public history. Deleting the file doesn't make it safe: the key must be **deleted in Google Cloud** (IAM → Service accounts → Keys).

## 2026-12-05 (Stage 2: thinking)

### Where the brain lives
- **The agent runs on the portfolio site (`/api/agent`), not here.** The LLM keys and the knowledge pack are there; Virtual Me keeps no keys. `/api/ask` calls the agent server-to-server and **falls back to the plain chat stream** if the agent isn't deployed, is busy or fails before its first beat (`VM_AGENT=0` turns it off).
- Provider list, cooldowns and the streaming client moved to the portfolio's `netlify/shared/llm.mjs`, shared by `/api/chat` and `/api/agent` (chat behaviour unchanged; checked with a mocked provider).

### One model call, not a tool loop (decision)
- `ask_portfolio` (retrieval) runs on the server for **every** question: it's cheap and deterministic. The model gets the top entries with their ids and writes **beats**, one JSON object per line; `show_display` is just a `show` field in a beat. One LLM call per answer keeps us inside free-tier quotas (Groq 8k TPM) and under 3 s. A real multi-step tool loop comes with web research (Stage 5), where it is needed.

### The contract (portfolio `netlify/shared/beats.mjs`)
- Beat: `say` (≤ 240 chars, plain text), `emotion` (12 allowed), `gesture` (9 allowed or null), `kind` fact/chat, `sources` (ids that were actually given to the model), optional `show`.
- **Provenance is enforced by the server:** a `fact` without a valid source is dropped; a `chat` line that reads like a claim about him (dates, numbers, built/worked/joined…) is treated as a fact and needs a source too. Every beat gets `provenance` (`portfolio_fact` / `explanation` / `unknown`).
- Displays v1 are data only: `steps`, `stat`, `timeline`, `diagram` (names + edges, drawn by the browser), size-limited, tags/links/zero-width chars stripped, at most one per answer.
- Tolerant parsing: code fences, trailing commas, a single JSON array instead of lines.

### Budget and failure classes (as built)
- Per-IP 12 / 10 min, `AGENT_DAILY_CAP` (default 600), **one active request per visitor** (second gets 429), 25 s total, 12 s to first token per model, cancelled when the visitor goes away.
- Recoverable: a model errors, 429s (cooldown) or writes nothing valid → next model. Terminal: deadline, budget, all models failed, no keys → one beat from the knowledge pack (`fallback: true` + reason).

### On screen
- `components/DisplayCard.jsx`: the panel appears with the sentence that talks about it, shows a provenance badge ("From his portfolio"), has a text alternative for screen readers, closes with × and clears on Stop / a new question. It's the Stage 2 preview of Stage 3's stage panels.

### Tests
- Portfolio: `npm run test:agent` (node:test, mocked providers): 13/13. `npm run agent:eval` checks the deployed agent with 10 real questions (facts, privacy, off-topic, contract).
- Virtual Me: `tests/specs/stage2.spec.js` (panel appears with badge, all four panel types, cleared by a new question): suite 30/30.

## 2026-12-05 (Stage 1, second part)

### Interrupt by voice (beta, opt-in)
- `lib/handsfree.js`: Silero VAD v5 via `@ricky0123/vad-web` 0.0.31 + `onnxruntime-web` 1.22.0, both from jsDelivr, loaded only when the visitor turns on **Interrupt by voice** (Style panel, desktop with mic). Thresholds stricter than default (0.75 / 0.6, ≥ 250 ms speech) so a cough doesn't interrupt.
- **Echo check:** the mic is opened with `echoCancellation: true` and we read back `getSettings().echoCancellation`; if the browser didn't apply it, voice interrupt stays off and the panel says "use headphones, or tap the mic / Esc".
- The detector only runs **while the avatar is talking** (not while listening or idle). When it hears the visitor: stop the current turn and start the mic (Web Speech) to take the question. The first fraction of a second of what they said can be lost; they usually just keep talking.
- `MicVAD.new` resolves even when its audio worklet fails to load; check `vad.errored` and treat that as a failure.
- **Tested end to end** in headless Chromium with a fake mic playing an espeak recording: the model loads, detects speech, and the avatar stops mid-sentence. Playwright can't intercept an **audio worklet** request, so that test serves the CDN files from a local CORS server (`window.__VM_ASSETS` override) and is not in the repo's default suite.
- Not tested yet on a real laptop with speakers (echo is the real risk).

### Livelier face (`lib/emotion.js`)
- **Blended expressions:** a new expression rises to full, settles to ~0.6 while talking and ~0.3 after; the old one fades out instead of snapping. Several can be active at once.
- **Arousal** per expression (laugh/surprised high, sad low) sets the **blink rate** and how busy the eyes are.
- **Micro-expressions:** a small brow flash when each sentence starts, a half-smile when it ends.
- **Eyes:** saccades every ~0.5–3 s (ARKit `eyeLook*` morphs), up-left while thinking, back to the viewer when a sentence starts. Morphs, not eye bones: the clips don't animate the eye bones, so additive bone offsets would build up.
- **Breathing:** ±0.012 rad on `Spine` (animated by every clip, so it resets each frame), slower when calm.
- Pure JS, unit-tested (`tests/specs/unit-emotion.spec.js`, 7 tests).

### Bug found by the voice test
- The transcript used to log the **whole** answer even when it was cut off, and the idle caption shows the last transcript entry, so an interrupted answer's unsaid sentences appeared on screen. Now each sentence is added to the transcript **when it starts playing** (one entry per answer).

### Tests
- 26/26 passed on 5 Dec 2026 (smoke 3 + Stage 1 3 + emotion 7, desktop + phone).

## 2026-12-05 (Stage 1, first part)

### Live talk
- **Streaming:** `/api/ask` with `stream: true` now forwards the portfolio's answer **sentence by sentence** as NDJSON (`sources`, `say`, `done`), so the avatar starts talking on the first sentence instead of waiting for the whole answer. Old clients without `stream` still get the single-JSON reply. Max 4 sentences; the upstream request is cancelled when the visitor leaves (`req.signal`) or after 4 sentences.
- **Turns:** every question, emote or Stop starts a new turn (`lib/conversation.js`). Queued lines and speech promises from an old turn are ignored, which fixed a real bug: after Stop, the old `speak().then()` used to drop the first line of the *next* answer.
- **Barge-in (first version):** typing a new question, pressing Enter, tapping the mic or Esc while it talks stops the current answer immediately (old fetch aborted, speech and laugh stopped). Hands-free voice barge-in (Silero VAD + echo-cancellation check) is the second part of Stage 1.
- **Gesture on the first sentence only:** later sentences don't reset the running gesture any more.

### Natural voice (beta, opt-in)
- `lib/voice.js` is now the only voice API; it routes to the browser voice (`lib/speech.js`) or Kokoro (`lib/kokoro.js`).
- Kokoro via HeadTTS 1.4.0 from jsDelivr, model from Hugging Face, **WebGPU only**, `dtypeWebgpu` **q8 then fp16** (never the fp32 default), voice `am_michael`, one session per tab. The worker is started from a blob (`workerModule`) because a module worker can't be loaded cross-origin directly; dictionaries come from the CDN too.
- Offered only on desktops with `navigator.gpu`; the choice is remembered (`vm.voice`) and reloaded in the background next visit. On any Kokoro error that sentence falls back to the browser voice.
- The next queued sentence is synthesized while the current one plays (`prepare()`), to avoid gaps.
- **Not tested on real hardware yet** (the test sandbox has no GPU and no CDN access). To check: load time, first-audio time, lip timing.

### Laughs
- `lib/laugh.js` plays `public/audio/laugh-N.mp3` with the laugh gesture; files not added yet (need own recording or CC0).

### Tests
- `tests/specs/stage1.spec.js`: streamed sentences appear in order; asking again interrupts (the old second sentence never shows); the old JSON reply still works. **12/12 passed** (desktop + phone) on 5 Dec 2026.
- First run on a Mac failed with `vite: command not found`: the test server now installs `Frontend/` dependencies first if `node_modules` is missing.

## 2026-12-05 (Stage 0)

### Baseline (measured)
- **Production build:** one JS chunk of **1,339 kB (391 kB gzip)** + 20.6 kB CSS (Vite 4). Over the 500 kB warning: nothing is code-split yet. Models: `me.glb` 2.9 MB + `animations.glb` 1.2 MB (cached 7 days by `netlify.toml`).
- Load time, FPS and RAM on a real laptop and phone: **still to measure** (headless SwiftShader numbers are meaningless for FPS).

### Tests
- **Smoke tests live in `tests/`, not `Frontend/`,** so the Netlify build and its lockfiles stay untouched. `cd tests && npm install && npx playwright install chromium && npm test` builds the site, serves it with `vite preview` and runs 3 tests × 2 devices (desktop, Pixel 7): page loads with no errors, a local answer needs no server, a server failure gives a friendly reply. 6/6 passed on 5 Dec 2026.
- `vite preview` has no `/api/ask`, so tests mock it with `page.route`. Analytics is already off on localhost (`trackingOff`).

### Security
- `/api/ask` used to accept requests from **any** `*.netlify.app` site. Now only this site, its own deploy previews/branch deploys (`*--<site>.netlify.app`) and localhost (`allowedOrigin`, tested with 8 cases).

### Housekeeping found
- `@react-three/xr` is installed but never imported; `public/models/rpm.fbx` is never loaded; `Frontend/` has both `pnpm-lock.yaml` and `yarn.lock`; fonts come from Google Fonts at runtime. All listed in [REGISTER.md](REGISTER.md).

## 2026-10-31

### Architecture
- **One knowledge base, two faces.** Virtual Me doesn't keep its own facts: `/api/ask` calls the portfolio's `/api/chat` (RAG over the portfolio's own content) with `voice: true`, which makes it answer in the first person, in ≤3 sentences, with no markdown. Update the portfolio and the avatar gets smarter too.
- **Partner token.** With `CHAT_PARTNER_TOKEN` set on both sites, the portfolio rate-limits each *visitor* instead of the whole Virtual Me site.
- **No servers, no paid keys.** Voice is the browser's Web Speech API; the old ffmpeg + Rhubarb + Google TTS + ElevenLabs pipeline is gone. (Those keys were committed in the old repo: they must stay revoked.)
- **Netlify production branch.** This site was created in 2024 with production branch `deploy`; pushes to `master` were only branch previews. Set the production branch to `master`.

### Avatar (Ready Player Me GLB)
- **RPM shut down on 31 Jan 2026.** Our local `me.glb` still works; we can't create new RPM avatars. See `research/2026-10-31-avatar-ai-stack.md`.
- **Morph targets:** 67 per mesh: 15 Oculus visemes (`viseme_sil`…`viseme_U`) plus 52 ARKit blendshapes. Expressions are just maps of ARKit names to 0–1.
- **Only 7 clips** ship in `animations.glb`: dance, happy, idle, jump, kiss, loser, sad. Everything else (wave, nod, shrug, think, bow, laugh, look around, lean) is **added in code on top of the playing clip** (`src/lib/gestures.js`).
- **Additive bone offsets are safe** because every clip animates Head, Neck and Spine, so the mixer resets them each frame and offsets don't build up. Check this before adding offsets to a bone a clip doesn't touch.
- **Bone axes (found by screenshots):** Head +x = look up. RightArm −x = raise the arm sideways; RightForeArm −x = forearm up (with the arm raised: a wave). Shoulder z ± = shrug. Spine +x = bow forward.
- **Face smoothing:** one pass per frame over all morphs with `THREE.MathUtils.damp` (frame-rate independent). Expressions use λ≈5, lips λ≈14–22, blinks λ≈28. While speaking, the expression's mouth/jaw morphs are scaled to 35% so the lips belong to the voice.
- **Big perf bug we fixed:** the original code called Leva's `set()` for every morph target every frame (thousands of React store updates a second) and traversed the whole scene per morph. Cache the meshes; never touch UI state inside `useFrame`.
- **Glasses** are built from primitives and parented to the Head bone, sized from the distance between the eye bones, so they fit and follow every animation.
- **Outfits:** recolouring materials (and dropping the shirt's colour texture while keeping its normal map) gives clean modern looks with no new assets.

### Speech and lip sync
- Web Speech `onboundary` gives word positions on most desktop voices but **not all** (some Chrome network voices never fire it), so the viseme timeline also advances at an estimated ~14.5 characters/second.
- iOS/Safari only allow speech after a tap: speak a silent utterance inside the click handler (`unlockSpeech`).
- **Sentence splitting:** split on `[.!?]` *followed by a space*, or "FIX 5.0" gets cut at "5.".

### Scene and UI
- **No third-party fetches at runtime:** the Draco decoder is self-hosted in `/draco/` and the drei `Environment` HDR (githack, often rate-limited) was replaced with lights. An error boundary keeps the chat usable if WebGL fails.
- `MeshReflectorMaterial` floor + fog + an additive halo plane give a "studio" look; use a lower resolution on phones.
- The canvas-texture panels (live chart, FIX terminal) cost almost nothing and are a cheap way to put "screens" in 3D, the base for the future explainer displays.

### Testing
- Headless Chromium with `--use-gl=swiftshader` renders the scene (slowly, ~2 fps), which is enough for screenshots. A `?debug` URL exposes `window.__vm` (gestures, bones, `play()`) for tuning poses from the console or Playwright.
- External CDNs (fonts, githack, gstatic) are blocked in the test sandbox: a good canary for runtime dependencies.
