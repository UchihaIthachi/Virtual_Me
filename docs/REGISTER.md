# Dependency, model and service register

Stage 0 deliverable. Everything Virtual Me depends on, what it costs, its licence and what happens when it goes away. **Review every quarter** and before each release (free tiers change: two providers disappeared in 2026).

Status: ✔ checked on the date shown · ❓ to check · ⚠️ action needed. Last full review: **5 Dec 2026**.

## Services (things that can run out or change terms)

| Service | Used for | Cost / quota | Data use | If it disappears | Status |
|---|---|---|---|---|---|
| Netlify (hosting + `/api/ask`) | Site, function | Free plan; if credit-based: 300 credits/month hard limit, production deploy 15, 1 GB bandwidth 20, functions 10 per GB-hour | Request logs | Sites pause until next cycle | ⚠️ Check which plan the account is on (Netlify → Billing) |
| Portfolio `/api/chat` (harshanalf.netlify.app) | All answers (RAG) | Same Netlify account; 12 req / 10 min per IP, 800/day (in memory) | Questions go to the LLM providers below | Knowledge-pack answers still work | ✔ 5 Dec |
| Portfolio `/api/agent` | Virtual Me answers as beats (Stage 2) | Same account and providers; 12 req / 10 min per IP, `AGENT_DAILY_CAP` 600/day, 1 active request per visitor (in memory) | Questions go to the providers below | `/api/ask` falls back to `/api/chat`, then to the knowledge pack | ✔ 5 Dec |
| Groq | LLM (first choice) | Free: ~30 RPM, ~1,000 RPD, 8k TPM per model | Not used for training (per Groq terms) ❓ re-check | Next provider | ✔ in use |
| Google Gemini API | LLM | Free tier, rate-limited | **Free-tier prompts may be used to improve Google products** (outside EEA/UK/CH): public portfolio content only | Next provider | ❓ key set? |
| Mistral | LLM | Experiment/free mode | Opt out of data use in the console | Next provider | ❓ key set? |
| OpenRouter `:free` | LLM | 50 req/day (1,000 with a one-time $10 top-up) | Varies by model | Knowledge pack | ✔ in use |
| ~~Cerebras~~ | — | Free tier ended 21 Jul 2026 ($5 one-time trial) | — | — | ✔ removed from portfolio chat (Dec 2026) |
| ~~GitHub Models~~ | — | Retired 30 Jul 2026 | — | — | ✔ removed from portfolio chat (Dec 2026) |
| ~~Google Fonts~~ → self-hosted Poppins + Work Sans (`public/fonts`, OFL-1.1) | UI fonts | Free | No third-party request | — | ✔ Dec 2026 |
| Mermaid 12.3.0 (npm, bundled) | Diagram panels | Free, MIT | Runs in the browser, no requests | List diagram shows instead | ✔ Dec 2026 |
| Apache ECharts 6.1.0 (npm, bundled) | Dashboard panels | Free, Apache-2.0 | Runs in the browser, no requests | Text list shows instead | ✔ Dec 2026 |
| Web Speech (browser) | Voice + mic | Free | Chrome sends mic audio to Google for recognition | Text chat | ✔ |
| Planned: Tavily, Jina Reader | Research (Stage 5) | Tavily 1,000 credits/month; Jina free key | Queries leave the site | Research off | ❓ when Stage 5 starts |
| Planned: Hugging Face / jsDelivr CDN | Kokoro model files (Stage 1) | Free | File downloads only | Web Speech voice | ❓ Stage 1 |

## Code libraries (Frontend)

