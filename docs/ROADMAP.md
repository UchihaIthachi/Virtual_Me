# Virtual Me roadmap: from talking avatar to a thinking one

**Goal:** a 3D version of Harshana that feels alive and *smart*. It reasons out loud, researches live, explains with visuals that appear behind it, writes small books you can flip through, remembers what it learned, and stays honest about what's a fact about Harshana and what it found on the web.

Background research and sources: [research/2026-10-31-avatar-ai-stack.md](research/2026-10-31-avatar-ai-stack.md). Gotchas and decisions so far: [LEARNINGS.md](LEARNINGS.md). What exists in the code today, file by file: [IMPLEMENTATION-AUDIT.md](IMPLEMENTATION-AUDIT.md).

### How to read this roadmap
- **The 2027 stages (0–6) are the delivery plan.** They decide order, scope and "done when". See "Revised 2027 order".
- **Phases 1–8 are feature specifications.** They describe *what* a feature is; each one is delivered in exactly one stage:

| Phase (spec) | Delivered in stage |
|---|---|
| 1 Agent with tools | 2 Thinking |
| 2 Deep search | 5 Researcher |
| 3 Voice and expressive face | 1 Alive |
| 4 Displays | 3 Studio MVP |
| 5 Books | 5 Author |
| 6 Memory | 5 Memory |
| 7 Swappable models | 2 (provider adapter) · 4 (body/face) |
| 8 Polish, safety, measurement | 0 (baseline) and 6 (hardening), plus each stage's gate |

- **Architecture style: modular monolith.** One site, one agent function, modules with clear interfaces (agent, provider router, tool registry, budget manager, provenance validator, research, owner operations). No separate deployed services for research, memory, dashboards or books.

---

## Current architecture (Dec 2026)

```text
Browser (Vite + React 18 + React Three Fiber 8, three 0.153)  ·  Netlify static site
 ├─ UI.jsx           chat box, mic (Web Speech recognition), captions, 15 one-tap actions,
 │                   topic chips, persona switch, outfits, camera view (face / half / full), mute
 ├─ useChat.jsx      transcript + last 8 turns as history; local answers first; message queue
 ├─ lib/local.js     instant replies with no server: greeting, tricks, tap reactions, locked emotes
 ├─ lib/speech.js    browser TTS (speechSynthesis) + text → 15 Oculus visemes, word-boundary resync
 ├─ Avatar.jsx       me.glb (RPM rig) + animations.glb (7 clips); 14 facial expressions,
 │                   viseme blending, blinks, winks; head follows the cursor; tap to poke
 ├─ lib/gestures.js  9 code-made gestures layered on clips (nod, shake, shrug, think, bow,
 │                   wave, laugh, lookAround, lean) + talking sway
 ├─ Experience.jsx   studio scene, mirror floor, contact shadows, stage ring, camera rig
 ├─ Holo.jsx         live candlestick chart panel, FIX terminal panel, floating tech badges
 ├─ Glasses.jsx      code-made glasses;  lib/looks.js  5 outfits (dev, midnight, navy, olive, trading)
 ├─ lib/persona.js   "assistant" (talks ABOUT Harshana) | "me" (talks AS him, behind VITE_VIRTUAL_ME)
 └─ lib/track.js     anonymous events → portfolio /api/track, shown on portfolio /insights ("Virtual Me" tab)
        │  POST /api/ask {message, history, persona}
        ▼
Netlify Function  netlify/functions/ask.mjs
 ├─ forwards to portfolio /api/chat in voice mode (short, no markdown, persona-aware)
 ├─ optional CHAT_PARTNER_TOKEN so the portfolio rate-limits per visitor
 └─ picks facialExpression + animation from the reply → {messages:[{text, facialExpression, animation}]}
        ▼
Portfolio chat (harshanalf.netlify.app /api/chat)
 └─ RAG over portfolio content, rotating free LLM providers (Groq, Cerebras, Gemini, Mistral,
    GitHub Models, OpenRouter) → knowledge-pack fallback
```

`Backend/` (Express + Rhubarb + ffmpeg + ElevenLabs, from the original hotel-assistant project) is kept for reference only; the live site doesn't use it.

## Current capabilities

