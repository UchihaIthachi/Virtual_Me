# Implementation audit: roadmap vs code (5 Dec 2026)

Every component in [ROADMAP.md](ROADMAP.md) mapped to the actual code. Checked by reading the files on 5 Dec 2026 (Virtual Me `9a54473`, plus the portfolio's `netlify/functions/chat.mjs`, which is Virtual Me's brain).

**Status:** `EXISTS` works today · `PARTIAL` some of it exists · `MISSING` not started · `UNVERIFIED` claimed by research, not tested here.

## 1. Brain and server

| Component | Status | Where / evidence | Gap |
|---|---|---|---|
| Portfolio RAG (facts about Harshana) | EXISTS | portfolio `chat.mjs` (knowledge pack, per-question retrieval) | — |
| Answer without any LLM | EXISTS | `chat.mjs` falls back to the knowledge pack (`fallback: no-key / cooldown / limit / models-failed`); Virtual Me `lib/local.js` answers greetings/tricks locally | — |
| Provider rotation + cooldown | EXISTS | `chat.mjs` `PROVIDERS`, per-provider/model cooldown | Lists **Cerebras** and **GitHub Models**, both gone as free tiers in 2026 → remove |
| Per-IP + daily limits | PARTIAL | `chat.mjs` 12 req / 10 min per IP, `CHAT_DAILY_CAP` 800; in memory per function instance | Not durable across instances; no per-provider budget; no concurrency cap |
| Budget manager | PARTIAL (Dec 2026) | agent: per-IP, daily cap, 1 active request per visitor, deadlines (in memory per instance) | Durable counters (Netlify Blobs) if traffic grows |
| Proxy `/api/ask` | EXISTS | `Frontend/netlify/functions/ask.mjs`: input ≤ 500 chars, history 8 × 800, 30 s timeout, persona gated by env | — |
| Streaming to the browser | EXISTS (Dec 2026) | Portfolio already streams NDJSON (`sources`, `delta`, `done`); **`ask.mjs` buffers the whole stream** (`res.text()`) and returns one JSON | Pass deltas through → enables sentence-by-sentence speech (Stage 1) |
| Sources / provenance data | EXISTS (Dec 2026) | every beat carries `sources` + `provenance`; facts without a source are dropped server-side | — |
| Mood / gesture choice | EXISTS | the agent picks emotion + gesture per beat; `mood()` regex remains for the fallback path | — |
| Origin check | EXISTS | `ask.mjs` `allowedOrigin()`: this site, its deploy previews, localhost (Dec 2026) | — |
| Agent, beats | EXISTS (Dec 2026) | portfolio `netlify/functions/agent.mjs` + `netlify/shared/beats.mjs`; Virtual Me `ask.mjs` uses it with fallback | Multi-step tool loop only with research (Stage 5) |
| Provider adapter (common interface) | EXISTS (Dec 2026) | portfolio `netlify/shared/llm.mjs`, used by `/api/chat` and `/api/agent` | — |
| Owner mode / endpoints | MISSING | — | Stage 5 |
| Web research, books, memory | MISSING | — | Stage 5 |

## 2. Voice and conversation (browser)

| Component | Status | Where / evidence | Gap |
|---|---|---|---|
| TTS | EXISTS (Web Speech) | `lib/speech.js` `speak()`, male-voice pick, silent fallback | Kokoro/HeadTTS MISSING (Stage 1) |
| Lip sync | PARTIAL | `speech.js` text → 15 Oculus visemes, re-synced on `onboundary`, ~14.5 chars/s | Exact visemes come with HeadTTS |
| Mic input | EXISTS | `UI.jsx` Web Speech recognition; optional voice interrupt via Silero VAD (Dec 2026) | Fully hands-free (no tap at all) not planned |
| Stop / interrupt | PARTIAL | `useChat.stop()` cancels speech + clears queue; Stop button + **Esc** in `UI.jsx` | No barge-in by voice; no turn IDs |
| One request at a time | PARTIAL | `useChat` `busy` ref blocks a second ask | Client-side only; no `request_id` |
| Conversation state machine | PARTIAL | Implicit states: `listening` / `loading` / `message` (Speaking) / Ready in `UI.jsx` | Make explicit with turn IDs; drop stale events (Stage 1) |
| Reply queue | EXISTS | `useChat` queue with turn IDs (Dec 2026) | — |
| Captions | EXISTS | `speech.js` `spokenChar()` + `UI.jsx` | — |
| Echo-cancellation check | EXISTS | `lib/handsfree.js` reads back `getSettings().echoCancellation` (Dec 2026) | Real-hardware test |
| Laugh audio | MISSING | `laugh` gesture + expression exist, no sound | Stage 1 |

