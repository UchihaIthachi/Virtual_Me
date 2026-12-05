import {
  CameraControls,
  ContactShadows,
  Environment,
  Grid,
  Lightformer,
  PerformanceMonitor,
  MeshReflectorMaterial,
  Sparkles,
  useGLTF,
} from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { currentViseme, isSpeaking } from "../lib/voice";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useChat } from "../hooks/useChat";
import { detectCapabilities } from "../lib/capabilities";
import { OLD_LOOK } from "../lib/looks";
import { createQuality, startTier } from "../lib/quality";
import { Avatar } from "./Avatar";
import { Holo } from "./Holo";



// Glowing stage under the avatar: rings pulse with the voice, spin while thinking.
const Stage = () => {
  const { loading, message } = useChat();
  const inner = useRef();
  const outer = useRef();
  const glow = useRef();
  const level = useRef(0);
  useFrame((state, delta) => {
    const v = currentViseme();
    const target = isSpeaking() ? (v && v !== "viseme_sil" ? 1 : 0.35) : loading ? 0.5 : 0;
    level.current = THREE.MathUtils.lerp(level.current, target, 0.15);
    const t = state.clock.elapsedTime;
    const l = level.current;
    if (inner.current) {
      inner.current.scale.setScalar(1 + l * 0.12 + Math.sin(t * 2) * 0.01);
      inner.current.material.opacity = 0.35 + l * 0.5;
      inner.current.rotation.z += delta * (loading ? 2.4 : 0.25);
    }
    if (outer.current) {
      outer.current.scale.setScalar(1.25 + l * 0.25 + Math.sin(t * 1.3) * 0.02);
      outer.current.material.opacity = 0.12 + l * 0.35;
      outer.current.rotation.z -= delta * (loading ? 1.2 : 0.12);
    }
    if (glow.current) glow.current.material.opacity = 0.18 + l * 0.3;
  });
  const color = message?.facialExpression === "sad" ? "#94a3b8" : ["smile", "laugh", "proud"].includes(message?.facialExpression) ? "#34d399" : "#e2e8f0";
  return (
    <group rotation-x={-Math.PI / 2} position-y={0.005}>
      <mesh ref={glow}>
        <circleGeometry args={[0.75, 64]} />
        <meshBasicMaterial color={color} transparent opacity={0.2} depthWrite={false} />
      </mesh>
      <mesh ref={inner}>
        <ringGeometry args={[0.62, 0.66, 96, 1, 0, Math.PI * 1.6]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={outer}>
        <ringGeometry args={[0.7, 0.71, 96]} />
        <meshBasicMaterial color="#f8fafc" transparent opacity={0.12} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
};

// Soft light halo behind the avatar (a big glowing card, not affected by fog)
const Halo = () => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const x = c.getContext("2d");
    const g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(226,232,240,0.38)");
    g.addColorStop(0.35, "rgba(203,213,225,0.12)");
    g.addColorStop(0.7, "rgba(16,185,129,0.05)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const ref = useRef();
  useFrame((st) => {
    if (ref.current) ref.current.material.opacity = 0.85 + Math.sin(st.clock.elapsedTime * 0.6) * 0.12;
  });
  return (
    <mesh ref={ref} position={[0, 1.7, -3.2]}>
      <planeGeometry args={[9, 7]} />
      <meshBasicMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} fog={false} toneMapped={false} />
    </mesh>
  );
};

// One quality setting for the whole scene (lib/quality.js): starts from what the
// device probably handles and steps down if the frame rate is too low.
const quality = createQuality(startTier(detectCapabilities()));
const useQuality = () => {
  useSyncExternalStore(quality.subscribe, () => quality.tier);
  return quality.settings;
};

// Dark mirror floor: the avatar and screens reflect softly, fading into fog.
// The mirror draws the scene a second time, so it is the first thing to go on
// slower devices: they get a plain dark floor.
const Floor = () => {
  const small = useThree((st) => st.size.width < 700);
  const q = useQuality();
  if (!q.mirror)
    return (
      <mesh rotation-x={-Math.PI / 2} position-y={0}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial color="#0b0d12" roughness={0.85} metalness={0.5} envMapIntensity={0.2} />
      </mesh>
    );
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={0}>
      <planeGeometry args={[40, 40]} />
      <MeshReflectorMaterial
        resolution={small ? 256 : 768}
        blur={[400, 120]}
        mixBlur={1}
        mixStrength={small ? 6 : 12}
        mirror={0.55}
        roughness={0.85}
        metalness={0.5}
        depthScale={1}
        minDepthThreshold={0.4}
        maxDepthThreshold={1.4}
        color="#0b0d12"
      />
    </mesh>
  );
};