| Package | Version | Licence | Note |
|---|---|---|---|
| react, react-dom | 18.2 | MIT | |
| three | 0.153.0 | MIT | Site stays on it (R3F 8 / drei 9) |
| three-lab (= three 0.173.0, dev only) | 0.173.0 | MIT | Second copy for the Stage 4 face lab; the LAM renderer needs it |
| @myned-ai/gsplat-flame-avatar-renderer (dev only) | 1.4.0 | MIT | Renders LAM heads, 52 ARKit blendshapes per frame |
| jszip (dev only) | 3.10.1 | MIT or GPL-3.0 (dual; we use MIT) | Renderer loads the head ZIP |
| @react-three/fiber | 8.13.3 | MIT | |
| @react-three/drei | 9.122.0 | MIT | Upgraded Dec 2026 (lodash.pick advisory) |
| leva | 0.9.x | MIT | Debug controls (`<Leva hidden />`) |
| ~~@react-three/xr~~ | — | — | ✔ Removed Dec 2026 (never imported) |
| vite | 5.4.x | MIT | Upgraded Dec 2026; vite ≤ 6 still has a dev-server-only esbuild advisory |
| tailwindcss, postcss, autoprefixer | 3.x / 8.x / 10.x | MIT | |
| Draco decoder (`public/draco/`) | — | Apache-2.0 | Self-hosted |
| Simple Icons paths (`lib/logos.js`) | — | CC0-1.0 | |
| @playwright/test (`tests/`, dev only) | 1.63.0 | Apache-2.0 | Not part of the site build |

✔ One lockfile since Dec 2026: `Frontend/package-lock.json` (npm).

## Models and assets

| Asset | Source | Licence / terms | Public portfolio OK? | Status |
|---|---|---|---|---|
| `public/models/me.glb` (2.9 MB, 15 visemes + 52 ARKit) | Ready Player Me (service closed 31 Jan 2026) | RPM avatar terms at creation time | Exported file keeps working; personal non-commercial use | ❓ Keep a copy of the terms if available |
| `public/models/animations.glb` (1.2 MB, 7 clips) | Original hotel-assistant project | Unknown origin (RPM or Mixamo style clips) | ❓ | ❓ Find the source; replace with Mixamo/CC0 clips if unknown |
| ~~`public/models/rpm.fbx`~~ | RPM | — | — | ✔ Removed Dec 2026 |
| Kokoro-82M via HeadTTS 1.4.0 | onnx-community (HF) + jsDelivr, loaded on opt-in | Apache-2.0 model, MIT HeadTTS | Yes | ✔ in use (Natural voice, beta), q8 → fp16 |
| Silero VAD v5 (in `@ricky0123/vad-web` 0.0.31, ISC) + `onnxruntime-web` 1.22.0 (MIT) | jsDelivr, loaded on opt-in | MIT (model) | Yes | ✔ in use (Interrupt by voice, beta) |
| Planned: laugh clips | To record or CC0 | Must be own recording or CC0 | Yes | Stage 1 |
| LAM / FLAME (Stage 4 experiment) | aigc3d / MPG | Code Apache-2.0; **weights CC-BY-NC-4.0** (checked `LICENSE_WEIGHT`, 5 Dec 2026); uses `flame2023.pkl` (Open CC BY 4.0 or non-commercial: not stated) | Non-commercial only | Stage 4 gate (d): pass only while the site is personal, ad-free, non-commercial |
| LAM_WebRender sample head `p2-1.zip` | aigc3d | CC-BY-NC (LAM output) | Local testing only | Git-ignored, never deployed |
| Planned: Chatterbox (only if a cloned voice ever ships) | Resemble AI | MIT (reported) | Yes, with consent + label | Not planned for 2027 |

## Secrets

| Secret | Where | Note |
|---|---|---|
| Provider API keys | Portfolio Netlify env only | Never in Virtual Me, never in the browser |
| `CHAT_PARTNER_TOKEN` | Both sites' Netlify env | Lets the portfolio rate-limit per visitor |
| Old ElevenLabs / Google keys, incl. `Backend/service-account.json` (GCP project `neural-map-430119-j5`) | In the public git history of the old `Backend/` | ⚠️ Delete the service-account key in Google Cloud; confirm ElevenLabs key is revoked |