| Area | What works today | Limits |
|---|---|---|
| Answers | Portfolio RAG through `/api/ask`; short first- or third-person replies; 8-turn memory; instant local answers for greetings and tricks | No tools, no web search, no displays driven by the answer |
| Persona | **Assistant** (default; avatar doesn't look like Harshana, so it talks *about* him). **Virtual Me** (talks *as* him) switched on with `VITE_VIRTUAL_ME=1` | Virtual Me waits for a look-alike model |
| Voice | Browser speechSynthesis, always a male voice, mute; mic input via Web Speech recognition; word-by-word captions | Robotic voice; voices differ by browser; no streaming; can't interrupt |
| Lip sync | Text guessed into 15 Oculus visemes, re-synced on word boundaries | Approximate; drifts with voices that send no boundary events |
| Face | 14 expressions (thinking, laugh, confident, proud, curious, love, embarrassed, smile, funnyFace, sad, surprised, angry, crazy, default), blinks, winks, smooth blending | One expression at a time; no eye saccades or micro-expressions |
| Body | 7 clips + 9 code-made gestures, talking sway, head follows cursor, tap reactions | No pointing at panels; laugh is a gesture without laugh audio |
| Actions | 15 one-tap actions (wave, nod, no, think, shrug, laugh, bow, wink, jump, look, sad, proud, work; dance and kiss locked with joke replies) | — |
| Look | 5 outfits, glasses, skin tint, 3 camera views (face / half / full) | RPM avatar, game-like, not a look-alike |
| Scene | Studio with mirror floor and stage ring; live candlestick chart, FIX terminal, tech badges | Panels are decoration, not tied to the answer |
| Ops | Netlify site + one function, no keys of its own; anonymous usage stats in the portfolio's Insights; reduced-motion CSS | No automated tests; no per-visitor budget of its own |

## Gap to the 2027 upgrade

| Today | After the upgrade |
|---|---|
| Browser speechSynthesis + guessed visemes | Kokoro (HeadTTS) voice with exact viseme timestamps; Web Speech as fallback |
| Wait for the full reply, then speak | Speak sentence by sentence while the reply streams |
| Visitor can't interrupt | Voice detection + barge-in: the avatar stops and listens |
| Laugh = gesture only | Laugh audio clips + laughing face + gesture |
| One expression at a time | Emotion engine blending expressions, eye saccades, breathing |
| RPM game-style avatar, "assistant" persona | Optional photo-real LAM head ("Face to face" view) → Virtual Me persona can go live |
| Panels are decoration | Answers drive displays (beats: say / emote / gesture / show) |

## Principles
0. **The model proposes, the server decides.** The agent can suggest a save, a note or a longer run, but it can never authorize one, extend its own deadline or raise its own permissions.
1. **Two kinds of truth.** Facts about Harshana come *only* from the portfolio knowledge. Web findings are shown as *research* with sources, never mixed into "I did…" statements.
2. **Free tiers, rotating providers, hard caps.** Every external call has a per-visitor and a per-day budget, and a graceful fallback.
3. **Keys only on the server** (Netlify env). The browser never sees a key.
4. **The avatar is the interface, not decoration.** Every new brain feature should have a visible, embodied moment (a gesture, a display, a look).
5. **Fast first, deep on request.** Normal questions answer in under 3 s; "deep research" and "write a book" are explicit modes with progress shown.

---

## Target architecture

```text
Browser
 ├─ Avatar runtime    face (visemes + expressions), body (clips + gestures), gaze
 ├─ Director          turns a reply "script" into timed beats: say / emote / gesture / show / look
 ├─ Stage displays    3D glass panels: diagram, chart, code, steps, sources, image, book
 └─ Voice             HeadTTS (Kokoro, WebGPU) → audio + viseme timestamps;  Web Speech fallback
        │  POST /api/agent  (streams NDJSON events: thinking, tool, display, say, done)
        ▼
Netlify Function: agent loop (tool calling, max N steps, budget)
 ├─ ask_portfolio(q)        portfolio RAG (facts about Harshana)
 ├─ web_search(q)           Tavily, Jina/Firecrawl fallback
 ├─ read_page(url)          Jina Reader → markdown (trimmed)
 ├─ show_display(spec)      returns a display spec for the stage (no side effects)
 └─ write_book(outline)     chapter/page JSON
        │
Owner endpoints (NOT agent tools; signed owner cookie + a human click)
 ├─ POST /api/owner/save-research   commit .md to this repo via GitHub API
 └─ POST /api/owner/notes           approve / delete knowledge notes (Netlify Blobs)
        │
        ▼
LLM providers (rotating free tiers with tool calling): Mistral, OpenRouter free, Gemini Flash, Groq, Cloudflare
```

### The reply "script" (the contract between brain and body)
Instead of plain text, the agent returns beats the Director can play in order:

```json
{
  "beats": [
    { "say": "Let me show you how the gateway handles an order.", "emotion": "confident", "gesture": "lean" },
    { "show": { "type": "diagram", "title": "Order path", "mermaid": "flowchart LR; Client-->Gateway-->CSE" }, "look": "display", "gesture": "point" },
    { "say": "Every order hits the Chronicle Queue log before it touches the exchange.", "emotion": "proud" }
  ],
  "sources": [{ "title": "CAL trading gateway", "url": "/project/cal-trading-gateway" }]
}
```

---

## Phases

### Phase 1: A smarter brain (agent with tools) · ~1 week
- `/api/agent`: OpenAI-compatible tool calling through the existing provider rotation; max 4 tool steps; 25 s budget; streams events.
- Tools: `ask_portfolio`, `show_display`; the rest come in later phases.
- **Visible thinking:** while the agent works, a glass "thought stream" panel shows steps ("Searching my portfolio…", "Found 3 projects", "Drawing a diagram…"). The avatar holds the *think* pose and glances at the panel.
- **Script output** (beats, above), validated against a JSON schema; plain text falls back to one `say` beat.
- Session memory: the last 8 turns plus a running 3-line summary.
- **Done when:** "How does your trading gateway work?" produces speech plus at least one display, and the avatar points at it.

### Phase 2: Deep search mode · ~1 week
- A **Research** toggle (or "research …" prompts) switches to plan → search → read → synthesize:
  1. The agent writes 3–5 sub-questions (shown as cards on the stage).
  2. `web_search` + `read_page` for each (Tavily; Jina Reader for page text); cards fill in as sources arrive.
  3. A synthesized answer with inline citations; the avatar summarises in ≤4 sentences and the full report sits in a panel.
- **Budgets:** ≤8 searches and ≤6 page reads per research; 3 researches per visitor per day; a daily cap per site.
- **Saving research:**
  - Visitors can download the report as `.md`.
  - **Owner mode** (secret passphrase → signed cookie) adds **"Save to repo"**: the function commits `docs/research/YYYY-MM-DD-<slug>.md` through the GitHub contents API with a fine-grained token limited to this repo (env `GITHUB_TOKEN_DOCS`).
- **Done when:** a research run on "event sourcing for exchange gateways" produces a cited report, plays a 20-second spoken summary and can be saved as Markdown.

### Phase 3: Real voice and a much more expressive face · ~1–2 weeks
- **HeadTTS (Kokoro 82M) in the browser with WebGPU:** natural voice plus *exact* viseme timestamps (replaces text-guessed visemes). Lazy-load the model (~80–90 MB) only after "Start talking" on capable desktops; keep Web Speech on phones.
- **Emotion engine:** a small state model (valence, arousal, focus) that drifts and decays, instead of one-shot expressions.
  - Expressions blend by weight (for example 0.6 proud + 0.3 smile).
  - Micro-expressions: brow flashes on emphasis, half-smiles at sentence ends, squints when "thinking hard".
  - **Eyes:** saccades, looking away while recalling, looking back to the viewer on the key point, blink rate tied to arousal.
  - Breathing and a subtle idle sway.
- **More body language:** new Mixamo/CC0 clips (talking idles ×3, typing, pointing at a screen, presenting with both hands, hand on chin, listening nod); emphasis gestures timed to stressed words (from TTS word timestamps).
- **Listening state:** while the visitor speaks into the mic, the avatar nods slightly and keeps eye contact.
- **Done when:** a 30-second answer has no frozen moments, the lips match the audio, and at least 3 different gestures happen at natural points.

### Phase 4: Magic displays behind the avatar · ~1–2 weeks
- **Display types (all rendered as glass panels):**
  - `diagram`: Mermaid → SVG → texture, drawn line by line
  - `chart`: series data → animated bars or lines
  - `code`: syntax-highlighted, typed out
  - `steps`: numbered cards that light up as they're spoken
  - `timeline`: career or project milestones
  - `sources`: research citations with favicons
  - `quote` / `stat`: big numbers
- **Appear effect:** each display materialises with a hologram shader (scanlines, fresnel edge, dissolve) and can be grabbed, rotated or enlarged.
- **Choreography:** the Director syncs `show` beats to the sentence that mentions them; the avatar turns its head toward the panel and points (an IK-lite arm aim at the panel).
- **Layout manager:** up to 3 panels in an arc behind the avatar; older ones fade back; on phones panels become a swipeable card strip.
- **Done when:** explaining the PNR pool shows a diagram that draws itself as he talks through it.

### Phase 5: Books you can flip through · ~1 week
- "Write me a short book about …" → `write_book`: outline → 6–12 pages (title, body ≤120 words, one display per page).
- A **3D book** on a stand beside the avatar, with page-curl turns (or a clean 2D reader on phones); the avatar narrates each page; arrow keys or swipe turn pages.
- **Export:** `.md` (one file, chapters as headings) and print-to-PDF; owner mode can save to `docs/books/<slug>.md`.
- **Starter shelf (pre-generated, cached):** "FIX in 10 pages", "Event sourcing on Chronicle Queue", "Strangler-fig migration (ISA PNR)", "Contributing to CNCF projects".

### Phase 6: Memory: what we learn, stored as notes · ~1 week
- **Knowledge notes ("nodes"):** each finished research or book produces small notes `{id, title, summary, tags, sources, links}` stored in Netlify Blobs (or Supabase), plus a readable copy in `docs/notes/` in owner mode.
- **Notes graph:** a 3D constellation display of notes linked by tags; clicking a node makes the avatar explain it.
- **Learning loop:**
  - Unanswered or low-confidence visitor questions are logged anonymously and grouped weekly into `docs/LEARNINGS-questions.md`.
  - The owner adds the missing facts to the portfolio; both sites improve.
- Keep [LEARNINGS.md](LEARNINGS.md) as the engineering diary (decisions, gotchas, numbers).
- **Privacy:** no personal data in notes; visitors can ask for "forget this conversation".
- **Testable memory rules:** session summaries live in the browser and expire with the tab; visitor preferences only with opt-in; research notes never become portfolio facts; approved notes keep their original sources; delete removes every persistent copy and derived index (search index, graph); no visitor can read another visitor's notes or session. "Forget this" is only offered for data the system actually stores and can identify.

### Phase 7: Swappable models (brain and body) · ongoing
- **Brain:** a `models.json` config (provider, model, supports tools, context, cost tier), a router choosing by task (fast chat vs research vs book), and the existing eval script extended with tool-use and "facts only from portfolio" checks before switching the default.
- **Body:**
  - Keep `me.glb` (Ready Player Me is closed).
  - Add a **morph-name map and bone-name map** so a MetaPerson, Avaturn or VRM avatar can drop in.
  - Evaluate a selfie-based avatar that looks more like Harshana.
  - Keep an outfit system per model.
- **Voice:** a pluggable TTS interface (HeadTTS, Web Speech, later a cloned voice only with explicit consent and a clear "AI voice" label).

### Phase 8: Polish, safety and measurement · ongoing
- **Performance budget:** <3 MB JS before the avatar; 60 fps desktop / 30 fps mid phones; lazy-load TTS and the book renderer.
- **Accessibility:** captions always on for deaf users, reduced-motion mode (no camera moves or holograms), keyboard paths for every action.
- **Safety:** prompt-injection guard on web pages read during research (treat page text as data), a source allow/deny list, and a clear "web research, not Harshana's own work" badge.
- **Analytics** (existing portfolio insights): questions, research topics, drop-off, average session length.
- **Tests:** a Playwright smoke test (scene loads, a beat script plays, the display appears), plus the agent eval in CI.

---

## 2027 upgrade: a face that looks real, a conversation that feels live

*Added 4 Dec 2026, revised the same day after an external review. Research: [research/2026-12-04-realistic-avatar-options.md](research/2026-12-04-realistic-avatar-options.md).*

The aim: talking and laughing in real time, looking as close to a real person as possible, open source first and **no mandatory paid service**. The site must stay usable even if every AI provider is down and every optional model fails to load.

**Status labels used below:** ✅ exists today · 🆕 missing requirement · 📐 proposed design · ❓ unverified assumption · 🔗 external dependency.

### Options

| | **A. Polished 3D** | **B. Hybrid: 3D body + photo-real head** | **C. Photo-real video** | **D. Paid hosted** |
|---|---|---|---|---|
| Looks like | Good game character | Game body; close-up looks like a real photo | Real video | Real video |
| Tech | `me.glb` + HeadTTS (Kokoro) | A + LAM Gaussian head (WebGL renderer) | MuseTalk / LiveTalking / Ditto on a GPU | HeyGen / Tavus / Simli |
| Open source | Yes | Code yes; **FLAME licence depends on version** ❓ | Yes | No |
| Running cost | $0 | $0 only if the head can be driven **in the browser** ❓; LAM Audio2Expression needs Python + CUDA, so live audio-driven faces would need a GPU server | Pay per GPU minute | Subscription |
| Runs on | Browser, phones OK | Renderer in browser; building the head needs a CUDA GPU (free GPU time not guaranteed) | Server, streamed | Their servers |
| Body / gestures | Full | Full in 3D view; close-up head only | Head and shoulders | Head and shoulders |

**Decision:** **A is the committed path.** B is a **time-boxed, optional experiment** that only ships if it passes its gate (Stage 4). C only ever as an opt-in demo with a daily cap. D not chosen.

### Target architecture after the upgrade

```text
Browser
 ├─ Capability check: WebGPU? audio unlocked? memory? reduced motion?  → picks voice + face tier
 ├─ Conversation state machine (turn IDs):  IDLE → LISTENING → THINKING → SPEAKING → INTERRUPTED → LISTENING
 ├─ Mic → Silero VAD → speech recognition ──► barge-in: cancel current turn (audio, visemes, gestures)
 ├─ Director: validated beats (say / emote / gesture / show / look); events from old turns are dropped
 ├─ Voice: HeadTTS Kokoro (WebGPU → WASM) per sentence → audio + viseme timestamps   [fallback: Web Speech]
 ├─ View "full / half": me.glb, emotion engine, gestures, laugh clips
 ├─ View "face to face" (only if Stage 4 passes): LAM head ← blendshapes (see Stage 4)
 └─ Stage displays: data-only display specs (no HTML/JS/URLs from the model)
        │  POST /api/agent  {request_id, turn_id}  (streams NDJSON: thinking, say, display, done)
        ▼
Netlify Function: agent loop
 ├─ Budget manager (per visitor, per provider, per site; 1 active request per visitor)
 ├─ Provider adapter (common interface; no provider-specific format leaks out)
 ├─ Tool registry: ask_portfolio, show_display (later: web_search, read_page with SSRF guard)
 └─ Fallback: portfolio knowledge pack / local answers, no LLM needed
```

### What the review added (and what already exists)

| Area | Requirement | Status |
|---|---|---|
| **$0 foundation** | Site works with no API key and no LLM: local answers + portfolio knowledge-pack fallback | ✅ (portfolio chat has a knowledge-pack layer; Virtual Me has local answers) |
| | Keys only on the server | ✅ |
| | Per-IP rate limit, provider/model cooldown | ✅ in the portfolio chat |
| | Central budget manager: daily site cap, per-visitor cap, per-provider quota, bounded concurrency, limited retries with backoff; when exhausted → no more external calls, static fallback | 🆕 |
| | Free-tier dependency register (what is free, its quota, data use, what happens when it ends) | 🆕 |
| **Agent contract** | Max input/output tokens, tool-argument and result size limits, per-tool timeouts, total time incl. retries (25 s), max 4 tool steps, no repeated identical tool calls, cancel when the visitor leaves, duplicate-request protection via `request_id`, malformed tool calls → safe fallback, beat schema validated before playback | 📐 |
| **Two kinds of truth** | Source types `portfolio_fact`, `web_research`, `explanation`, `unknown`; source IDs on claims; **no first-person claim without a `portfolio_fact` source**; explicit "I don't have that in my portfolio" answer | 📐 (today it is a prompt rule only) |
| **Voice sync** | State machine + turn IDs; stale audio/visemes/gestures dropped; resume suspended AudioContext; audio stops within 200 ms of barge-in | 📐 |
| **Displays** | Versioned display schema, size/point/panel limits, Mermaid complexity limit, safe Markdown/code rendering, error and empty states, text description for screen readers, mobile card fallback; the avatar keeps talking if a display fails | 📐 |
| **Research (Phase 2)** | `read_page` SSRF guard: http(s) only, block localhost/private ranges/cloud metadata, re-check every redirect, size + time limits, content-type allow list, strip scripts; page text is data, never instructions; a citation must point to the page that supports the claim | 🆕 |
| **Memory (Phase 6)** | Classify: portfolio facts (read-only) · research notes (owner-approved Markdown in the repo) · session summary (browser, temporary) · visitor preferences (opt-in, off) · conversation logs (not stored). Retention, delete-by-ID, provenance, dedup, no cross-visitor access; "forget this" really deletes | 📐 |
| **Books (Phase 5)** | Outline + word-count checks, repeated-content check, citations for factual claims, books never become portfolio facts | 📐 |
| **Models (Phase 7)** | `models.json` records structured output, streaming, tool-call reliability, context, max output, rate limits, licence, data retention, free/local; a model becomes default only after passing the eval set | 📐 |
| **Security (Phase 8)** | CORS restricted to the site, payload limits, input validation, owner mode with expiring signed cookie + CSRF protection, bot/abuse limits | 🆕 |
| **Observability** | Event trail `request_id → agent_step → tool_call → provider → director → audio` with timings and status, no conversation text | 🆕 |
| **Licences** | Register for every model and asset (me.glb, clips, Kokoro, Silero VAD, LAM, FLAME version, laugh clips) with public-portfolio rights | 🆕 |

### Audit 2 (5 Dec 2026): findings and what changed

A second, deeper external audit was checked against primary sources. ✔ = verified on 5 Dec, ❓ = reported but not verified yet (verify before relying on it).

| # | Finding | Check | Change to the plan |
|---|---|---|---|
| 1 | HeadTTS defaults to `dtypeWebgpu: "fp32"` (and `dtypeWasm: "q4"`); the fp32 Kokoro model is ~326 MB, not ~80–90 MB. q8 (~92 MB) or q8f16 (~86 MB) hit the old estimate | ✔ defaults (HeadTTS README) · ❓ exact sizes | Set the dtype explicitly (q8, else fp16); never ship fp32. Desktop-only lazy load; phones keep Web Speech |
| 2 | ONNX Runtime Web can fall back from WebGPU to WASM silently; Kokoro on WASM/mobile can take tens of seconds per sentence | ❓ | Probe `navigator.gpu.requestAdapter()` and run WebGPU only; on failure go straight to Web Speech. Keep one Kokoro session for the tab's lifetime |
| 3 | GitHub Models retired on 30 Jul 2026 | ✔ GitHub changelog | Remove from the portfolio chat rotation (portfolio repo) |
| 4 | Cerebras replaced its free tier with a one-time $5 trial on 21 Jul 2026 | ✔ | Remove from the rotation |
| 5 | Netlify Free is credit-based: 300 credits/month hard limit; production deploy = 15 credits, 1 GB bandwidth = 20, functions 10 per GB-hour; deploy previews are free | ✔ Netlify docs (pause behaviour ❓) | Check which plan the account is on. Batch production deploys (portfolio + Virtual Me share the account); host big models/assets off Netlify (Hugging Face / jsDelivr / GitHub Releases) |
| 6 | Netlify sync/streaming functions now run up to 60 s; Background Functions (15 min) on Free | ❓ | `/api/agent` stays a streaming function with the 25 s budget; research and books move to background functions + Netlify Blobs progress polling |
| 7 | LAM weights licence: HF model card states none; a GitHub issue reports CC-BY-NC-4.0 weights and FLAME/MPG non-commercial code in the bundle | ✔ "not stated" (HF discussion, unanswered) · ❓ CC-BY-NC | Stage 0 licence desk check is a hard gate; non-commercial at best, so the portfolio must stay ad-free and non-commercial if LAM ships |
| 8 | LAM's web renderer builds on `@mkkellogg/gaussian-splats-3d`, which needs three ≥ 0.160; we run three 0.153 | ❓ | three upgrade in ≤10-release hops (0.153 → 0.162 → 0.170), React 18 + R3F 8 kept, only if Stage 4 goes ahead |
| 9 | Mermaid's default HTML labels (`<foreignObject>`) taint a canvas, so the SVG can't become a WebGL texture | Known browser rule | `htmlLabels: false`, `mermaid.parse()` first, Canvas2D text card on failure; `import('mermaid')` only when a diagram beat fires; Prism for code |
| 10 | Browser echo cancellation is not guaranteed; VAD hears the avatar's own voice | Known | Check `getSettings().echoCancellation`; if false, use tap/space to interrupt. Barge-in needs ≥200 ms speech; turn end after 500–800 ms silence; split TTS only on `. ? !` |
| 11 | Delimiters don't stop indirect prompt injection | OWASP LLM01 | Research turns get **no write tools** (`save_research`, `remember` only via an owner button on a separate endpoint); the server sets `truthMode: "portfolio" \| "web_research"` on every streamed beat; strip zero-width chars; block external Markdown images in panels |
| 12 | Cross-provider structured output | — | Beat schema: object root, `additionalProperties: false`, every field required (nullable instead of optional), no length/number limits in the API schema; enforce limits server-side (Zod) |
| 13 | Supabase Free pauses after a week of inactivity | ✔ (earlier review) | Netlify Blobs + Markdown in the repo for notes and caps; Netlify `rateLimit` config for per-IP bursts |
| 14 | MetaPerson: free first avatar + GLB with ARKit blendshapes + Oculus visemes; Avaturn free exports non-commercial | ❓ | MetaPerson is the Option A look-alike path (Phase 7); verify the export's morph names before relying on it |
| 15 | Cloned voice: Chatterbox weights MIT; F5-TTS weights CC-BY-NC | ❓ | If a cloned voice ever ships: Chatterbox (or Qwen3-TTS), not F5-TTS; opt-in, capped, labelled |

**LAM face-to-face expression tiers** (if Stage 4 runs):
1. Default, 0 MB extra: map Kokoro's 15 visemes + the emotion engine to ARKit mouth/face blendshapes in the browser.
2. Precomputed offline: run Audio2Expression once for laugh clips and fixed local replies; ship small blendshape tracks with the audio.
3. Optional desktop toggle: an int8 ONNX Audio2Expression port (~146 MB ❓) in a Web Worker.

**LAM runtime rules:** never mount `me.glb` and the LAM head at the same time; release the inactive WebGL context; keep conversation state outside React; handle `webglcontextlost` / `webglcontextrestored`; only use COOP/COEP (SharedArrayBuffer) after testing in report-only mode, else run the splat sorter without shared memory.

**Decisions:** owner mode = passphrase → HMAC-signed HttpOnly cookie (works the same in `netlify dev`), not Netlify Identity.

### Permissions (enforced on the server)

| Operation | Visitor's agent | Owner (signed cookie + click) |
|---|---|---|
| Search portfolio | Yes | Yes |
| Web search / read page | Yes, when research is enabled | Yes |
| Generate display, dashboard, book, quiz | Yes | Yes |
| Download research / book | Yes | Yes |
| Save research to the repo | **No** | Yes |
| Approve / delete persistent knowledge | **No** | Yes |

### Claim-level provenance (Stage 2)
- Source types: `portfolio_fact`, `web_research`, `explanation`, `simulation`, `unknown`.
- Every factual claim in a `say` beat carries a source ID or the status `unsupported` / `unknown`.
- Before the Director plays a beat, the server checks **first-person claims** ("I built…", "I worked…") against `portfolio_fact` sources; unsupported first-person claims are rewritten to "I don't have that in my portfolio" or dropped.
- A citation must *support* the claim, not just exist on the same topic: research citations point to the page passage used.

### Agent failure classes (Stage 2)
- **Recoverable:** one tool times out, a provider returns 429/5xx, a tool result fails validation → retry once with a different provider or skip the tool, and say so.
- **Terminal:** total deadline reached, malformed output twice, budget exhausted, visitor disconnected → stop all tools and provider calls, stream a deterministic fallback beat ("I can still show you X") and `done`.
- Limits: input ≤ 500 chars (exists), history 8 × 800 chars (exists), tool argument ≤ 2 KB, tool result ≤ 8 KB to the model, output ≤ 1,200 tokens, ≤ 3 display panels per turn, ≤ 2 concurrent provider calls per request, idempotency via `request_id`.

### Display spec v1 fields (Stage 3)
`schemaVersion`, `id`, `type`, validated `content`, `provenance` (+ timestamp), limits (points, rows, text length), `alt` (text alternative), `mobile` mode, renderer version; loading / empty / error states in the renderer. Data only: no HTML, JS, arbitrary URLs.


### Performance targets (proposed, to be measured)

| Metric | Target |
|---|---|
| Avatar lazy-load on target desktop | < 5 s |
| First spoken sentence after text is ready | < 2 s |
| Audio stops after barge-in | < 200 ms |
| Desktop / mid phone FPS while speaking | 60 / 30 |
| Active requests per visitor | 1 |
| 30-minute session | No unbounded memory growth |
| TTS model + LAM head together | Fit in memory on the test laptop (test both at once) |

**Device matrix:** Chrome and Edge with WebGPU, Chrome without WebGPU, mid Android, iPhone Safari, a low-memory device. Measure download sizes, RAM, time to first audio, interrupt latency, FPS while speaking and with 3 displays, recovery after the tab sleeps.

### Revised 2027 order

The first draft put the LAM head in January. Changed: LAM is now a gated experiment after the core works, so the project is useful even if the realistic face fails. Voice comes before the agent (unlike the review's order) because it is what makes the avatar feel alive, needs no new server dependency, and can work on today's full replies split into sentences.

| Stage | When | Work | Gate (done when) |
|---|---|---|---|
| 0. Free foundation | Dec–Jan, 2–3 days | Dependency + licence register (incl. **desk check of LAM and FLAME licences**); remove GitHub Models + Cerebras from the portfolio chat; check the Netlify plan and batch production deploys; budget manager design; capability detection; Kokoro q8 vs fp16 test with a WebGPU-only probe; baseline numbers (load, FPS, RAM) | Register written; baseline recorded; "no API key" test passes; Kokoro first audio < 500 ms warm on the laptop |
| 1. Alive (voice) ✅ (5 Dec 2026; natural voice + voice interrupt still beta, real-hardware check pending) | Jan–Feb, ~3 wk | HeadTTS Kokoro (q8/fp16, WebGPU only → Web Speech), echo-cancellation check, state machine + turn IDs, sentence-by-sentence speech, Silero VAD barge-in, laugh clips, emotion engine | 30 s answer with matching lips and a natural laugh; barge-in stops audio < 200 ms; works on a phone via fallback |
| 2. Thinking ✅ (first version, 5 Dec 2026; agent lives on the portfolio site) | Mar, ~2 wk | `/api/agent` with the agent contract, provider adapter, budget manager, provenance types, eval set (facts, unsupported claims, unknowns, bad tool args, timeouts) | Eval passes; quota-exhausted test makes no external calls |
| 3. Studio MVP | Apr–May, ~4 wk | Display schema v1 as 2D stage panels (diagram, template dashboards, steps, timeline, stat), history tray, mode tabs, picture-in-picture avatar, FIX order-lifecycle simulation with outage, phone layout (see "Studio expansion") | See "Studio MVP done when"; a broken display doesn't stop speech |
| 4. Face experiment (B) | Jun+, **max 2 wk, optional** | Prereq: three upgrade in hops. (a) build the head from a photo, (b) can the WebGL renderer be driven in the browser from our visemes/expressions mapped to ARKit blendshapes ❓, (c) FPS + memory with Kokoro loaded, (d) licence OK for a public site | All four pass, head export ≤ 25 MB hosted off Netlify, ≥ 45 FPS desktop / 24–30 FPS mid phone, no iOS context loss → ship "Face to face" with the AI label; any fail → stay on A, write the result in LEARNINGS.md |
| 5. Researcher, author, memory | Later | Phases 2, 5, 6 with the SSRF guard, citation checks and memory classes above; quizzes/flashcards/interview mode; Kafka/circuit-breaker simulation; open-source dashboard | Their own gates |
| 6. Hardening | Ongoing | Security, abuse limits, device matrix, CI eval, observability | Release gates below |

### Release gates

| Test | Pass condition |
|---|---|
| No API key | Portfolio answers still work (local + knowledge pack) |
| Provider down / all quotas exhausted | Graceful fallback, no paid or extra calls |
| Invalid agent response / tool timeout | Safe fallback, agent ends cleanly |
| Malicious research page | Instructions in the page ignored |
| Visitor interrupts | Old speech, visemes and gestures stop |
| Display renderer fails | Avatar keeps talking |
| Browser refresh mid-answer | No broken session state |
| Phone without WebGPU | Usable (Web Speech voice) |
| LAM fails or is removed | `me.glb` path unaffected |
| "Forget this" | Stored data for that visitor actually deleted |
| 30-minute session | No unbounded memory growth |
| Netlify credits exhausted / site paused | Known runbook; nothing auto-charges |
| Two requests at once from one visitor | Second is refused or queued, never run in parallel |
| Many visitors at once | Per-IP + daily caps hold; fallback answers still served |
| Tab closed during research | Server stops tools and provider calls |
| Provider returns invalid structured output | One retry, then deterministic fallback beat |
| Research source disappears mid-synthesis | Claim dropped or marked unsupported |
| Browser sleeps and resumes mid-speech | Audio resumes or the turn ends cleanly; no stale lips |
| Optional asset (Kokoro, LAM, ECharts) fails to load | Feature hidden, rest works |
| Repo save fails after owner login | Clear error; nothing half-written |

Record **measured** values next to every target (in LEARNINGS.md), not just the targets.

### Risk register

| Risk | Severity | Mitigation |
|---|---|---|
| Free tiers change or run out | High | Budget manager, knowledge-pack fallback, register reviewed quarterly |
| LAM can't run live in the browser (Audio2Expression is Python/CUDA) | High | Gated Stage 4; A stays the product |
| FLAME/LAM licence not OK for a public site | High | Desk check in Stage 0 before any build work |
| Web claims spoken as "I did…" | High | Provenance types + eval cases |
| SSRF / prompt injection in research | High | Guard list above; research stays off until it passes |
| Kokoro too heavy on phones / silent WASM fallback | Medium | Explicit q8/fp16, WebGPU-only probe, Web Speech on phones |
| Netlify credits run out (300/month; deploys 15 each) and pause the sites | High | Batch production deploys, assets off Netlify, check plan |
| A free LLM provider disappears (GitHub Models, Cerebras in 2026) | Medium | Rotation + knowledge-pack fallback; review the register quarterly |
| Free GPU time for building the head unavailable | Medium | Experiment is optional; local or one-off rented GPU only if worth it |
| Scope creep vs AWS SAA / CKA study | Medium | Stages time-boxed; 5 is optional |

---

## Studio expansion ("Virtual Me 2.0"): feasibility and UX

*Added 5 Dec 2026 after reviewing an external "AI Engineering Studio" proposal: four identities (Twin, Studio, Research, Teacher), ~40 tools, dashboards, simulations, books, quizzes, memory, GitHub integrations, 10 milestones.*

### Feasibility verdict

The idea is good and fits the "avatar is the interface" principle. **As written it is too big for 2027.** Its own estimates add up to ~10–14 weeks full-time, which is roughly 6–9 months at evening/weekend pace next to work, AWS SAA and CKA. So: keep the architecture, build a much smaller first release.

| Proposal | Verdict | Why |
|---|---|---|
| One orchestrator, one tool registry, one response contract, one Director | ✅ Keep | Same as Stage 2; stops every feature from growing its own agent |
| Tool permission levels: read / generate / owner-only | ✅ Keep | Matches the Audit 2 rule: no write tools in research turns |
| "Model writes data specs, never code/HTML" | ✅ Keep | Already in the display contract |
| Dashboards with a declared data source (`live`, `historical`, `simulation`, `static`, `external`) shown to the visitor | ✅ Keep | Prevents convincing but fake charts |
| LLM generates dashboard numbers | ❌ Change | Free models make up numbers, and Groq's 8k TPM can't fit large JSON. **The model picks a template + a curated dataset; the code fills in the numbers** |
| Example "trading gateway latency/throughput" dashboards | ⚠️ Careful | Must be clearly labelled example data and must never look like CAL's real numbers (CAL is private) |
| Deterministic local simulations (TypeScript, no LLM) | ✅ Keep, but 2 not 8 | Each is ~2–4 days. Start with **FIX order lifecycle + exchange outage** (your trading story), then a **Kafka consumer-lag / circuit-breaker** sim |
| Apache ECharts | ✅ Keep | Covers line, bar, gauge, heatmap, table-like and network graphs in one Apache-2.0 library; import only the parts used, lazy-loaded |
| Mermaid | ✅ Keep (lazy) | Architecture/sequence diagrams; settings from Audit 2 |
| React Flow node editor | ⏸ Later | Only when diagrams need dragging/editing |
| Cytoscape.js knowledge graph | ❌ Drop | ECharts graph series is enough; one fewer library |
| Monaco code editor | ❌ Drop | Nobody edits code here; read-only Prism is ~7 kB vs several MB |
| Quizzes, flashcards, interview mode | ✅ Later, cheap | Small once the agent exists (Stage 5) |
| Books, persistent memory, knowledge graph | ⏸ Stage 5 | Unchanged |
| GitHub integrations | ⏸ Reuse | Open-source PR data already exists (`oss.json` → portfolio); a read-only "my open source" dashboard needs no GitHub API calls |
| Monorepo restructure (`apps/`, `packages/`, `tools/`) | ❌ Not now | Add folders inside `Frontend/src` (`studio/`, `tools/`, `contracts/`) as features land |
| Voice moved to 5th place | ❌ Keep voice first | Talking/laughing is the main 2027 goal (Stage 1) |
| Netlify cost rules (no polling, no paid fallback, manual refresh) | ✅ Keep | Matches Audit 2 credit limits |

### UX: from "avatar in a room" to a studio

**Key decision: interactive panels are 2D HTML overlays, not 3D textures.** Charts you can hover, diagrams you can click, simulations with buttons, screen readers and keyboard all need real DOM. The 3D scene keeps a small "hologram" preview of the active panel for wow, and the avatar turns and points at it. This also removes the Mermaid canvas-taint problem.

**Desktop layout**

```text
┌──────────────────────────────────────────────────────────────────┐
│ [Talk] [Explain] [Lab] [Learn]          provenance · mute · ⚙    │  mode tabs, same conversation
├───────────────────┬──────────────────────────────────────────────┤
│                   │  STAGE PANEL (2D)                            │
│   3D avatar       │  ┌ Order flow (diagram)   [Portfolio fact] ┐  │
│   (points at the  │  │   ...interactive chart / diagram / sim   │  │
│   stage panel)    │  └ [Explain this] [Next step] [Full screen] ┘  │
│                   │  history tray: ▢ ▢ ▢  (panels from this chat) │
├───────────────────┴──────────────────────────────────────────────┤
│ captions ……………………………………   [chips: "Simulate an outage" "Quiz me"] │
│ [ Ask me anything …                              🎤  Send ]      │
└──────────────────────────────────────────────────────────────────┘
```

- **Full screen panel:** the avatar shrinks to a round picture-in-picture bubble in a corner and keeps talking (lower resolution and frame rate there, which also saves GPU).
- **Thinking:** a thought-stream line ("Reading my portfolio… Drawing the order flow…") plus a skeleton panel, so there's never a frozen screen.
- **Every panel** carries a provenance badge (Portfolio fact · Web research · Example data · Simulation), an "Explain this" button (the avatar talks about that panel), and a text summary for screen readers.
- **Suggested next actions** as chips after every answer, generated from the tools ("Simulate an exchange outage", "Show the timeline", "Quiz me on this").
- **History tray:** thumbnails of every panel made in this conversation, like slides; click to bring one back.
- **First visit:** three starter cards instead of an empty chat: "Explain my trading gateway", "Simulate an exchange outage", "Quiz me on Kafka".

**Phone layout**

- Avatar as a small strip or bubble at the top; the panel is a full-width card below; chat is a bottom sheet.
- Panels swipe left/right (history); simulations get bigger play/step/fail buttons and fewer controls.
- Kokoro and heavy libraries stay off; Web Speech voice.

**Lab (simulation) UX**

- Controls: play · pause · step · speed · **inject failure** (exchange down, consumer slow, primary lost) · reset.
- A timeline under the diagram shows events; the avatar narrates each event as it happens ("The exchange stopped acking. Orders queue in the journal…").
- Every simulation is labelled **Simulation**, never real data.

**Explain (dashboard) UX**

- Built from templates: career timeline, open-source PRs, tech stack, simulation results.
- Filter chips, hover tooltips, "Explain this chart", export PNG. Editing and saving dashboards come later.

### Revised scope for 2027

| Stage | Change |
|---|---|
| 0–2 | Unchanged (foundation, voice, agent) |
| **3. Studio MVP** (Apr–May, ~4 wk, was "Teacher", 2 wk) | 2D stage panel + history tray + mode tabs + picture-in-picture avatar; display types: diagram (Mermaid), chart/dashboard from templates (ECharts), steps, timeline, stat; **one simulation: FIX order lifecycle with exchange outage**; provenance badges; phone layout |
| 4. Face experiment | Moves to Jun+ (still optional, same gate) |
| 5. Researcher, author, memory | + quizzes/flashcards/interview mode, Kafka/circuit-breaker simulation, open-source dashboard |
| Not planned | Monaco, Cytoscape, real repo/shell actions, monorepo split |

**Progress (5 Dec 2026):** stage panel, history, full screen, modes, FIX outage Lab, point gesture, Mermaid diagrams and the open-source ECharts dashboard are built and tested. Phone layout, "Explain this" / "Simulate an exchange outage" buttons and first-panel timing in the eval are done too. Left: a real-phone check and the live timing numbers.

**Studio MVP done when:** a visitor asks "Explain how a trading gateway works" → the avatar answers from portfolio facts, a diagram appears and the avatar points at it, the visitor runs the outage simulation and the avatar narrates recovery, all panels labelled, on desktop and phone, with the first panel under 3 s after the answer starts and no extra paid calls.

---

## Milestones

| # | Milestone | Visible result | Phases |
|---|---|---|---|
| M1 | Thinks out loud | Thought stream + first diagrams | 1 (+ basic 4) |
| M2 | Researcher | Cited deep research, saved as Markdown | 2 |
| M3 | Alive | Real voice, exact lips, emotion engine, new clips | 3 |
| M4 | Teacher | Holographic displays and choreography | 4 |
| M5 | Author | Flip-through books | 5 |
| M6 | Remembers | Notes graph + learning loop | 6 |
| M7 | Live talk | Kokoro voice, barge-in, laughs, emotion engine | 2027 Stage 1 |
| M8 | Studio | 2D stage panels, template dashboards, FIX outage simulation | 2027 Stage 3: ◕ mostly built 5 Dec 2026 |
| M9 | Face to face (optional) | Photo-real LAM head, only if Stage 4 passes | 2027 Stage 4: ◔ experiment started 5 Dec 2026 ([findings](research/2026-12-05-stage4-face-lab.md)) |

## Cost (all free tiers)
LLMs: Mistral / OpenRouter free / Gemini Flash / Groq / Cloudflare (rotating). Search: Tavily 1k/month + Jina. Voice: HeadTTS in the browser (no server cost). Storage: Netlify Blobs / Supabase free. Hosting: Netlify free. 2027 upgrade: no mandatory paid service; building a LAM head needs a CUDA GPU (free time not guaranteed); live Audio2Expression, a cloned voice or option C would add GPU cost.

## Open questions
- [ ] Does a MetaPerson export include ARKit + Oculus viseme morphs? (reported yes; verify morph names on a real export. Avaturn free exports are reported non-commercial)
- [x] HeadTTS download size: default fp32 is ~326 MB → use q8/fp16, desktop only (Audit 2)
- [x] Owner-mode auth: passphrase → HMAC-signed HttpOnly cookie (Audit 2)
- [ ] Which free models give reliable tool calling today? GitHub Models and Cerebras are out; run the eval on Groq, Gemini Flash, Mistral, OpenRouter :free before Phase 1 ships.
- [ ] LAM: which FLAME version does it use? (FLAME 2023 Open is CC BY 4.0, commercial OK with credit; FLAME 2017–2023 non-open versions are non-commercial only)
- [ ] LAM: browser fps on a mid phone and a laptop; size of the exported head?
- [ ] LAM head in the browser: can the WebGL renderer take blendshapes mapped from our visemes/expressions, without Audio2Expression (Python + CUDA)?
