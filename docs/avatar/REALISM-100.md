# Virtual Me avatar: 100 realistic improvements

**Progress:** batch 1 built on 9 Dec 2026 (commit `cdd69f2`): items 15, 16, 26, 28–34, 40, 46–48, 50–56, 58, 59, 64, 66, 70, 73–75, 86, 87, 95, 96 and part of 98, plus the small eye hops of 57. Not yet checked on video. Vite upgraded to 7.3.8 the same day (`67427d9`).

*Version 2, 9 Dec 2026. Five research agents each took one area: 3D model and look, lip sync, actions and body, face reactions and gaze, emotions. This version merges their findings. Follows the avatar quality plan (phases 0–6 done, phase 7 waiting on your photos). No application code was changed.*

**Tags.** Effort: **S** half a day or less · **M** 1–3 days · **L** a week or more. Needs: **code** (browser only) · **Blender** (edit the model or clip file) · **data** (new motion clips) · **prompt** (server or LLM prompt) · **you** (photos, a recording, a rating).

**(nv)** after a number means no source was opened for it: treat it as a starting value to tune on video.

Already done, so not repeated: wet eye and teeth roughness, the light-panel studio, gaze targets, three lip-sync timing classes, action registry and compositor, quality tiers, reduced motion.

## What the research says matters most

1. **Motion beats pixels.** Eyes, timing and small idle motion come before any texture work.
2. **Small and appropriate beats expressive.** A 2026 study found emotional avatars lowered trust across three experiments; another found any fitting reaction beats none (3.50 against 2.05 on a 7-point believability scale). So: always react, but small.
3. **The model file is frozen.** Netflix bought Ready Player Me and its services wound down on 31 Jan 2026 (TechCrunch). Your GLB still works but cannot be re-exported. Model fixes are now Blender work or a new head.
4. **three.js 0.153 is the main technical limit.** AgX tone mapping arrived in r160. Hair anisotropy is already in r153, so that one needs no upgrade.

## Do these 12 first

| Order | Item | Area | Why |
|---|---|---|---|
| 1 | 52 Eyes stay locked when the head moves | Face | Named by the gaze research as the biggest "alive" cue; half a day |
| 2 | 46–47 Blink rate by state, uneven blink | Face | Removes the metronome blink |
| 3 | 50 Lids follow the gaze | Face | Fixes the staring-doll look |
| 4 | 26 Delay the mouth by the device's audio delay | Lip sync | Fixes late lips on Bluetooth |
| 5 | 28–29 Start mouth shapes earlier, hold, then release | Lip sync | Sharper, less mushy speech |
| 6 | 15 Dark mouth inside | Model | Bright teeth are the loudest fake signal |
| 7 | 86 Slow in, slower out for expressions | Emotion | One smoothing rate reads as fake |
| 8 | 66 Body sway from noise near 0.3 Hz | Actions | Nobody stands still |
| 9 | 67–68 Gesture phases, stroke on the stressed word | Actions | Gestures stop looking pasted on |
| 10 | 5 Pore normal map | Model | Skin stops looking like plastic |
| 11 | 8 Fake skin scattering | Model | Warm shadow edge instead of grey |
| 12 | 1–2 three.js upgrade, then AgX | Model | Better skin tones; unlocks later items |

## Five work streams

Each stream has its own files, so each can run on its own branch, by its own agent, without colliding.

| Stream | Items | Main files |
|---|---|---|
| A. 3D model and look | 1–25 | `me.glb`, `lib/looks.js`, `Experience.jsx`, `lib/quality.js` |
| B. Lip sync | 26–45 | `lib/lipsync.js`, `lib/kokoro.js`, `lib/speech.js`, `lib/arkitFace.js` |
| D. Face reactions, eyes, gaze | 46–65 | `lib/gaze.js`, blink code in `Avatar.jsx` |
| C. Actions and body | 66–85 | `lib/gestures.js`, `lib/actions.js`, `lib/compositor.js`, `animations.glb` |
| E. Emotions | 86–100 | `lib/emotion.js`, `lib/expressions.js`, `lib/avatarEvents.js`, `ask.mjs`, portfolio `agent.mjs` |

Shared rule for all five: only the compositor writes bones and face shapes (already true), every change sits behind a switch, and the baseline recordings are re-run after each stream.

---

## A. 3D model and look (1–25)

