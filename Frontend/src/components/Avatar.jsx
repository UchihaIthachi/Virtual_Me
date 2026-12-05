import { useAnimations, useGLTF } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { button, useControls } from 'leva'
import React, { useEffect, useMemo, useRef, useState } from 'react'

import * as THREE from 'three'
import { useChat } from '../hooks/useChat'
import { VISEMES, currentViseme, isMuted, isSpeaking } from '../lib/voice'
import { playLaugh } from '../lib/laugh'
import { createNormaliser } from '../lib/avatarEvents'
import { createCompositor } from '../lib/compositor'
import { currentTurn } from '../lib/conversation'
import { GESTURES, talkSway } from '../lib/gestures'
import { breath, createEmotionEngine } from '../lib/emotion'
import { MOUTH, REST, facialExpressions } from '../lib/expressions'
import { LOOKS, SKIN } from '../lib/looks'
import { useGlasses } from './Glasses'



// Draco decoder served from this site (no third-party CDN at runtime)
const DRACO = '/draco/'


let setupMode = false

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
  // every body movement added on top of the clip goes through the compositor:
  // it checks the action list, resolves conflicts and fades cancelled actions out
  const comp = useMemo(() => createCompositor(), [])
  // every message goes through one doorway (lib/avatarEvents.js): old clip names
  // become an emotion + size there; unknown values are dropped
  const events = useMemo(() => createNormaliser(), [])
  const reaction = useRef(null) // the last normalised reaction, for tests and ?debug
  const strength = useRef(1)
  // ?debug in the URL exposes gestures for tuning from the console
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('debug')) {
      window.__vm = { GESTURES, nodes, play: (name) => comp.request(name, { source: 'button' }), reaction: () => reaction.current, notes: events.notes, compositor: comp, state: () => convo.current }
    }
  }, [])
  const talk = useRef(0)
  const thinkTimer = useRef(null)
  const gazeShare = useRef(1)
  // one value for "what is he doing": idle · thinking · speaking (listening comes with Phase 3)
  const convo = useRef('idle')
  // a new turn (the visitor asked again, pressed Stop or a button): whatever was
  // still playing from the old turn fades out quickly
  const turnSeen = useRef(currentTurn())
  const syncTurn = () => {
    if (turnSeen.current === currentTurn()) return
    turnSeen.current = currentTurn()
    comp.interrupt('new turn')
  }

  // each reply sets the mood; speaking itself is handled by lib/voice
  useEffect(() => {
    if (!message) {
      setAnimation('idle')
      strength.current = 1
      setFacialExpression(loading ? 'default' : '')
      return
    }
    syncTurn() // before this message's own gesture is requested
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
      const res = comp.request(ev.gesture, { source: ev.source, scale: ev.gestureScale })
      reaction.current.gesture = res.ok ? res.id : null // what really runs (may be the fallback, or nothing)
      if (ev.laughSound && res.ok) playLaugh({ muted: isMuted() })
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
    if (key && key !== lastPanel.current && !stageFull) comp.request('point', { source: 'avatar' })
    if (!key) comp.cancel('point', 'target-gone') // the panel closed while he was pointing at it
    lastPanel.current = key
  }, [display, stageFull])

  // thinking pose while waiting for the answer
  useEffect(() => {
    if (loading && !message) {
      strength.current = 1
      setFacialExpression('thinking')
      thinkTimer.current = setTimeout(() => comp.request('think', { source: 'avatar' }), 1500) // only if the wait is long
    } else {
      clearTimeout(thinkTimer.current)
      comp.release('think') // finish the pose, don't cut it
      if (!message) setFacialExpression('')
    }
    return () => clearTimeout(thinkTimer.current)
  }, [loading])

  const { animations: rawClips } = useGLTF('/models/animations.glb', DRACO)
  // The clip file has tracks for bones that are not in the rendered skeleton
  // (15 end-bones such as HeadTop_End_end, and the Armature wrapper). They never
  // moved anything and only logged "node not found" errors, so they are left out.
  // Only tracks for Hips and the bones under it are kept. Nothing visible changes.
  const animations = useMemo(
    () =>
      rawClips.map((clip) => {
        const kept = clip.tracks.filter((t) => nodes.Hips.getObjectByName(t.name.slice(0, t.name.lastIndexOf('.'))))
        return kept.length === clip.tracks.length ? clip : new THREE.AnimationClip(clip.name, clip.duration, kept)
      }),
    [rawClips, nodes]
  )

  const group = useRef()
  const { actions, mixer } = useAnimations(animations, group)
  const [animation, setAnimation] = useState(
    animations.find((a) => a.name === 'idle')
      ? 'idle'
      : animations[0].name // Check if Idle animation exists otherwise use first animation
  )

  // Clip changes blend from the current pose. A clip that is still playing (for
  // example idle fading out) is faded back in from where it is, never restarted.
  useEffect(() => {
    const next = actions[animation]
    // nothing playing yet (first load): no fade, or he would blend in from a T-pose
    const secs = mixer.stats.actions.inUse === 0 ? 0 : animation === 'idle' ? 0.5 : 0.25 // into a reaction: quick; back to idle: slower
    if (!next.isRunning() || next.getEffectiveWeight() === 0) next.reset()
    next.setEffectiveTimeScale(1).fadeIn(secs).play()
    return () => next.fadeOut(0.5)
  }, [animation])

  // leaving the page or swapping the model: stop everything, leave no timers or cached actions
  useEffect(() => {
    comp.resume()
    return () => {
      comp.dispose()
      clearTimeout(thinkTimer.current)
      mixer.stopAllAction()
      mixer.uncacheRoot(mixer.getRoot())
    }
  }, [comp, mixer])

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
    // The clip has just set the pose (drei's mixer runs before this). Everything
    // below ADDS to it, in this order, and comp.end() clamps the total per bone.
    if (!setupMode && nodes.Head) {
      const speaking = isSpeaking()
      const st = speaking ? 'speaking' : loading && !message ? 'thinking' : 'idle'
      if (st !== convo.current) {
        comp.log.push({ t: Math.round(performance.now()), id: '*', event: 'state', reason: `${convo.current} → ${st}` })
        convo.current = st
      }
      syncTurn()
      comp.update()
      comp.begin(nodes)

      // 1. gaze: head (and a little of the neck) turns toward the cursor; half as
      //    much while a head gesture runs, so a nod stays readable
      gazeShare.current = THREE.MathUtils.lerp(gazeShare.current, comp.owns('head') ? 0.5 : 1, 0.1)
      const tx = THREE.MathUtils.clamp(state.pointer.x, -1, 1) * 0.45
      const ty = THREE.MathUtils.clamp(-state.pointer.y, -1, 1) * -0.15
      look.current.x = THREE.MathUtils.lerp(look.current.x, tx, 0.08)
      look.current.y = THREE.MathUtils.lerp(look.current.y, ty, 0.08)
      nodes.Head.rotation.y += look.current.x * gazeShare.current
      nodes.Head.rotation.x += look.current.y * gazeShare.current
      if (nodes.Neck) nodes.Neck.rotation.y += look.current.x * 0.35 * gazeShare.current

      // 2. gestures (lib/actions.js), each with its own size and fade
      comp.applyActions(nodes, state.clock.elapsedTime)
      // 3. small natural head movement while talking
      talk.current = THREE.MathUtils.lerp(talk.current, speaking ? 1 : 0, 0.05)
      talkSway(nodes, state.clock.elapsedTime, talk.current)
      // 4. slow breathing
      if (nodes.Spine) nodes.Spine.rotation.x += breath(state.clock.elapsedTime, emo.arousal)
      // 5. keep the total inside each bone's limit
      comp.end(nodes)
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
