// Stage 4 face experiment: turns what the 3D avatar already has (emotion engine,
// current viseme, blinks) into one frame of the 52 ARKit blendshapes, which is
// what a LAM Gaussian head takes. Pure: no three.js, no DOM, unit-tested.

import { createEmotionEngine } from './emotion.js'
import { MOUTH, REST, facialExpressions } from './expressions.js'

export const ARKIT = [
  'browDownLeft', 'browDownRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight',
  'cheekPuff', 'cheekSquintLeft', 'cheekSquintRight', 'eyeBlinkLeft', 'eyeBlinkRight',
  'eyeLookDownLeft', 'eyeLookDownRight', 'eyeLookInLeft', 'eyeLookInRight', 'eyeLookOutLeft',
  'eyeLookOutRight', 'eyeLookUpLeft', 'eyeLookUpRight', 'eyeSquintLeft', 'eyeSquintRight',
  'eyeWideLeft', 'eyeWideRight', 'jawForward', 'jawLeft', 'jawOpen', 'jawRight',
  'mouthClose', 'mouthDimpleLeft', 'mouthDimpleRight', 'mouthFrownLeft', 'mouthFrownRight',
  'mouthFunnel', 'mouthLeft', 'mouthLowerDownLeft', 'mouthLowerDownRight', 'mouthPressLeft',
  'mouthPressRight', 'mouthPucker', 'mouthRight', 'mouthRollLower', 'mouthRollUpper',
  'mouthShrugLower', 'mouthShrugUpper', 'mouthSmileLeft', 'mouthSmileRight', 'mouthStretchLeft',
  'mouthStretchRight', 'mouthUpperUpLeft', 'mouthUpperUpRight', 'noseSneerLeft', 'noseSneerRight',
  'tongueOut',
]

const both = (name, v) => ({ [`${name}Left`]: v, [`${name}Right`]: v })

// The 15 Oculus visemes (what Kokoro and the Web Speech guesser give us) as ARKit
// mouth shapes. Hand-tuned starting values; check them on a real head.
export const VISEME_TO_ARKIT = {
  viseme_sil: {},
  viseme_PP: { mouthClose: 0.45, ...both('mouthPress', 0.5) },
  viseme_FF: { jawOpen: 0.08, mouthRollLower: 0.45, ...both('mouthUpperUp', 0.2) },
  viseme_TH: { jawOpen: 0.15, tongueOut: 0.3 },
  viseme_DD: { jawOpen: 0.2, ...both('mouthStretch', 0.1) },
  viseme_kk: { jawOpen: 0.25, ...both('mouthStretch', 0.15) },
  viseme_CH: { jawOpen: 0.15, mouthFunnel: 0.4, mouthPucker: 0.2 },
  viseme_SS: { jawOpen: 0.08, ...both('mouthStretch', 0.3), ...both('mouthSmile', 0.1) },
  viseme_nn: { jawOpen: 0.15, mouthClose: 0.1 },
  viseme_RR: { jawOpen: 0.15, mouthPucker: 0.3, mouthFunnel: 0.2 },
  viseme_aa: { jawOpen: 0.6, ...both('mouthLowerDown', 0.3) },
  viseme_E: { jawOpen: 0.35, ...both('mouthStretch', 0.3), ...both('mouthSmile', 0.15) },
  viseme_I: { jawOpen: 0.25, ...both('mouthSmile', 0.3), ...both('mouthStretch', 0.2) },
  viseme_O: { jawOpen: 0.45, mouthFunnel: 0.5, mouthPucker: 0.2 },
  viseme_U: { jawOpen: 0.2, mouthPucker: 0.6, mouthFunnel: 0.3 },
}

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x)
const damp = (cur, target, rate, dt) => cur + (target - cur) * (1 - Math.exp(-rate * dt))

/**
 * createArkitFace() → { set(expression), update(dt, {speaking, viseme}) → frame, emo }
 * frame: { jawOpen: 0.4, … } with all 52 keys, values 0..1.
 */
export function createArkitFace({ rand = Math.random, lipGain = 1 } = {}) {
  const emo = createEmotionEngine(facialExpressions, REST, rand)
  const cur = Object.fromEntries(ARKIT.map((k) => [k, 0]))
  let blinkIn = 2 + rand() * 3
  let blinkT = -1

  function update(dt, { speaking = false, viseme = null } = {}) {
    dt = Math.min(dt, 0.05)
    emo.update(dt, speaking)
    const lips = (speaking && VISEME_TO_ARKIT[viseme]) || null
    // blinks: every 2–5 s, 0.15 s long
    blinkIn -= dt
    if (blinkIn <= 0 && blinkT < 0) {
      blinkT = 0
      blinkIn = 2 + rand() * 3
    }
    let blink = 0
    if (blinkT >= 0) {
      blinkT += dt
      blink = blinkT < 0.15 ? 1 : 0
      if (blinkT >= 0.15) blinkT = -1
    }
    for (const k of ARKIT) {
      let target = emo.value(k)
      // while talking, the lips belong to the voice: soften the expression's mouth
      if (lips && MOUTH.test(k)) target = target * 0.35 + (lips[k] || 0) * lipGain
      if (k === 'eyeBlinkLeft' || k === 'eyeBlinkRight') target = Math.max(target, blink)
      const rate = k.startsWith('eyeBlink') ? 28 : lips && MOUTH.test(k) ? 22 : 6
      cur[k] = clamp01(damp(cur[k], target, rate, dt))
    }
    return cur
  }

  return { set: (name) => emo.set(name), update, emo }
}