## 3. Avatar and scene

| Component | Status | Where / evidence | Gap |
|---|---|---|---|
| Model + morphs | EXISTS | `public/models/me.glb` (2.9 MB): 15 Oculus visemes + **52 ARKit blendshapes** (LEARNINGS) | The ARKit set also makes the LAM tier-1 mapping easier |
| Clips | EXISTS | `animations.glb` (1.2 MB): 7 clips | More clips Stage 1 (optional) |
| Code gestures | EXISTS | `lib/gestures.js`: nod, shake, shrug, think, bow, wave, laugh, lookAround, lean + talk sway | `point` added 5 Dec 2026 (plays when a panel appears) |
| Expressions | EXISTS | `Avatar.jsx` 14 expressions + `lib/emotion.js` blending, micro-expressions, saccades, arousal-based blinks, breathing (Dec 2026) | — |
| Head follows cursor, tap to poke | EXISTS | `Avatar.jsx` `useFrame`, `onClick` | — |
| Looks, glasses, views | EXISTS | `lib/looks.js` 5 outfits, `Glasses.jsx`, views face/half/full in `useChat` | — |
| Scene panels | EXISTS (decoration) | `Holo.jsx` candlestick chart + FIX terminal canvas textures, tech badges | Answer-driven 2D stage panels added 5 Dec 2026 (`components/stage/`) |
| Persona switch | EXISTS | `lib/persona.js`, `VITE_VIRTUAL_ME` | "me" waits for a look-alike |
| WebGL failure handling | PARTIAL | `ErrorBoundary.jsx` keeps chat usable | No `webglcontextlost` handler |
| Reduced motion | PARTIAL | `index.css` `prefers-reduced-motion` | Camera/gesture motion not reduced |
| Capability detection (WebGPU, memory) | EXISTS | `lib/capabilities.js`, logged once per load (Dec 2026) | Used by Stage 1 voice choice |
| Deps | EXISTS | three 0.153, R3F 8.13, drei 9.75, React 18, Vite 4, leva, `@react-three/xr` | Vite 4 is old; `leva` is used by `Avatar.jsx`/`App.jsx` (debug controls); `@react-three/xr` is **not imported anywhere** → remove in Stage 0 |

## 4. Ops, analytics, tests

| Component | Status | Where / evidence | Gap |
|---|---|---|---|
| Hosting | EXISTS | `netlify.toml` (base `Frontend`), models cached 7 days | Netlify credit plan: check (Audit 2) |
| Keys only on server | EXISTS | Virtual Me has no keys; portfolio env | — |
| Anonymous analytics | EXISTS | `lib/track.js` → portfolio `/api/track`, Insights "Virtual Me" tab | No timing/latency events (observability) |
| Status check from portfolio | EXISTS | portfolio `vm-status.mjs` | — |
| Debug hooks | EXISTS | `?debug` → `window.__vm` | — |
| Automated tests | PARTIAL | `tests/` Playwright smoke tests (Dec 2026), no CI yet | CI later; agent eval in Stage 2 |
| Old backend | REMOVED (Dec 2026) | still in git history | Delete the old GCP service-account key in Google Cloud |
| Dependency / licence register | MISSING | — | Stage 0 |

## 5. Dependency-ordered implementation plan

No restructuring of the working app: each step lands in the current folders.

