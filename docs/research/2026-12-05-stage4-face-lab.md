# Stage 4 face experiment: first findings (5 Dec 2026)

Goal of Stage 4 (from the roadmap): find out whether a photo-real LAM head can replace the 3D face in a "Face to face" view, for free, in the browser, driven by our own voice. Four gates: (a) build the head from a photo, (b) drive it in the browser from our visemes and expressions, (c) FPS and memory, (d) licence OK for a public site.

## Result so far

| Gate | Status | What we found |
|---|---|---|
| (d) Licence | ⚠️ Pass only if the site stays non-commercial | LAM code Apache-2.0. **LAM weights CC-BY-NC-4.0** (`LICENSE_WEIGHT` in aigc3d/LAM; the Hugging Face model card still states nothing, an open question there has no answer). The model loads `flame2023.pkl`; whether that is FLAME 2023 *Open* (CC BY 4.0) or the non-commercial FLAME 2023 is not stated. Renderers are MIT. So: OK for a personal, ad-free, non-commercial portfolio; not OK for anything paid. Recheck before shipping. |
| (b) Drive it in the browser | ✅ Works | `@myned-ai/gsplat-flame-avatar-renderer` 1.4.0 (MIT) takes the 52 ARKit blendshapes from a callback every frame. Our expressions were already ARKit names; only the 15 Oculus visemes needed a map (`lib/arkitFace.js`). In the face lab, the sample head's mouth clearly follows PP / aa / O / U, it smiles, blinks and its idle/speaking body clips play. **No Audio2Expression, no GPU server**: tier 1 of the plan (visemes + emotion engine → ARKit) is enough to start. |
| (c) FPS and memory | ❓ Needs your laptop and phone | In the cloud test browser (software WebGL, no GPU) it loads in 1.7–4.7 s and runs at 5–8 fps, which says nothing about real hardware. LAM reports 110+ fps on a Xiaomi 14 (their number). Measure with `npm run face-lab` on the laptop and a phone: the page shows fps, minimum fps, load time and JS memory. Gate: ≥ 45 fps desktop, 24–30 fps mid phone. |
| (a) Head from a photo | ⏳ Not done | Two ways: LAM's **ModelScope demo** can export the ZIP for chat directly (no GPU on our side, but the photo is uploaded to their service), or the local install (Linux/Windows + NVIDIA CUDA GPU, plus Blender and the FBX SDK for the export). A Mac can't run it locally. The sample head is 4.1 MB, so the ≤ 25 MB gate looks easy. |

## three.js

The renderer says `three >= 0.150` but really needs a newer three (it imports `RGBIntegerFormat`, missing in 0.153). Instead of upgrading the whole site (R3F 8 / drei 9 stay on 0.153), the face lab uses a **second copy, `three-lab` = three 0.173.0**, through its own Vite config. If the face ships, the "Face to face" view can load that copy lazily: it has its own canvas anyway (never both heads at once). Cost: a second three in a lazy chunk, only for visitors who open that view. That removes the "three upgrade in hops" prerequisite.

## How to try it

```
cd Frontend
npm run face-lab:sample   # downloads the 4.1 MB CC-BY-NC sample head (git-ignored)
npm run face-lab          # opens /face-lab.html
```

**Any face:** make a head from a photo in LAM's online demo (Hugging Face `3DAIGC/LAM` or ModelScope), download its ZIP, then use "Or any LAM head" (or drop the ZIP on the head). The lab rebuilds the ZIP into the folder the renderer wants. The Hugging Face demo's `h5_render_data.zip` has no `animation.glb` (body clips), so the lab borrows the sample's; the ZIP never leaves the browser. Use only your own face, or one you have permission to use; LAM output is non-commercial.

Load sample head → Speak (browser voice; turn on natural voice in the main app first for Kokoro) · expression buttons · Mouth test (steps through every mouth shape) · live blendshape list.

## Next

1. Measure (c) on the laptop and a phone (with Kokoro loaded too: memory of both).
2. Decide on (a): ModelScope upload of your photo, or skip the realistic head.
3. Only if (a)–(d) pass: a "Face to face" view in the app (lazy, desktop first, AI label), never mounted with `me.glb` at the same time.

Sources: aigc3d/LAM (code, LICENSE_WEIGHT, README), aigc3d/LAM_WebRender (MIT, sample head), Hugging Face 3DAIGC/LAM-20K discussion #2 (licence question, unanswered), npm @myned-ai/gsplat-flame-avatar-renderer 1.4.0.
