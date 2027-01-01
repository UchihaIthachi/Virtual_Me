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
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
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
import { Room } from "./Room";
import { createHologram } from "../lib/hologram";
import { GLIDE_IN, GLIDE_OUT, place } from "../lib/place";
import { loadRoom } from "../lib/preloadRoom";
import { fit, screenFor, surface } from "../lib/screenFit";
import { TOUR } from "../lib/tour";
import { BOARD, BOARD_VIEW, DESK_VIEWS, HOLO_AT, PC, PC_VIEW, S as ROOM_SCALE, SHELF, SHELF_VIEW, ROOM_AZIMUTH, ROOM_RIGHT, ROOM_VIEW } from "../lib/roomSpace";

// the second place (a bedroom): its code and its model load only when someone goes there
const Bedroom = lazy(loadRoom);
const CYAN_HOLO = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("holo") !== "0";
const usePlace = () => useSyncExternalStore(place.subscribe, () => place.state, () => place.state);

// the workspace behind the avatar: ?room=0 switches it off, ?room=1 keeps it on even on a slow device
const ROOM = typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("room");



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
  useEffect(() => () => tex.dispose(), [tex]);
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
  // the whole bedroom as a cut-away (lib/roomSpace.js)
  room: ROOM_VIEW,
  // close to the whiteboard, for drawing on it
  board: BOARD_VIEW,
  // close to the bookshelf, and close to the PC's glass side
  shelf: SHELF_VIEW,
  pc: PC_VIEW,
  // close to one of the three screens, behind its computer window
  deskcentre: DESK_VIEWS.centre,
  deskportrait: DESK_VIEWS.portrait,
  deskwall: DESK_VIEWS.wall,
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
  // which place is drawn, and where the camera is heading (they differ while flying in or out)
  const pl = usePlace();
  const inRoom = pl.place === "room";
  const roomCam = pl.cam === "room" && !stageFull;
  // flying into the projector ends on the studio's full view, whatever view was picked before
  const flying = pl.busy && pl.cam === "studio" && inRoom;
  const drawing = roomCam && (pl.board || !!pl.desk || pl.shelf || pl.pc || pl.tour !== null); // the camera is close to something and ignores the pointer
  const vw = useThree((st) => st.size.width);
  const vh = useThree((st) => st.size.height);
  const onScreen = screenFor(pl.desk, vw, vh); // which monitor the computer runs on
  const current = stageFull ? "bubble" : roomCam && pl.tour !== null ? `tour${pl.tour}` : roomCam && pl.desk ? `desk${onScreen}` : roomCam && pl.shelf ? "shelf" : roomCam && pl.pc ? "pc" : drawing ? "board" : roomCam ? "room" : flying ? "full" : bigMove ? "full" : panelUp ? "under" : view;
  const back = stageFull || panelUp ? 1 : roomCam ? (aspect < 0.8 ? Math.max(1.9, 1.12 / aspect) : aspect < 1.2 ? 1.35 : 1) : aspect < 0.8 ? 1.45 : aspect < 1.2 ? 1.2 : 1;
  const at = (v) => {
    if (v.startsWith("tour")) {
      // a three-quarter look at each thing: between standing in front of it and the room's corner view
      const stop = TOUR[+v.slice(4)].view;
      if (stop === "room") return at("room");
      const room = at("room");
      const [fx, fy, fz, ax, ay, az] = stop === "holo" ? [...room.slice(0, 3), ...HOLO_AT] : stop === "desk" ? VIEWS.deskcentre : at(stop);
      const front = new THREE.Vector3(fx - ax, fy - ay, fz - az);
      const reach = stop === "holo" ? 7.5 : front.length() * (stop === "desk" ? 3.3 : aspect < 0.9 ? 1.5 : 1.7);
      const dir = front.normalize().multiplyScalar(stop === "pc" ? 3 : 0.62).add(new THREE.Vector3(room[0] - ax, room[1] - ay, room[2] - az).normalize().multiplyScalar(0.38)).normalize();
      // aim a little low, so the thing sits above the caption
      const drop = reach * 0.1;
      return [ax + dir.x * reach, ay + dir.y * reach - drop, az + dir.z * reach, ax, ay - drop, az];
    }
    const [x, y, z, tx, ty, tz] = VIEWS[v];
    const lens = v === "face" ? LENS_BACK : 1;
    // the room is seen from a corner, so stepping back moves the camera along its whole line of sight
    if (v.startsWith("desk")) {
      // straight in front of the monitor, at the distance where it fills most of the picture
      const far = fit(onScreen, vw, vh, FOV).distance / Math.hypot(x - tx, y - ty, z - tz);
      return [tx + (x - tx) * far, ty + (y - ty) * far, tz + (z - tz) * far, tx, ty, tz];
    }
    if (v === "shelf" || v === "pc" || v === "board") {
      // stand where the whole shelf (or the PC, or the board) fits, with room for the panel under it
      const { w, h } = v === "shelf" ? SHELF : v === "pc" ? PC : { w: BOARD.w + 0.25, h: BOARD.h + 0.2 };
      const t = Math.tan((FOV * Math.PI) / 360);
      const high = v === "pc" ? 0.56 : v === "board" ? 0.6 : 0.72;
      const d = Math.max((h * ROOM_SCALE) / (2 * t * high), (w * ROOM_SCALE) / (2 * t * aspect * 0.94));
      const far = d / Math.hypot(x - tx, y - ty, z - tz);
      const drop = v === "pc" ? d * t * 0.34 : v === "board" ? d * t * (aspect < 0.9 ? 0.16 : 0.1) : d * t * (aspect < 0.9 ? 0.25 : 0.1); // aim lower, so the subject sits above the panel
      return [tx + (x - tx) * far, ty + (y - ty) * far - drop, tz + (z - tz) * far, tx, ty - drop, tz];
    }
    if (v === "room") {
      // on a wide screen the control panel sits on the right: look a little to the right, so the room sits left of it
      const k = aspect >= 1.2 ? 1.25 : 0;
      const [ox, , oz] = ROOM_RIGHT;
      return [tx + (x - tx) * back + ox * k, ty + (y - ty) * back, tz + (z - tz) * back + oz * k, tx + ox * k, ty, tz + oz * k];
    }
    return [x, y, tz + (z - tz) * back * lens, tx, ty, tz];
  };

  useEffect(() => {
    cameraControls.current.setLookAt(...at(place.state.place === "room" ? "room" : "full"), false);
  }, []);

  // Stepping between the room and the studio is one long camera move. The camera's own easing
  // starts at full speed and only slows at the end, which reads as a lurch over that distance,
  // so this move is driven here instead: slow start, steady middle, slow stop (glide, below).
  const glide = useRef(null);
  const wasInside = useRef(false);
  const calm = useMemo(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    const cc = cameraControls.current;
    const between = pl.busy && (current === "room" || flying);
    if (between && !calm) {
      const p = cc.getPosition(new THREE.Vector3());
      const t = cc.getTarget(new THREE.Vector3());
      glide.current = { from: [p.x, p.y, p.z, t.x, t.y, t.z], to: at(current), start: performance.now(), d: current === "room" ? GLIDE_OUT : GLIDE_IN };
      wasInside.current = current === "room";
      return;
    }
    glide.current = null;
    // Slower, gentler moves inside the room; the studio's own view changes keep their quick pace.
    const inside = current === "room" || ["board", "shelf", "pc"].includes(current) || current.startsWith("desk") || current.startsWith("tour");
    cc.smoothTime = inside ? 0.55 : 0.25;
    if (current === "room") cc.normalizeRotations();
    // Inside the room every move eases in as well as out, and a longer way takes a little longer
    if (inside && wasInside.current && !calm && !pl.busy) {
      const p = cc.getPosition(new THREE.Vector3());
      const t = cc.getTarget(new THREE.Vector3());
      const to = at(current);
      const far = Math.hypot(to[0] - p.x, to[1] - p.y, to[2] - p.z) + Math.hypot(to[3] - t.x, to[4] - t.y, to[5] - t.z);
      if (far > 0.05) glide.current = { from: [p.x, p.y, p.z, t.x, t.y, t.z], to, start: performance.now(), d: Math.min(1.5, Math.max(0.75, 0.7 + far * 0.035)) };
      return;
    }
    wasInside.current = inside;
    cc.setLookAt(...at(current), !(pl.busy && calm)); // reduced motion: no travel between places
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current, back, drawing ? `${vw}x${vh}` : ""]);
  // the visitor takes hold of the camera: an eased move in the room stops where it is
  useEffect(() => {
    const cc = cameraControls.current;
    const take = () => {
      if (!place.state.busy) glide.current = null;
    };
    cc?.addEventListener("controlstart", take);
    return () => cc?.removeEventListener("controlstart", take);
  }, []);
  // Nobody has touched anything for a while: the room turns a few degrees and back, very slowly,
  // so the picture is never quite still. Any movement of the pointer or a key stops it where it is.
  const idle = useRef({ since: performance.now(), sway: 0 });
  useEffect(() => {
    const awake = () => {
      idle.current.since = performance.now();
      idle.current.sway = 0;
    };
    const on = ["pointermove", "pointerdown", "keydown", "wheel"];
    on.forEach((n) => window.addEventListener(n, awake, { passive: true }));
    return () => on.forEach((n) => window.removeEventListener(n, awake));
  }, []);
  useFrame((_, dt) => {
    const cc = cameraControls.current;
    if (!cc || glide.current || current !== "room" || pl.busy || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (performance.now() - idle.current.since < 7000) return;
    idle.current.sway += Math.min(dt, 0.05);
    // 2 degrees to one side and back, about every 20 seconds, starting from rest
    cc.rotate(0.035 * 0.3 * Math.sin(0.3 * idle.current.sway) * Math.min(dt, 0.05), 0, false);
  });
  useFrame(() => {
    const g = glide.current;
    const cc = cameraControls.current;
    if (!g || !cc) return;
    // by the clock, not by frames: the swap under the veil is timed, and the camera must be there for it
    const x = Math.min(1, (performance.now() - g.start) / 1000 / g.d);
    const k = x * x * x * (x * (x * 6 - 15) + 10); // smootherstep: no speed at either end
    const v = g.from.map((a, i) => a + (g.to[i] - a) * k);
    cc.setLookAt(...v, false);
    if (x >= 1) glide.current = null;
  });

  // while drawing on the whiteboard, a drag is a pen stroke, not a camera move: the camera
  // ignores the pointer (it must stay switched on, or it would not fly to the board at all)
  useEffect(() => {
    const cc = cameraControls.current;
    if (!cc || !drawing) return undefined;
    const mouse = { ...cc.mouseButtons };
    const touch = { ...cc.touches };
    for (const k of Object.keys(mouse)) cc.mouseButtons[k] = 0;
    for (const k of Object.keys(touch)) cc.touches[k] = 0;
    return () => {
      Object.assign(cc.mouseButtons, mouse);
      Object.assign(cc.touches, touch);
    };
  }, [drawing]);

  // In the room the avatar is a hologram: its own shape and colours, see-through and washed
  // with cyan (lib/hologram.js). ?holo=0 shows it solid, with its real materials.
  const avatarBox = useRef();
  const holo = useMemo(() => createHologram(), []);
  useEffect(() => () => holo.dispose(), [holo]);
  useEffect(() => {
    if (!inRoom) holo.restore();
  }, [inRoom, holo]);
  useFrame((st) => {
    if (avatarBox.current) avatarBox.current.visible = !(inRoom && (surface.tall || place.state.pc || TOUR[place.state.tour]?.view === "pc"));
    if (!inRoom || !CYAN_HOLO) return;
    holo.put(avatarBox.current); // also catches a model that finished loading after the switch
    holo.tick(st.clock.elapsedTime);
  });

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
    if (new URLSearchParams(window.location.search).has("debug")) window.__vmCam = { scene, camera, follow: follow.current, gl };
  }, [scene, camera, gl]);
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
      {/* in the room the view can only be nudged: no spinning it over or zooming through a wall */}
      <CameraControls
        ref={cameraControls}
        minDistance={drawing || pl.busy ? 0.8 : roomCam ? 15 : 0.8}
        maxDistance={roomCam || pl.busy ? 90 : 7}
        minPolarAngle={roomCam && !drawing && !pl.busy ? 0.75 : 0}
        maxPolarAngle={drawing || pl.busy ? Math.PI : roomCam ? 1.36 : Math.PI / 2 - 0.05}
        minAzimuthAngle={roomCam && !drawing && !pl.busy ? ROOM_AZIMUTH - 0.5 : -Infinity}
        maxAzimuthAngle={roomCam && !drawing && !pl.busy ? ROOM_AZIMUTH + 0.45 : Infinity}
      />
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
      <color attach="background" args={["#07090e"]} />
      {inRoom && (
        <Suspense fallback={null}>
          <Bedroom />
        </Suspense>
      )}
      {!inRoom && <Studio q={q} stageFull={stageFull} />}
      {/* the soft shadow under the avatar stays mounted (its buffers are not freed when it is
          removed), but it is hidden and stops redrawing while the visitor is in the room */}
      <ContactShadows visible={!inRoom} opacity={0.7} blur={2.4} far={2} frames={inRoom ? 1 : Infinity} />
      {/* key: a new persona mounts its own model cleanly */}
      <group ref={avatarBox}>
        <Avatar key={`${P.id}-${gen}`} model={P.model} />
      </group>
    </>
  );
};