// Face view uses a longer lens (narrower angle): it flattens the face less, like a
// portrait photo. The camera steps back by the same factor so the framing stays.
const FOV = 40;
const FACE_FOV = OLD_LOOK ? 40 : 30;
const LENS_BACK = Math.tan((FOV * Math.PI) / 360) / Math.tan((FACE_FOV * Math.PI) / 360);

// how much of the head's drift the camera follows in close views (1 = all of it)
const FOLLOW = 0.75;

// camera views: face, half body, full body
const VIEWS = {
  face: [0, 1.62, 1.15, 0, 1.56, 0],
  half: [0, 1.5, 2.1, 0, 1.25, 0],
  full: [0, 1.9, 4.6, 0, 1.0, 0],
  // the round bubble beside a full-screen panel: head and shoulders only
  bubble: [0, 1.6, 0.78, 0, 1.58, 0],
  // phone portrait with a panel open at the top: aim above the head so the
  // face sits in the gap between the panel and the captions
  under: [0, 1.74, 1.6, 0, 1.84, 0],
};

export const Experience = () => {
  const cameraControls = useRef();
  const { view = "face", message, P, stageFull, display, mode } = useChat();
  // step back for big moves so the whole dance / jump is in frame
  // the camera pulls back only for the button-only jump (lib/avatarEvents.js)
  const bigMove = !!message && message.source === "button" && message.animation === "jump";
  // tall phone screens: step back a little so the head isn't cut off
  const aspect = useThree((st) => st.size.width / st.size.height);
  const panelUp = aspect < 0.8 && !stageFull && (!!display || mode === "lab");
  const current = stageFull ? "bubble" : bigMove ? "full" : panelUp ? "under" : view;
  const back = stageFull || panelUp ? 1 : aspect < 0.8 ? 1.45 : aspect < 1.2 ? 1.2 : 1;
  const at = (v) => {
    const [x, y, z, tx, ty, tz] = VIEWS[v];
    const lens = v === "face" ? LENS_BACK : 1;
    return [x, y, tz + (z - tz) * back * lens, tx, ty, tz];
  };

  useEffect(() => {
    cameraControls.current.setLookAt(...at("full"), false);
  }, []);

  useEffect(() => {
    cameraControls.current.setLookAt(...at(current), true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, back]);

  // Close views keep the face framed: the idle clip sways the whole body, and in
  // the face view that carried the head toward the edge of the picture. The camera
  // follows the head's slow drift sideways and up/down (not its nods or turns).
  const scene = useThree((st) => st.scene);
  const camera = useThree((st) => st.camera);
  const gl = useThree((st) => st.gl);
  const follow = useRef({ head: null, mean: null, x: 0, y: 0, v: new THREE.Vector3() });
  // quality step → pixel ratio (mirror and shadows read it where they are drawn)
  const q = useQuality();
  const setDpr = useThree((st) => st.setDpr);
  useEffect(() => {
    setDpr(Math.min(window.devicePixelRatio || 1, q.dpr));
  }, [q, setDpr]);
  // ?debug: numbers for the on-screen readout, and a way to remount the avatar (leak tests)
  const [gen, setGen] = useState(0);
  const debug = useMemo(() => new URLSearchParams(window.location.search).has("debug"), []);
  const perf = useRef({ frames: [], stamps: [] });
  useEffect(() => {
    if (!debug) return undefined;
    gl.info.autoReset = false; // count every pass of a frame (mirror, shadows, main), not only the last
    window.__vmPerf = { frames: [], fps: 0, calls: 0, triangles: 0, geometries: 0, textures: 0, dpr: 1, tier: "", locked: false };
    window.__vmQuality = quality;
    window.__vmRemount = () => setGen((g) => g + 1);
    return () => {
      gl.info.autoReset = true;
    };
  }, [debug, gl]);
  useFrame((_, delta) => {
    if (!debug || !window.__vmPerf) return;
    const p = window.__vmPerf;
    const now = performance.now();
    // the totals of the frame that was just drawn, then start counting the next one
    p.calls = gl.info.render.calls;
    p.triangles = gl.info.render.triangles;
    gl.info.reset();
    p.geometries = gl.info.memory.geometries;
    p.textures = gl.info.memory.textures;
    p.dpr = +gl.getPixelRatio().toFixed(2);
    p.tier = quality.settings.name;
    p.locked = quality.locked;
    p.frames.push(delta * 1000);
    if (p.frames.length > 120) p.frames.shift();
    const st = perf.current.stamps;
    st.push(now);
    while (st.length && now - st[0] > 1000) st.shift();
    p.fps = st.length;
  }, -1);
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("debug")) window.__vmCam = { camera, follow: follow.current, gl };
  }, [camera, gl]);
  useFrame((_, delta) => {
    const cc = cameraControls.current;
    const f = follow.current;
    if (!cc) return;
    const dt = Math.min(delta, 0.25); // a slow device should still keep up with the drift
    if (!f.head || !f.head.parent) f.head = scene.getObjectByName("Head") || null;
    let tx = 0;
    let ty = 0;
    if (f.head && (current === "face" || current === "bubble" || current === "under")) {
      f.head.getWorldPosition(f.v);
      if (!f.mean) f.mean = { x: f.v.x, y: f.v.y };
      // where the head is on average (very slow), and how far it is from there now
      const slow = 1 - Math.exp(-dt / 20);
      f.mean.x += (f.v.x - f.mean.x) * slow;
      f.mean.y += (f.v.y - f.mean.y) * slow;
      tx = (f.v.x - f.mean.x) * FOLLOW;
      ty = (f.v.y - f.mean.y) * FOLLOW;
    }
    // lens: ease the camera angle toward this view's
    const fov = current === "face" ? FACE_FOV : FOV;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4));
      camera.updateProjectionMatrix();
    }
    const k = 1 - Math.exp(-dt * 5);
    f.x += (tx - f.x) * k;
    f.y += (ty - f.y) * k;
    // camera-controls: +x moves the view right, +y moves it DOWN (checked by measuring)
    cc.setFocalOffset(f.x, -f.y, 0, false);
  });

  return (
    <>
      {/* measured frame rate: under about 32 fps step the quality down, above 55 step back up;
          after flipping 3 times stay on the lower step */}
      <PerformanceMonitor ms={300} iterations={8} flipflops={3} bounds={(hz) => [32, hz > 100 ? 90 : 55]} onDecline={quality.decline} onIncline={quality.incline} onFallback={quality.fallback} />
      <CameraControls ref={cameraControls} minDistance={0.8} maxDistance={7} maxPolarAngle={Math.PI / 2 - 0.05} />
      {/* local lights instead of a downloaded HDR (no third-party fetch, works offline) */}
      {/* A small studio made of light panels, drawn once into a reflection map: it
          gives the eyes a highlight and the skin soft, shaped light. Nothing is
          downloaded. The flat fill lights are lowered to make room for it. */}
      {!OLD_LOOK && (
        <Environment resolution={256} frames={1}>
          <color attach="background" args={["#0a0d13"]} />
          {/* key softbox: front, up and to the right, slightly warm */}
          <Lightformer form="rect" intensity={3.2} color="#fff1e0" position={[2.6, 3.2, 3.2]} scale={[3, 3, 1]} target={[0, 1.5, 0]} />
          {/* fill: left, cooler and weaker */}
          <Lightformer form="rect" intensity={1.1} color="#dbeafe" position={[-3.2, 2, 2.6]} scale={[3, 2.2, 1]} target={[0, 1.5, 0]} />
          {/* top */}
          <Lightformer form="rect" intensity={1} color="#ffffff" position={[0, 5, 0.5]} scale={[4, 4, 1]} target={[0, 1.5, 0]} />
          {/* the green rim, so reflections match the scene's own rim light */}
          <Lightformer form="ring" intensity={1.4} color="#34d399" position={[2.6, 2.6, -3]} scale={1.8} target={[0, 1.5, 0]} />
        </Environment>
      )}
      <ambientLight intensity={OLD_LOOK ? 0.5 : 0.3} />
      <hemisphereLight args={["#e0f2fe", "#0f172a", OLD_LOOK ? 0.85 : 0.6]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.7} castShadow={q.shadows} />
      {/* cool and warm rims for a studio look */}
      <spotLight position={[-2.5, 3, -2]} angle={0.6} penumbra={0.9} intensity={2.2} color="#f1f5f9" />
      <spotLight position={[2.5, 3, -2]} angle={0.6} penumbra={0.9} intensity={1.6} color="#34d399" />
      {/* studio: solid backdrop, depth fog, light halo, mirror floor with a faint grid */}
      <color attach="background" args={["#07090e"]} />
      <fog attach="fog" args={["#07090e", 5, 13]} />
      <Halo />
      <Floor />
      <Grid
        position={[0, 0.002, 0]}
        args={[20, 20]}
        cellSize={0.5}
        cellThickness={0.5}
        cellColor="#0f2236"
        sectionSize={2}
        sectionThickness={0.8}
        sectionColor="#1b4b63"
        fadeDistance={8}
        fadeStrength={2}
        infiniteGrid
      />
      <Sparkles count={24} scale={[4, 3, 2.5]} position={[0, 1.5, -0.8]} size={1.3} speed={0.2} opacity={0.35} color="#f8fafc" />
      <Stage />
      {/* key: a new persona mounts its own model cleanly */}
      <Avatar key={`${P.id}-${gen}`} model={P.model} />
      <Holo />
      <ContactShadows opacity={0.7} blur={2.4} far={2} />
    </>
  );
};