### Stage 0 (Dec–Jan, 2–3 days)
1. ✅ `docs/REGISTER.md`: every dependency, model and asset with licence, quota, data use, owner (me.glb from RPM, animations.glb, Kokoro, Silero VAD, LAM, FLAME, providers, Netlify plan).
2. ✅ Portfolio `chat.mjs`: remove Cerebras + GitHub Models from `PROVIDERS` (separate portfolio commit).
3. Check the Netlify plan (credit-based?) and set "batch production deploys" as the habit.
4. ✅ `ask.mjs`: tighten the origin check.
5. ✅ Playwright smoke tests in `tests/` (outside the Netlify build): 3 tests × desktop + phone, 6/6 passing.
6. ✅ `lib/capabilities.js`: detect WebGPU, `deviceMemory`, reduced motion, mic, speech; log it once to analytics.
7. ◐ Baseline in LEARNINGS.md: JS size done (1,339 kB / 391 kB gzip); load time, FPS and RAM on a real laptop and phone still to measure.
8. ✅ Housekeeping (Dec 2026): removed `@react-three/xr`, `rpm.fbx` and the old `Backend/`; one lockfile (npm); fonts self-hosted; drei 9.122 + vite 5. Still open: find the source of `animations.glb`.

### Stage 1 (Jan–Feb): Alive
1. ✅ `lib/conversation.js`: turn IDs; stale replies and speech ignored (explicit named states still to add) (`IDLE → LISTENING → THINKING → SPEAKING → INTERRUPTED`) with turn IDs; `useChat` uses it; stale `speak().then()` ignored.
2. ✅ `ask.mjs`: stream NDJSON deltas + sources through; `useChat` splits into sentences on `[.!?]` + space and queues each sentence.
3. ✅ (beta, untested on GPU) `lib/voice.js` facade: a `Voice` interface with `WebSpeechVoice` (today's `speech.js`) and `KokoroVoice` (HeadTTS, q8/fp16, WebGPU only, lazy on "Start talking").
4. ◐ Laugh playback code done (`lib/laugh.js`); recordings still to add. Laugh clips (`public/audio/laugh-*.mp3`) played with the laugh gesture + expression.
5. ✅ `lib/emotion.js`: emotion engine in `Avatar.jsx` (weighted blend, decay, saccades, breathing).
6. ✅ (beta) Barge-in by typing / mic tap / Esc, plus `lib/handsfree.js` Silero VAD + echo-cancellation check → hands-free barge-in on desktop; tap/Esc everywhere.

### Stage 2 (Mar): Thinking  ✅ first version done 5 Dec 2026 (see LEARNINGS: agent on the portfolio site, single call + server-side retrieval)
`/api/agent` (new function) with provider adapter + budget manager + tool registry (`ask_portfolio`, `show_display`), beat schema validated server-side, provenance check, failure classes; `ask.mjs` stays as the fallback path; agent eval set in `Frontend/tests/eval/`.

### Stage 3 (Apr–May): Studio MVP  ◕ mostly done 5 Dec 2026: stage panel + history tray + full screen with avatar bubble, modes, Lab FIX outage simulation, point gesture at new panels, Mermaid diagrams, ECharts open-source dashboard built from portfolio data (see LEARNINGS). Phone layout (camera moves the face below the panel), "Explain this" and "Simulate an exchange outage" buttons, and first-panel timing in `agent:eval` added the same day. Still to do: check on a real phone and run the live eval for the timing numbers; Kafka sim later (Stage 5).
2D stage panel, history tray, mode tabs, picture-in-picture avatar, `point` gesture, display spec v1 (Mermaid, ECharts templates, steps, timeline, stat), FIX order-lifecycle simulation.

### Stage 4 (Jun+, optional): Face experiment  ◔ started 5 Dec 2026: licence checked (LAM weights CC-BY-NC: non-commercial only), browser driving works (face lab: `npm run face-lab`, `lib/arkitFace.js`), three 0.173 as a second copy for the lab only. Still to do: FPS/memory on real devices, a head from your own photo, then decide.

### Later
Stage 4 LAM experiment (gated), Stage 5 research/books/memory/owner endpoints, Stage 6 hardening.