1. **Upgrade three.js** from 0.153, with matching React Three Fiber and drei. Lights need re-tuning: the old light mode was dropped in r155. *(M, code)*
2. **AgX or Neutral tone mapping** (r160 and later), then re-set exposure. Skin highlights stop going orange. *(S, code)*
3. **Re-balance the light panels:** one large soft key, a cool rim, a low warm fill. Soft light hides the low triangle count. *(S, code)*
4. **Skin as a physical material:** faint sheen, roughness near 0.5, lower specular. *(S, code)*
5. **Tiling pore normal map** blended in the shader. The skin has no normal map today. *(S, code)*
6. **Baked skin normal and roughness maps:** shinier forehead, nose and lips; drier cheeks. *(M, Blender)*
7. **Skin texture to 2048 px,** repainted where the 37 KB JPEG broke it; ship as KTX2 or WebP. *(M, Blender)*
8. **Fake subsurface scattering:** wrap the light past the shadow edge and tint that band red. *(M, code)*
9. **Light through ears and nostrils** with a thickness map, using the translucency shader that ships with three.js. *(M, code + Blender)*
10. **Real scattering material later.** `MeshSSSNodeMaterial` is experimental and appears to need the node renderer, not the classic one this app uses. *(L, code)*
11. **Separate cornea shell** with clearcoat, so the highlight sits on the surface. *(M, Blender + code)*
12. **Iris depth** by a small parallax offset. No open three.js eye shader was found, so this is hand-written. *(M, code)*
13. **Lid shadow on the eyeball and a wet line on the lower lid.** Removes "sticker eyes". *(M, Blender)*
14. **Off-white eyeball, dark ring round the iris, pink inner corner.** *(S, Blender)*
15. **Dark mouth inside:** darken teeth, gums and tongue by how far the jaw is open. *(S, code)*
16. **Teeth slightly ivory, glossy gums and tongue.** *(S, code)*
17. **Baked face shadow map:** nostrils, eye sockets, under lip and chin. *(S, Blender)*
18. **Real hair texture:** strand detail, darker roots, and a direction map for stretched highlights (anisotropy works in the current three.js). *(M–L, Blender)*
19. **Hair and lash cards** with alpha-to-coverage, to break the helmet outline without sorting errors. *(M, Blender + code)*
20. **Brows as hair cards,** not paint. *(M, Blender)*
21. **Fabric weave and sheen;** fix the wrong "metallic" flag in the file. *(S, Blender + code)*
22. **Contact shadows:** under the feet, and soft under the chin. *(S, code)*
23. **High tier only:** antialiasing that handles hair, highlight-only bloom, slight background blur in the face view. *(M, code)*
24. **Warm or neutral rim on skin,** green kept for floor and background (open decision 5 in the plan). *(S, code + you)*
25. **Glasses:** lens reflection, faint shadow on the cheeks. *(M, code)*

**Bigger model steps (not numbered; they need phase 7 first):** reshape the current head to your photos keeping the mesh layout; project your photos as the skin texture; subdivide the head once to about 16k triangles and transfer the 67 shapes; or replace the head.

| Head option | Cost | ARKit shapes | Note |
|---|---|---|---|
| Keep and improve the RPM head | Free | Yes (have them) | Items 1–25 |
| MetaPerson (Avatar SDK) | Pro is $800/month; first avatar free in the Creator, export terms not verified | Not verified; visemes and normal maps up to 4K confirmed | Read the licence first |
| Avaturn | Not verified | Not verified | GLB export confirmed |
| MPFB2 in Blender | Free | Not verified | Most manual work |
| LAM Gaussian head | Free; code Apache-2.0, weights licensed separately | Driven by its own audio model | Head only; fits a separate portrait mode |

## B. Lip sync (26–45)

