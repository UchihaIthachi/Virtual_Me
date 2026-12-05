# Phase 7: keep this avatar, or replace it?

*Prepared 5 Dec 2026. The decision is yours; nothing is replaced until you choose.*

Phases 1–6 changed how the avatar behaves, looks under light, and runs. This last step asks one question: **does it look enough like you?** Code cannot change the face's shape. Only a different model can.

## How to decide (about 20 minutes)

1. **Photos.** Three photos of yourself: front, three-quarter (head turned about 35°), side. Plain light, neutral face, hair as you usually wear it. Phone camera is fine. Keep them on your computer: they are never uploaded, saved or committed.
2. **Open the likeness page.** `cd ~/personal/Virtual_Me/Frontend && npm run dev`, then open `http://localhost:5173/likeness.html`.
3. **Pick your photos** (in the order front, three-quarter, side). The current model renders beside each one from the same angle, with the same light and a portrait lens. The Overlay slider lays the photo over the render to compare outlines.
4. **Rate** each feature 1–5 per angle: face outline, eye shape and spacing, nose, mouth, hairline, skin tone, proportions, overall.
5. **If you try a candidate** (below), load its GLB as Model B. Turn on **Blind A/B**: the two swap sides at random with names hidden, and you click the one that looks more like the photo. Ask one or two other people to do the blind rounds too.
6. **Copy results** and send them to me.

**Decision rule:** keep the current model if its overall rating is 3 or more, or if a candidate does not win at least 2 of 3 blind rounds per person. Otherwise switch to the candidate that wins.

## The options (checked 5 Dec 2026)

| Option | Looks like you? | Cost | Work to switch | Licence for a personal portfolio |
|---|---|---|---|---|
| **A. Keep the current model** (with Phases 1–6) | No: a generic Ready Player Me face. Ready Player Me closed in January 2026, so it cannot be re-made | Free | None | Existing file |
| **B. MetaPerson Creator** (Avatar SDK), from one selfie | Best chance of a likeness | First avatar and export free; more avatars cost credits | Medium: new bone and face-shape names to map, retest everything | **Unclear.** Their page says commercial integration needs a paid plan and says nothing about personal use; read their terms before using it publicly |
| **C. MPFB2** (MakeHuman in Blender, latest release 22 Jul 2026) | Only as close as you can sculpt by hand | Free, assets CC0 | High: Blender work, retarget the clips | Cleanest (CC0 assets, GPL tool) |
| **D. Avaturn**, from a photo | Good | Free for testing; PRO $800 a month for production | Medium | **Unclear:** production use needs PRO |
| **E. LAM head** (the Stage 4 face lab) | Photo-like face, head only | Free | Already prototyped; would be a separate "face to face" view | Non-commercial only |

**My recommendation:** do steps 1–4 with the current model first. If the overall rating is 3 or more, stop: the remaining work is behaviour, not shape. If it is lower, try **one MetaPerson export** (free) and run the blind rounds. Before putting a MetaPerson model on the public site, read their terms or ask Avatar SDK whether a personal, non-commercial portfolio is allowed.

## What a switch would involve (if you choose B, C or D)

- Map the new model's bone names to the ones the code uses (Head, Neck, Spine, arms) and its face-shape names to ARKit + viseme names; the action list, compositor, gaze and lip sync then work unchanged.
- Retarget or re-download the animation clips for the new skeleton.
- Re-run the baseline recorder (`npm run baseline`) and the full test suite; compare before/after.
- Add the model and its licence to `docs/REGISTER.md`.

## Sources

- [MetaPerson Creator](https://avatarsdk.com/metaperson-creator/) (free first avatar and export; commercial integration needs Pro or Enterprise)
- [MPFB 2.0.17 release notes](https://static.makehumancommunity.org/mpfb/releases/release_2017.html) (released 2026-07-22)
- [Avaturn overview](https://similarlabs.com/p/avaturn) (52 ARKit blendshapes; PRO $800/month for production; current status not confirmed by Avaturn itself)
