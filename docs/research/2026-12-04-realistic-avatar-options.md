# Research: making Virtual Me look and talk like a real person (Dec 2026)

*Notes that back the "2027 upgrade" section in [../ROADMAP.md](../ROADMAP.md). Checked 2–4 Dec 2026.*

## The question
The viral "real-time talking, laughing avatar" demos look like a real person. Our avatar (`me.glb`, visemes + expressions) looks like a good game character. What would it take to get closer to real, staying open source and cheap?

## Three levels of realism

| Level | Looks like | Runs where | Examples |
|---|---|---|---|
| 3D game-style avatar | Game character | Browser, free | Our `me.glb`, MetaPerson, Avaturn, TalkingHead (met4citizen) |
| Gaussian "photo head" | Close to a real photo, animated | Browser (WebGL) | LAM (Large Avatar Model) |
| AI video avatar | Real video | GPU server, streamed | MuseTalk, LiveTalking, Ditto, SoulX-FlashHead |

## 1. LAM: one-shot Gaussian head avatar (the new option)
- Builds an animatable 3D Gaussian head from **one photo**. Code is Apache-2.0; **model weights have a separate LICENSE_WEIGHT file**: read it before using the result on a public site.
- A WebGL renderer (LAM_WebRender) exists; the repo lists 110+ fps animating and rendering on a Xiaomi 14 phone. No published desktop-browser numbers.
- Building the head needs a CUDA GPU (one-time: Colab or a rented GPU). The result is exported for OpenAvatarChat (zip); we'd need to load it in our own page.
- **LAM Audio2Expression** drives the face from speech audio (Apache-2.0, streaming script included), but it needs **Python 3.10 + CUDA**; no browser/ONNX path is documented. Live audio-driven faces would need a GPU server. Its output is ARKit-style blendshapes adapted to FLAME, so mapping our own visemes/expressions to blendshapes in the browser may be an alternative (unverified). ([LAM_Audio2Expression](https://github.com/aigc3d/LAM_Audio2Expression))
- **FLAME licence:** LAM builds on the FLAME head model. FLAME 2023 Open is CC BY 4.0 (commercial use OK with credit); the other FLAME versions are academic, non-commercial only. Check which version LAM's weights depend on before a public release. ([FLAME model licence](https://flame.is.tue.mpg.de/modellicense.html))
- The WebGL renderer running in a browser does **not** mean the whole pipeline does: reconstruction and Audio2Expression are GPU/Python.
- **Head only**: no body, no hand gestures.
- Sources: [LAM GitHub](https://github.com/aigc3d/LAM), [paper](https://arxiv.org/abs/2502.17796v2), [project page](https://aigc3d.github.io/projects/LAM)

## 2. AI video avatars (photo-real, server GPU)
- MuseTalk, LiveTalking, Ditto and SoulX-FlashHead animate a photo or video of a person in real time, but need a GPU running while someone talks (paid per GPU minute), add latency, and can't run on Netlify.
- Sources: [MuseTalk](https://arxiv.org/html/2410.10122v3), [LiveTalking](https://gitee.com/lipku/LiveTalking), [SoulX-FlashHead](https://arxiv.org/html/2602.07449)

## 3. TalkingHead (met4citizen)
- three.js class with lip-sync, moods, emoji faces, gestures and a streaming audio API (`streamStart` / `streamAudio` / `streamInterrupt`). Avatar-only mode fits an existing scene.
- **For us:** we already have our own avatar runtime, so we don't switch. Borrow its streaming/interrupt design.
- Source: [TalkingHead README](https://unpkg.com/@met4citizen/talkinghead@1.7.0/README.md)

## 4. Paid hosted avatars
- HeyGen / Tavus / Simli: real video, fast to integrate, monthly subscription, not ours. Not chosen.

## Findings that change the plan
- Kokoro can't laugh: real laughs need **recorded laugh clips** played with a laugh face + gesture.
- The "live" feel comes mostly from **speaking sentence by sentence** while the answer streams, and from **letting the visitor interrupt** (barge-in).
- A realistic face should carry a clear **"AI avatar of Harshana"** label.