26. **Delay the mouth by the device's output delay** (`AudioContext.outputLatency` + `baseLatency`). Supported in Chrome 102, Firefox 70, Safari 18.4. *(S, code)*
27. **When unsure, be early.** Viewers notice sound-before-lips at about 45 ms but tolerate lips-before-sound to about 125 ms (ITU-R BT.1359). *(S, code)*
28. **Start each shape about 120 ms before its sound** and peak at the sound start (JALI model). Today it is 40–60 ms. *(S, code)*
29. **Hold the peak to 75 % of the sound, then release over about 120 ms.** Stops mushy shapes. *(S, code)*
30. **Merge repeated shapes** into one longer one. Removes flutter. *(S, code)*
31. **Tongue sounds leave the lips alone** (l, n, t, d, k, g), so the lips keep the neighbouring vowel. *(S, code)*
32. **Rounded sounds spread** (OO, OH, W, SH, CH): 150 ms in and out. *(S, code)*
33. **Hard close for P/B/M, lip to teeth for F/V,** even during blending. Add a slight lip press and roll. *(S, code)*
34. **Narrow the jaw on S/Z/SH/CH;** skip jaw movement for short consonants. *(S, code)*
35. **Blend two or three overlapping shapes** with weighted curves in place of one target. *(M, code)*
36. **Use the viseme-to-ARKit table on the main avatar** (it exists in `lib/arkitFace.js`), so jaw and lips are separate channels. *(M, code)*
37. **Jaw and lip dials:** jaw scaled by loudness, lips by loudness and pitch. *(M, code)*
38. **Stress:** stressed vowels strong, unstressed words weak (JALI uses about 9–10 against 3 on a 10 scale). *(M, code)*
39. **Fast speech:** smaller shapes, short ones dropped (nv). *(S, code)*
40. **Pauses:** mouth rests slightly open at commas; closes fully only at the end. *(S, code)*
41. **Sticky lips:** part a few frames late at the start of a sentence (nv). *(M, code)*
42. **Browser-voice words tier:** split each word into shapes with relative lengths scaled to the word time (the TalkingHead method). *(M, code)*
43. **Guessed tier:** HeadAudio reads visemes from the audio itself (14 kB model, MIT, about 50 ms). Works only if the browser voice can be routed through Web Audio, which is not verified. *(M, code)*
44. **Trial `wav2arkit_cpu`** in onnxruntime-web on Kokoro audio for full ARKit mouth motion (Apache-2.0, about 45 ms per second of audio on CPU). Browser use and real download size are not verified. *(L, code + model)*
45. **Tongue shapes** for TH, L, D if this model has them (check first). *(M, code)*

| Model or library | Runs | Output | Licence |
|---|---|---|---|
| HeadAudio | Browser | 15 visemes | MIT |
| wawa-lipsync | Browser | Visemes | MIT |
| Rhubarb (WASM) | Browser, whole clip | 9 mouth shapes | MIT |
| wav2arkit_cpu | CPU, ONNX | 52 ARKit at 30 fps | Apache-2.0 |
| LAM Audio2Expression | Python + CUDA | ARKit | Apache-2.0 |
| NVIDIA Audio2Face-3D | NVIDIA GPU | Blendshape weights | SDK MIT; weights under NVIDIA's model licence |

Audio2Face-3D is not a fit: the site has no GPU server, and one write-up measured 1.3–2.2 s for a 5.5 s clip through the hosted service.

## D. Face reactions, eyes and gaze (46–65)

46. **Blink rate by state:** about 26 per minute speaking, 17 idle, 4–5 when reading the panel (Bentivoglio 1997). Today it is a flat 18. *(S, code)*
47. **Uneven blink:** closing is 40–47 % faster than opening; about 70 ms down, 130 ms up. *(S, code)*
48. **Blink on big gaze shifts:** always above 30°, often for 15–30°, starting with the eye movement. *(S, code)*
49. **Listener blinks** in the pause after the visitor stops: mostly about 200 ms, one in four long (410–600 ms). *(S, code)*
50. **Lids follow the gaze:** looking down lowers the upper lid; looking up widens the eye and lifts the brow a little (ratio nv). *(S, code)*
51. **Blink variety:** some half blinks, an occasional double blink, 1–2 frames of left/right offset (nv). *(S, code)*
52. **Eyes stay on target when the head moves.** Each frame, subtract the head's rotation from the eyes, so gaze holds through nods and sway. *(S, code)*
53. **Eye jumps at real speed:** 10° in about 40 ms, 30° in about 80 ms; never eased over 200 ms (formula nv; speeds from the saccade literature). *(S, code)*
54. **Eye-contact budget:** about 70 % while listening, 40–60 % while speaking (Argyle; Rogers 2018). *(S, code)*
55. **Eye-contact episodes:** hold 2–3.3 s, then look away about 1 s. Longer stares feel creepy. *(S, code)*
56. **Thinking look-away:** up and to the side when the question lands, back to the viewer as speech starts. Up for thinking; down or sideways otherwise. *(S, code)*
57. **Face triangle:** while "looking at you", hop between left eye, right eye and mouth every 0.3–1 s by 1–3°. *(S, code)*
58. **Head joins late:** eyes alone below about 15–20°; beyond that the head covers 60–80 % of the rest (Stahl 1999). Keep the 80 ms eye lead. *(M, code)*
59. **Head overshoots, then settles,** on a damped spring. *(S, code)*
60. **Listener nod** when a message lands or speech pauses: about 0.5 s, three small dips; a blink starts with it. *(M, code)*
61. **Attentive nod:** four dips over about 0.8 s with a deeper first one reads as more attentive (Oertel 2016). *(S, code)*
62. **Head moves with the voice:** small pitch and roll from the TTS loudness curve. *(M, code)*
63. **Brows on emphasis:** raise on loudness peaks, one or two per sentence, not only at sentence starts (nv). *(M, code)*
64. **Upper face never frozen:** brows, lids and cheeks keep moving a little in every state. *(M, code)*
65. **Notice the visitor without a camera:** lean in while they type, look away when the pointer leaves, look back when the tab regains focus. *(M, code)*

