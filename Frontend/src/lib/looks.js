// Outfit and style presets for the avatar. Colors are applied to the model's
// own materials at runtime (no extra downloads). `top` replaces the shirt's
// texture with a plain color, keeping its folds (normal map).
export const LOOKS = [
  { id: 'dev', label: 'Dev', top: '#272c35', bottom: '#5b6b85', hair: '#3a2c25', glasses: true, desc: 'Charcoal crewneck, dark denim' },
  { id: 'midnight', label: 'Midnight', top: '#0f1115', bottom: '#2f3540', hair: '#3a2c25', glasses: true, desc: 'All black' },
  { id: 'navy', label: 'Navy', top: '#1d2b4a', bottom: '#48556b', hair: '#3a2c25', glasses: false, desc: 'Navy knit, slate trousers' },
  { id: 'olive', label: 'Olive', top: '#3b4430', bottom: '#4a4f57', hair: '#3a2c25', glasses: true, desc: 'Olive tee, grey chinos' },
  { id: 'trading', label: 'Floor', top: '#d9dde4', bottom: '#2b3240', hair: '#3a2c25', glasses: true, desc: 'Light shirt, dark trousers' },
]
export const SKIN = '#e9c2a6' // warm tint over the skin texture

// Phase 4 of docs/AVATAR-PLAN.md (eyes, skin, lighting, face lens). Add ?oldlook
// to the address to see the scene as it was before, for a side-by-side check.
export const OLD_LOOK = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('oldlook')
// Material settings judged on before/after stills. Roughness: 0 = mirror, 1 = chalk.
export const SURFACES = {
  eye: { roughness: 0.08, envMapIntensity: 1.5 }, // wet highlight; was 1.0 (fully matte: "dead eyes")
  teeth: { roughness: 0.35, envMapIntensity: 0.8 }, // was 1.0 (chalky)
  skin: { roughness: 0.6, envMapIntensity: 0.4 }, // was 0.7 on the head, 0.55 on the body
  outfit: { envMapIntensity: 0.2 }, // the clothes are marked metallic in the file: full reflections made the collar look like satin
  hair: { roughness: 0.78, envMapIntensity: 0.25 }, // kept matte: glossier hair looked like plastic
}

// Inside of the mouth. Teeth, gums and tongue are one mesh on this model and were
// lit like the face, so an open mouth glowed. Real teeth are ivory, not white,
// and sit in the shadow of the lips: the wider the mouth opens, the more of the
// dark inside shows. `open` is 0 (shut) to 1 (wide). Returns a brightness to
// multiply the teeth colour by. Starting values, to judge on stills.
export const TEETH = '#e9e1d3' // ivory
export const MOUTH_SHADE = { shut: 0.82, wide: 0.5 }
export const mouthShade = (open) => {
  const o = open < 0 ? 0 : open > 1 ? 1 : open
  return MOUTH_SHADE.shut + (MOUTH_SHADE.wide - MOUTH_SHADE.shut) * o
}
