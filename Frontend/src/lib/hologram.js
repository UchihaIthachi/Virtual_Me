// The hologram look for the avatar while it stands on the room's projector:
// see-through cyan, lighter at the edges, with scan lines that drift upward.
// It is put on the avatar's own meshes, so the face, the lip sync and the
// gestures keep working. The original materials are kept and
// put back when the visitor steps into the studio.
import * as THREE from 'three'

export function createHologram() {
  const time = { value: 0 } // one clock shared by every piece
  // One material per mesh, so each keeps its own picture: the face, the hair and the
  // clothes stay recognisable under the cyan instead of becoming one flat shape.
  const make = (from) =>
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: time,
        uMap: { value: from?.map || null },
        uHasMap: { value: from?.map ? 1 : 0 },
        uBase: { value: from?.color ? from.color.clone() : new THREE.Color('#9fb4c4') },
      },
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false,
      fog: false,
      vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      #include <morphtarget_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      varying vec2 vUv2;
      void main() {
        vUv2 = uv;
        #include <beginnormal_vertex>
        #include <morphnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <defaultnormal_vertex>
        #include <begin_vertex>
        #include <morphtarget_vertex>
        #include <skinning_vertex>
        #include <project_vertex>
        vN = normalize(transformedNormal);
        vV = normalize(-mvPosition.xyz);
        vY = (modelMatrix * vec4(transformed, 1.0)).y;
      }`,
      fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D uMap;
      uniform float uHasMap;
      uniform vec3 uBase;
      varying vec3 vN;
      varying vec3 vV;
      varying float vY;
      varying vec2 vUv2;
      void main() {
        vec3 own = uBase;
        if (uHasMap > 0.5) own *= texture2D(uMap, vUv2).rgb;
        float lum = pow(dot(own, vec3(0.299, 0.587, 0.114)), 0.6);
        float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
        float scan = 0.5 + 0.5 * sin(vY * 120.0 - uTime * 3.0);
        float band = smoothstep(0.96, 1.0, sin(vY * 3.0 - uTime * 1.3)); // a slow bright band rising
        float flicker = 0.94 + 0.06 * sin(uTime * 31.0) * sin(uTime * 7.3);
        // the cyan base: dark parts deep blue, light parts bright
        vec3 col = mix(vec3(0.01, 0.12, 0.26), vec3(0.22, 0.78, 0.96), lum);
        // the real model, shaded like a solid object, so the face and clothes keep their form
        vec3 n = normalize(vN);
        float shade = 0.5 + 0.5 * max(dot(n, normalize(vec3(0.35, 0.8, 0.5))), 0.0);
        vec3 real = pow(own, vec3(1.0 / 2.2)) * shade;
        // then made of light: half its own colour, half cyan, bright edges, fine moving lines
        col = mix(col * (0.7 + 0.3 * shade), real, 0.45);
        col *= 0.8 + 0.2 * scan; // the lines darken the colour as well as thin it
        col += vec3(0.06, 0.36, 0.5) * rim;
        col = mix(col, vec3(0.80, 0.97, 1.0), clamp(band * 0.55, 0.0, 1.0));
        float a = (0.84 + rim * 0.14) * (0.8 + 0.2 * scan) + band * 0.15;
        gl_FragColor = vec4(col, clamp(a * flicker, 0.0, 0.96));
      }`,
    })
  const kept = new Map() // mesh → its own material
  const mine = new Set()
  return {
    /** Put the hologram on every mesh under `root` that does not have it yet. */
    put(root) {
      root?.traverse((o) => {
        if (!o.isMesh || mine.has(o.material)) return
        const m = make(o.material)
        kept.set(o, o.material)
        mine.add(m)
        o.material = m
      })
    },
    /** Give every mesh its own material back. */
    restore() {
      kept.forEach((mat, mesh) => {
        if (mine.has(mesh.material)) mesh.material = mat
      })
      kept.clear()
      mine.forEach((m) => m.dispose())
      mine.clear()
    },
    tick(t) {
      time.value = t
    },
    dispose() {
      this.restore()
    },
  }
}