## C. Actions and body (66–85)

66. **Sway from layered noise** centred near 0.3 Hz, almost nothing above 1 Hz (measured in healthy adults). Replace the sine breathing and weight shift. *(S, code)*
67. **Four gesture phases:** prepare, stroke (about 0.4 s), hold to the end of the phrase, return. *(S, code)*
68. **Stroke on the stressed word, never after.** Begin preparing about 0.5 s early so the peak lands on the word; more than 400 ms late is noticed. *(S, code)*
69. **Stop gesturing when speech pauses;** people stop about 240 ms before they stop talking. *(S, code)*
70. **Sway from the ankles** with hips and spine countering, not the spine alone (start near 0.5°, nv). *(S, code)*
71. **Beat gestures:** small wrist and forearm flicks on emphasised words. *(S, code)*
72. **Variation:** each gesture ±15 % in size and speed, mirrored at random; never the same twice in a row (nv). *(S, code)*
73. **Fuller breathing:** shoulders and collarbones lift slightly; deeper after a long sentence (nv). *(S, code)*
74. **Inhale before speaking:** chest up, mouth slightly open for 200–300 ms (nv). *(S, code)*
75. **Finger and wrist life at idle.** *(S, code)*
76. **Finger poses:** relaxed curl, open palm, point, pinch, blended in during strokes. Gestures never move fingers today. *(M, code)*
77. **Follow-through:** forearm and hand lag the upper arm, head lags the chest (try 60–120 ms, nv). *(M, code)*
78. **Additive clips:** convert gestures with `makeClipAdditive` (available since r116) so they layer over any base. *(M, code)*
79. **Smooth the idle keys** in Blender; linear and step keys cause visible ticks. Drop the 15 bone tracks that match nothing. *(S, Blender)*
80. **Three to five idle clips,** crossfaded at random every 8–20 s. One 10 s loop is noticeable. *(M, data)*
81. **Weight-shift clips** every 15–40 s (nv). *(M, data)*
82. **Foot lock:** after sway and offsets, pin the feet with two-bone IK. *(M, code)*
83. **Aimed hands:** `CCDIKSolver` (ships with three.js) for point, wave and hand-on-chin. *(M, code)*
84. **Listening and thinking postures,** switched by conversation state. *(M, data or Blender)*
85. **Pre-made talking gestures:** run EMAGE offline on TTS audio (Apache-2.0, needs a GPU), then retarget to this skeleton in Blender. Not possible live in the browser. *(L, data)*

| Motion source | Contents | Licence for a public site |
|---|---|---|
| Mixamo | Large library, same bone names | Free, commercial use allowed, raw files must not be redistributed (Adobe community FAQ, 2022) |
| 100STYLE | 100 styles, each with an idle | CC BY 4.0, credit Ian Mason |
| Rokoko free pack | 263 clips | Page says any project; no licence text seen |
| Truebones free pack | Mixed mocap | Royalty free, credit asked, no redistribution |
| BEAT2 | 60 hours of talking gestures with fingers | Not verified |

Mixamo and Truebones forbid redistributing raw files, and a website serves clips inside a GLB anyone can download. Common practice, but not verified as allowed. 100STYLE is the clean choice.

## E. Emotions (86–100)

