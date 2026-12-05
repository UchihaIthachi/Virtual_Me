// Picture quality that adapts to the device (docs/AVATAR-PLAN.md, Phase 6).
// Three steps. The scene starts on the step the device probably handles and
// moves down when the measured frame rate is too low (drei's PerformanceMonitor
// calls decline / incline / fallback from components/Experience.jsx).
//
// What is cut first costs the most and matters least for the face:
//   high    sharp picture (pixel ratio up to 2), mirror floor, shadows
//   medium  pixel ratio up to 1.5, plain floor (the mirror draws the scene twice)
//   low     pixel ratio 1, no cast shadows
// Face textures and face animation are never reduced.
// Pure JavaScript store (no React, no three.js), unit-tested.

export const TIERS = [
  { name: 'low', dpr: 1, mirror: false, shadows: false },
  { name: 'medium', dpr: 1.5, mirror: false, shadows: true },
  { name: 'high', dpr: 2, mirror: true, shadows: true },
]

/** Where to start: phones and small machines on medium, everything else on high. */
export function startTier(caps = {}) {
  if (caps.touch) return 1
  if (typeof caps.memoryGb === 'number' && caps.memoryGb <= 4) return 1
  if (typeof caps.cores === 'number' && caps.cores <= 4) return 1
  return 2
}

export function createQuality(start = 2) {
  let tier = Math.min(2, Math.max(0, start))
  let locked = false // after flipping up and down too often, stay on the lower step
  const top = tier // never go above where this device started
  const listeners = new Set()
  const history = [] // [{ t, tier, why }] for the debug readout and tests
  const set = (next, why) => {
    if (next === tier) return
    tier = next
    history.push({ t: Date.now(), tier: TIERS[tier].name, why })
    if (history.length > 20) history.shift()
    for (const l of listeners) l()
  }
  return {
    get tier() {
      return tier
    },
    get settings() {
      return TIERS[tier]
    },
    get locked() {
      return locked
    },
    history,
    decline: () => set(Math.max(0, tier - 1), 'frame rate too low'),
    incline: () => !locked && set(Math.min(top, tier + 1), 'frame rate has room'),
    fallback: () => {
      locked = true
    },
    subscribe: (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
  }
}