// The studio fades to black a few steps away. The room is much larger than that, so this fog must
// be gone there: on a phone it once stayed on after the switch and hid the whole room.
const StudioFog = () => {
  const scene = useThree((st) => st.scene);
  useLayoutEffect(() => {
    scene.fog = new THREE.Fog("#07090e", 5, 13);
    return () => {
      scene.fog = null;
    };
  }, [scene]);
  return null;
};

// Tells the store once the studio has really been drawn, so the cover opens on a finished picture.
const StudioDrawn = () => {
  const drawn = useRef(0);
  useFrame(() => {
    if (drawn.current < 3 && ++drawn.current === 3) place.ready("studio");
  });
  return null;
};

// The original place: the dark studio with its lights, mirror floor and screens.
const Studio = ({ q, stageFull }) => {
  return (
    <>
      <ambientLight intensity={OLD_LOOK ? 0.5 : 0.3} />
      <hemisphereLight args={["#e0f2fe", "#0f172a", OLD_LOOK ? 0.85 : 0.6]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.7} castShadow={q.shadows} />
      {/* cool and warm rims for a studio look */}
      <spotLight position={[-2.5, 3, -2]} angle={0.6} penumbra={0.9} intensity={2.2} color="#f1f5f9" />
      <spotLight position={[2.5, 3, -2]} angle={0.6} penumbra={0.9} intensity={1.6} color="#34d399" />
      {/* studio: depth fog, light halo, mirror floor with a faint grid */}
      <StudioFog />
      <StudioDrawn />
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
      {/* the developer workspace: not in the corner bubble, and not on the lowest quality step */}
      {ROOM !== "0" && !stageFull && (q.name !== "low" || ROOM === "1") && <Room />}
      <Holo />
    </>
  );
};