86. **Slow in, slower out:** onset about 0.5 s, hold about 1.3 s, release about 2 s, in place of one 0.6 s rate. A smile rated genuine used roughly these timings (Krumhuber et al.; my conversion from frames). *(S, code)*
87. **Never snap on in under about 150 ms, never freeze at full for 3 s.** That is the fake-smile profile from the same study. *(S, code)*
88. **Small by default.** "Big" only for laugh and surprise. *(S, prompt)*
89. **Always react a little.** A fitting reaction beat none; a wrong one scored between (Demeure et al.). *(S, prompt)*
90. **Words and face agree.** Emotion in both beat either alone. *(S, prompt)*
91. **Never mirror a visitor's negative emotion;** show calm concern. Keep angry and crazy blocked. *(S, prompt)*
92. **No scripted sympathy lines.** A 2026 study found chatbot empathy lowered perceived competence. *(S, prompt)*
93. **Emotion per sentence, not per reply.** The LLM writes inline tags; the browser applies each when that sentence is spoken. *(M, prompt + code)*
94. **Send valence and arousal per sentence,** label optional. Allows in-between states. Shape below. *(M, prompt + code)*
95. **Mood layer:** emotions fade in 20–60 s; mood drifts back to default over 10–20 min (ALMA's values). Kept in the browser between turns. *(M, code)*
96. **Resting mood:** mildly positive and relaxed, tinting the rest face and idle motion, not only the peaks. *(M, code)*
97. **Blend two emotions by region:** brows and eyes from one, mouth from the other, e.g. thinking plus smile (nv). *(M, code)*
98. **Genuine-smile recipe and asymmetry:** cheeks and eyes join every smile; each expression 5–10 % stronger on one side; ±10–15 % variation per use (nv). *(S, code)*
99. **Voice follows arousal:** Kokoro has no emotion control, so vary its speed by about ±5–10 % (nv). Chatterbox Turbo (MIT, laugh tags) is a server-side option; browser use not verified. *(S code, or L for Chatterbox)*
100. **Gesture size follows arousal,** at most one gesture per reply (nv). *(S, code)*

Proposed message from the server (old fields keep working through `normalise()`):

```json
{ "mood": {"v": 0.3, "a": 0.1},
  "segments": [
    {"text": "Good question.", "v": 0.4, "a": 0.3, "label": "curious", "size": "small"},
    {"text": "I built that in 2023.", "v": 0.6, "a": 0.4, "label": "proud",
     "blend": {"label": "smile", "w": 0.3}}
  ] }
```

`v` and `a` run from −1 to 1. `label`, `blend`, `size` and `gesture` are optional.

Not recommended: NVIDIA Audio2Emotion in the browser (about 310M parameters, licence tied to Audio2Face). The text already says what the emotion is.

---

## How to judge each change

- Every item behind a switch, as `OLD_LOOK` is now; record the same clip on and off.
- Record yourself saying the same three sentences and compare side by side.
- Blind ratings on 7-point scales for believability, warmth and competence, from you and at least two others (the emotion studies used 20 or more viewers).
- Quality tiers decide what runs: items 10 and 23 are high tier only.

## Not verified

- Every number marked (nv).
- Current values in `lib/gaze.js` and `lib/emotion.js` against items 46–58 and 86: not read for this list.
- Whether the tongue shape exists (item 45).
- React Three Fiber 8 and drei 9 with the newest three.js (item 1).
- Licences: LAM weights, MetaPerson personal use, BEAT2, Rokoko.
- Whether serving Mixamo clips in a public GLB counts as redistribution.
- The Ready Player Me shutdown comes from press reports (TechCrunch); no official RPM page was found.

## Sources

**Model and look**
- [TechCrunch: Netflix acquires Ready Player Me](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/)
- [three.js r160 release (AgX)](https://newreleases.io/project/github/mrdoob/three.js/release/r160) · [r153 release (anisotropy)](https://newreleases.io/project/github/mrdoob/three.js/release/r153) · [Migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide)
- [MeshSSSNodeMaterial](https://threejs.org/docs/pages/MeshSSSNodeMaterial.html) · [SubsurfaceScatteringShader](https://threejs.org/docs/pages/module-SubsurfaceScatteringShader.html)
- [Avatar SDK pricing](https://avatarsdk.com/pricing-cloud/) · [LAM](https://github.com/aigc3d/LAM)

**Lip sync**
- [JALI (Edwards et al., SIGGRAPH 2016)](https://www.dgp.toronto.edu/~elf/JALISIG16.pdf)
- [Audio-to-video synchronisation limits](https://en.wikipedia.org/wiki/Audio-to-video_synchronization)
- [Audio output latency (web.dev)](https://web.dev/articles/audio-output-latency)
- [HeadAudio](https://github.com/kyr0/HeadAudio) · [TalkingHead README](https://unpkg.com/@met4citizen/talkinghead@1.7.0/README.md)
- [Audio2Face-3D README](https://raw.githubusercontent.com/NVIDIA/Audio2Face-3D/release/README.md) · [Audio2Face-3D in a browser tab](https://forums.developer.nvidia.com/t/a-digital-human-in-a-browser-tab-streaming-audio2face-3d-onto-whatever-rig-the-visitor-brought/383953)
- [LAM Audio2Expression](https://raw.githubusercontent.com/aigc3d/LAM_Audio2Expression/main/README.md)

**Face, eyes, gaze**
- [Bentivoglio et al. 1997, blink rates](https://pubmed.ncbi.nlm.nih.gov/9399231/) · [Sforza et al. 2008, blink asymmetry](https://pubmed.ncbi.nlm.nih.gov/18565090/)
- [Hömke, Holler & Levinson 2018, listener blinks](https://pmc.ncbi.nlm.nih.gov/articles/PMC6291193/)
- [Evinger et al. 1994, blinks with gaze shifts](https://researchconnect.stonybrook.edu/en/publications/not-looking-while-leaping-the-linkage-of-blinking-and-saccadic-ga/)
- [Stahl 1999, eye-head coordination](https://link.springer.com/doi/10.1007/s002210050715)
- [Rogers et al. 2018, mutual gaze](https://pmc.ncbi.nlm.nih.gov/articles/PMC5844880) · [Koller et al. 2023](https://pmc.ncbi.nlm.nih.gov/articles/PMC10123290/)
- [Oertel et al. 2016, nods and attention](https://www.speech.kth.se/~jocke/publications/2016/OertelLopesYuFunesGustafsonBlackOdobez-ICMI-2016.pdf)

**Actions and body**
- [Gesture–speech timing (Frontiers in Psychology 2024)](https://frontiersin.org/articles/10.3389/fpsyg.2024.1345906/full)
- [Postural sway frequencies](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC4393163/)
- [CCDIKSolver](https://threejs.org/docs/pages/CCDIKSolver.html) · [makeClipAdditive](https://discourse.threejs.org/t/how-to-use-the-makeclipadditive-method/18419)
- [100STYLE](https://www.ianxmason.com/100style/) · [Mixamo licensing FAQ](https://community.adobe.com/questions-696/mixamo-faq-licensing-royalties-ownership-eula-and-tos-589400) · [Rokoko free assets](https://www.rokoko.com/mocap/free-mocap-assets) · [Truebones](https://truebones.gumroad.com/l/vlvPq)
- [BEAT2 / EMAGE paper](https://arxiv.org/html/2401.00374v3) · [EMAGE model](https://huggingface.co/ZeyuLing/Motius-EMAGE-BEAT2)

**Emotions**
- [ALMA (Gebhard 2005)](https://cs.huji.ac.il/course/2005/aisemin/articles2006/docs/pa1a3_29.pdf)
- [Krumhuber et al., smile timing and genuineness](https://users.cs.cf.ac.uk/Dave/Papers/JNB_preprint.pdf) · [Schmidt et al. 2009, smile onset](https://pmc.ncbi.nlm.nih.gov/articles/PMC2843933)
- [Demeure, Niewiadomski & Pelachaud, believability](https://radoslawniewiadomski.github.io/papers/MIT11_demeureetal_draft.pdf)
- [Stamos et al. 2026, emoting avatars and trust](https://research.cbs.dk/en/publications/when-digital-human-avatars-emote-users-pull-back-the-hidden-cost-/)
- [Yin, Han & Zhang 2026, chatbot empathy (press release)](https://www.eurekalert.org/news-releases/1124985)
- [FurChat inline expression tags (Cherakara et al. 2023)](https://arxiv.org/pdf/2308.15214)
- [Audio2Emotion v3.0](https://huggingface.co/nvidia/Audio2Emotion-v3.0) · [Chatterbox Turbo ONNX](https://huggingface.co/ResembleAI/chatterbox-turbo-ONNX)
