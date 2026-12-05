import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { button, useControls } from 'leva'
import React, { useEffect, useMemo, useRef, useState } from 'react'

import * as THREE from 'three'
import { useChat } from '../hooks/useChat'
import { VISEMES, currentViseme, isMuted, isSpeaking } from '../lib/voice'
import { playLaugh } from '../lib/laugh'
import { createNormaliser } from '../lib/avatarEvents'
import { GESTURES, talkSway } from '../lib/gestures'
import { breath, createEmotionEngine } from '../lib/emotion'
import { MOUTH, REST, facialExpressions } from '../lib/expressions'
import { LOOKS, SKIN } from '../lib/looks'
import { useGlasses } from './Glasses'



// Draco decoder served from this site (no third-party CDN at runtime)
const DRACO = '/draco/'


let setupMode = false
// bones a code gesture may touch (used to play a gesture at reduced size)
const SCALED = ['Head', 'Spine', 'Spine1', 'Spine2', 'LeftShoulder', 'RightShoulder', 'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm']
const before = SCALED.map(() => new THREE.Euler())

export function Avatar({ model = '/models/me.glb', ...props }) {
  // the persona's model (see lib/persona.js); same rig for every persona
  const { nodes, materials, scene } = useGLTF(model, DRACO)
  const MORPH_KEYS = useMemo(() => Object.keys(nodes.EyeLeft.morphTargetDictionary).concat(Object.keys(nodes.Wolf3D_Head.morphTargetDictionary)).filter((k, i, a) => a.indexOf(k) === i), [nodes])

  const { message, loading, poke, look: lookId, glasses, display, stageFull } = useChat()
  const look = useRef({ x: 0, y: 0 })

  // outfit / style: recolor the model's own materials (keeps folds and shading)
  const originals = useMemo(() => ({ top: materials.Wolf3D_Outfit_Top.map }), [materials])
  useEffect(() => {
    const L = LOOKS.find((x) => x.id === lookId) || LOOKS[0]
    const top = materials.Wolf3D_Outfit_Top
    top.map = null // plain color instead of the printed texture
    top.color.set(L.top)
    top.roughness = 0.85
    top.needsUpdate = true
    materials.Wolf3D_Outfit_Bottom.color.set(L.bottom)
    materials.Wolf3D_Hair.color.set(L.hair)
    materials.Wolf3D_Skin.color.set(SKIN)
    materials.Wolf3D_Body.color.set(SKIN)
    return undefined
  }, [lookId, materials, originals])
  const lookDef = LOOKS.find((x) => x.id === lookId) || LOOKS[0]
  useGlasses(nodes, glasses)
  const gesture = useRef(null) // { name, start, scale }
  // every message goes through one doorway (lib/avatarEvents.js): old clip names
  // become an emotion + size there; unknown values are dropped
  const events = useMemo(() => createNormaliser(), [])
  const reaction = useRef(null) // the last normalised reaction, for tests and ?debug
  const strength = useRef(1)
  // ?debug in the URL exposes gestures for tuning from the console
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('debug')) {
      window.__vm = { GESTURES, nodes, play: (name) => (gesture.current = { name, start: performance.now() }), reaction: () => reaction.current, notes: events.notes }
    }
  }, [])
  const talk = useRef(0)

  // each reply sets the mood; speaking itself is handled by lib/voice
  useEffect(() => {
    if (!message) {
      setAnimation('idle')
      strength.current = 1
      setFacialExpression(loading ? 'default' : '')
      return
    }
    const ev = events.normalise(message)
    reaction.current = { ...ev, clipPlaying: ev.clip && animations.find((a) => a.name === ev.clip) ? ev.clip : 'idle' }
    // a full-body clip only for button easter eggs; emotions never force one
    setAnimation(reaction.current.clipPlaying)
    strength.current = ev.strength
    setFacialExpression(ev.emotion)
    emo.set(ev.emotion, ev.strength) // same emotion again at a new size
    // streamed answers arrive sentence by sentence: only a sentence WITH a gesture
    // starts a new one, so the first sentence's gesture isn't cut off by the second
    if (ev.gesture) {
      gesture.current = { name: ev.gesture, start: performance.now(), scale: ev.gestureScale }
      if (ev.laughSound) playLaugh({ muted: isMuted() })
    }
    // a new sentence: eyebrows lift a little and the eyes come back to the viewer
    emo.browFlash()
    emo.lookAtViewer()
    if (ev.wink) {
      setWinkLeft(true)
      setTimeout(() => setWinkLeft(false), 450)
    }
  }, [message])

  // a new panel on the stage: look and gesture toward it (not in the bubble view)
  const lastPanel = useRef(null)
  useEffect(() => {
    const key = display ? `${display.type}:${display.title}` : null
    if (key && key !== lastPanel.current && !stageFull) gesture.current = { name: 'point', start: performance.now() }
    lastPanel.current = key
  }, [display, stageFull])

  // thinking pose while waiting for the answer
  useEffect(() => {
    if (loading && !message) {
      strength.current = 1
      setFacialExpression('thinking')
      gesture.current = { name: 'think', start: performance.now() }
    } else if (!message && gesture.current?.name === 'think') {
      gesture.current = null
      setFacialExpression('')
    }
  }, [loading])

  const { animations } = useGLTF('/models/animations.glb', DRACO)

  const group = useRef()
  const { actions, mixer } = useAnimations(animations, group)
  const [animation, setAnimation] = useState(
    animations.find((a) => a.name === 'idle')
      ? 'idle'
      : animations[0].name // Check if Idle animation exists otherwise use first animation
  )

  useEffect(() => {
    actions[animation]
      .reset()
      .fadeIn(mixer.stats.actions.inUse === 0 ? 0 : 0.5)
      .play()
    return () => actions[animation].fadeOut(0.5)
  }, [animation])

  const [blink, setBlink] = useState(false)
  const [winkLeft, setWinkLeft] = useState(false)
  const [winkRight, setWinkRight] = useState(false)
  const [facialExpression, setFacialExpression] = useState('')
  // blended expressions, micro-expressions and eye movement (lib/emotion.js)
  const emo = useMemo(() => createEmotionEngine(facialExpressions, REST), [])
  useEffect(() => emo.set(facialExpression, strength.current), [facialExpression, emo])
  const wasSpeaking = useRef(false)

  // every mesh with morph targets, found once (not on every frame)
  const morphMeshes = useMemo(() => {
    const list = []
    scene.traverse((child) => {
      if (child.isSkinnedMesh && child.morphTargetDictionary) list.push(child)
    })
    return list
  }, [scene])

  // used by the (hidden) setup panel only
  const lerpMorphTarget = (target, value, speed = 0.1) => {
    morphMeshes.forEach((child) => {
      const index = child.morphTargetDictionary[target]
      if (index === undefined) return
      child.morphTargetInfluences[index] = THREE.MathUtils.lerp(child.morphTargetInfluences[index], value, speed)
    })
  }

  // ease one morph toward its target, at the same speed on any frame rate
  const dampMorph = (key, target, lambda, delta) => {
    for (const child of morphMeshes) {
      const index = child.morphTargetDictionary[key]
      if (index === undefined) continue
      const cur = child.morphTargetInfluences[index]
      child.morphTargetInfluences[index] = THREE.MathUtils.damp(cur, target, lambda, delta)
    }
  }

  useFrame((state, delta) => {
    // head (and a little of the neck) turns toward the cursor, on top of the animation
    if (!setupMode && nodes.Head) {
      const tx = THREE.MathUtils.clamp(state.pointer.x, -1, 1) * 0.45
      const ty = THREE.MathUtils.clamp(-state.pointer.y, -1, 1) * -0.15
      look.current.x = THREE.MathUtils.lerp(look.current.x, tx, 0.08)
      look.current.y = THREE.MathUtils.lerp(look.current.y, ty, 0.08)
      nodes.Head.rotation.y += look.current.x
      nodes.Head.rotation.x += look.current.y
      if (nodes.Neck) nodes.Neck.rotation.y += look.current.x * 0.35

      // gesture on top
      const g = gesture.current
      if (g) {
        const def = GESTURES[g.name]
        const secs = (performance.now() - g.start) / 1000
        let p = secs / def.dur
        if (def.loop && p > 0.5) p = 0.5 // hold the middle while it's needed
        if (p >= 1) gesture.current = null
        else if (g.scale != null && g.scale !== 1) {
          // quieter version: apply it, then keep only `scale` of what it added
          for (let i = 0; i < SCALED.length; i++) if (nodes[SCALED[i]]) before[i].copy(nodes[SCALED[i]].rotation)
          def.apply(nodes, p, state.clock.elapsedTime)
          for (let i = 0; i < SCALED.length; i++) {
            const r = nodes[SCALED[i]]?.rotation
            if (!r) continue
            r.x = before[i].x + (r.x - before[i].x) * g.scale
            r.y = before[i].y + (r.y - before[i].y) * g.scale
            r.z = before[i].z + (r.z - before[i].z) * g.scale
          }
        } else def.apply(nodes, p, state.clock.elapsedTime)
      }
      // small natural head movement while talking
      talk.current = THREE.MathUtils.lerp(talk.current, isSpeaking() ? 1 : 0, 0.05)
      talkSway(nodes, state.clock.elapsedTime, talk.current)
      // slow breathing (Spine is animated by every clip, so the offset never builds up)
      if (nodes.Spine) nodes.Spine.rotation.x += breath(state.clock.elapsedTime, emo.arousal)
    }

    if (setupMode) return

    // One pass over all morph targets: expression + lip sync + blinks, each
    // eased toward its target so faces blend instead of snapping.
    const dt = Math.min(delta, 0.05)
    const speaking = isSpeaking()
    if (wasSpeaking.current && !speaking) emo.halfSmile() // a small smile when a sentence ends
    wasSpeaking.current = speaking
    emo.update(dt, speaking)
    const viseme = currentViseme()
    for (const key of MORPH_KEYS) {
      if (key === 'eyeBlinkLeft' || key === 'eyeBlinkRight') continue
      if (key.startsWith('viseme_')) {
        // lips: the current mouth shape at 70%, the rest relax
        dampMorph(key, key === viseme ? 0.7 : 0, key === viseme ? 22 : 14, dt)
        continue
      }
      let target = emo.value(key)
      // while talking, the lips belong to the voice: soften the expression's mouth
      if (speaking && MOUTH.test(key)) target *= 0.35
      dampMorph(key, target, 5, dt)
    }
    dampMorph('eyeBlinkLeft', blink || winkLeft ? 1 : 0, 28, dt)
    dampMorph('eyeBlinkRight', blink || winkRight ? 1 : 0, 28, dt)
  })

  useControls('FacialExpressions', {
    winkLeft: button(() => {
      setWinkLeft(true)
      setTimeout(() => setWinkLeft(false), 300)
    }),
    winkRight: button(() => {
      setWinkRight(true)
      setTimeout(() => setWinkRight(false), 300)
    }),
    animation: {
      value: animation,
      options: animations.map((a) => a.name),
      onChange: (value) => setAnimation(value),
    },
    facialExpression: {
      options: Object.keys(facialExpressions),
      onChange: (value) => setFacialExpression(value),
    },
    enableSetupMode: button(() => {
      setupMode = true
    }),
    disableSetupMode: button(() => {
      setupMode = false
    }),
    logMorphTargetValues: button(() => {
      const emotionValues = {}
      Object.keys(nodes.EyeLeft.morphTargetDictionary).forEach(
        (key) => {
          if (key === 'eyeBlinkLeft' || key === 'eyeBlinkRight') {
            return // eyes wink/blink are handled separately
          }
          const value =
            nodes.EyeLeft.morphTargetInfluences[
              nodes.EyeLeft.morphTargetDictionary[key]
            ]
          if (value > 0.01) {
            emotionValues[key] = value
          }
        }
      )
      console.log(JSON.stringify(emotionValues, null, 2))
    }),
  })

  const [, set] = useControls('MorphTarget', () =>
    Object.assign(
      {},
      ...Object.keys(nodes.EyeLeft.morphTargetDictionary).map(
        (key) => {
          return {
            [key]: {
              label: key,
              value: 0,
              min: nodes.EyeLeft.morphTargetInfluences[
                nodes.EyeLeft.morphTargetDictionary[key]
              ],
              max: 1,
              onChange: (val) => {
                if (setupMode) {
                  lerpMorphTarget(key, val, 1)
                }
              },
            },
          }
        }
      )
    )
  )

  useEffect(() => {
    let blinkTimeout
    const nextBlink = () => {
      blinkTimeout = setTimeout(() => {
        setBlink(true)
        setTimeout(() => {
          setBlink(false)
          nextBlink()
        }, 200)
      }, emo.blinkDelay()) // calmer face blinks less, an excited one more
    }
    nextBlink()
    return () => clearTimeout(blinkTimeout)
  }, [])

  return (
    <group
      {...props}
      dispose={null}
      ref={group}
      onClick={(e) => {
        e.stopPropagation()
        poke()
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    >
      <primitive object={nodes.Hips} />
      <skinnedMesh
        name='EyeLeft'
        geometry={nodes.EyeLeft.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeLeft.skeleton}
        morphTargetDictionary={nodes.EyeLeft.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeLeft.morphTargetInfluences}
      />
      <skinnedMesh
        name='EyeRight'
        geometry={nodes.EyeRight.geometry}
        material={materials.Wolf3D_Eye}
        skeleton={nodes.EyeRight.skeleton}
        morphTargetDictionary={nodes.EyeRight.morphTargetDictionary}
        morphTargetInfluences={nodes.EyeRight.morphTargetInfluences}
      />
      <skinnedMesh
        name='Wolf3D_Head'
        geometry={nodes.Wolf3D_Head.geometry}
        material={materials.Wolf3D_Skin}
        skeleton={nodes.Wolf3D_Head.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Head.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Head.morphTargetInfluences
        }
      />
      <skinnedMesh
        name='Wolf3D_Teeth'
        geometry={nodes.Wolf3D_Teeth.geometry}
        material={materials.Wolf3D_Teeth}
        skeleton={nodes.Wolf3D_Teeth.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Teeth.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Teeth.morphTargetInfluences
        }
      />
      <skinnedMesh
        geometry={nodes.Wolf3D_Hair.geometry}
        material={materials.Wolf3D_Hair}
        skeleton={nodes.Wolf3D_Hair.skeleton}
      />
      <skinnedMesh
        name='Wolf3D_Outfit_Top'
        geometry={nodes.Wolf3D_Outfit_Top.geometry}
        material={materials.Wolf3D_Outfit_Top}
        skeleton={nodes.Wolf3D_Outfit_Top.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Outfit_Top.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Outfit_Top.morphTargetInfluences
        }
      />
      <skinnedMesh
        name='Wolf3D_Outfit_Bottom'
        geometry={nodes.Wolf3D_Outfit_Bottom.geometry}
        material={materials.Wolf3D_Outfit_Bottom}
        skeleton={nodes.Wolf3D_Outfit_Bottom.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Outfit_Bottom.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Outfit_Bottom.morphTargetInfluences
        }
      />
      <skinnedMesh
        name='Wolf3D_Outfit_Footwear'
        geometry={nodes.Wolf3D_Outfit_Footwear.geometry}
        material={materials.Wolf3D_Outfit_Footwear}
        skeleton={nodes.Wolf3D_Outfit_Footwear.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Outfit_Footwear.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Outfit_Footwear.morphTargetInfluences
        }
      />
      <skinnedMesh
        name='Wolf3D_Body'
        geometry={nodes.Wolf3D_Body.geometry}
        material={materials.Wolf3D_Body}
        skeleton={nodes.Wolf3D_Body.skeleton}
        morphTargetDictionary={
          nodes.Wolf3D_Body.morphTargetDictionary
        }
        morphTargetInfluences={
          nodes.Wolf3D_Body.morphTargetInfluences
        }
      />
    </group>
  )
}

useGLTF.preload('/models/me.glb', DRACO)
useGLTF.preload('/models/animations.glb', DRACO)
