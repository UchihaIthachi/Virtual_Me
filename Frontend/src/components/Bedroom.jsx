// The second place: a real bedroom, seen as a cut-away.
// The avatar is not moved or resized. The room is drawn large around the spot
// where it stands (lib/roomSpace.js), so it reads as a small hologram on the desk
// projector. Clicking the projector flies the camera into the studio.
//
// Everything here reads the one store in lib/place.js: lights, day and night,
// what each screen shows. The model is "Low Poly Isometric Room" by amurin
// (CC BY 4.0), with its screens, PC panel and lighting replaced.

import { Html, useGLTF, Sparkles } from "@react-three/drei";
import { useFrame, useThree } from "@react-three/fiber";
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as THREE from "three";
import { place } from "../lib/place";
import { PROJECTS } from "../lib/roomData";
import { PARTS } from "../lib/books";
import { TOUR } from "../lib/tour";
import { BOARD, FEET, PC, S, SCREENS, SHELF, toWorld, TURN } from "../lib/roomSpace";
import { corners, fit, GLASS, lay, screenFor, surface } from "../lib/screenFit";
import { track } from "../lib/track";
import { isSpeaking } from "../lib/voice";
import { C, CODE_CHARS, LOG, MONO, paintEditor, paintTerminal, paintWhiteboard, useCanvasTexture } from "./Room";
import { Shelf } from "./Shelf";

const DRACO = "/draco/";
const MODEL = "/models/room.glb";
useGLTF.preload(MODEL, DRACO);
const CYAN = "#39d8ff";

export const usePlace = () => useSyncExternalStore(place.subscribe, () => place.state, () => place.state);

// --- what is on the screens --------------------------------------------------

// The same merged work as the terminal's log, as a list (project: change).
function paintPulls(ctx, w, h) {
  ctx.fillStyle = "#060912";
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "middle";
  ctx.font = MONO;
  ctx.fillStyle = C.green;
  ctx.fillText("merged pull requests", 20, 30);
  ctx.fillStyle = C.dim;
  ctx.fillText("open source", w - 170, 30);
  const rows = LOG.filter(([, , msg]) => msg);
  rows.forEach(([, , msg], i) => {
    const [project, change] = msg.split(": ");
    const y = 78 + i * 38;
    ctx.fillStyle = C.violet;
    ctx.beginPath();
    ctx.arc(30, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.blue;
    ctx.fillText(project, 52, y);
    ctx.fillStyle = C.text;
    ctx.fillText(change, 200, y);
  });
}

function paintProjects(ctx, w, h) {
  ctx.fillStyle = "#060912";
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "middle";
  ctx.font = MONO;
  ctx.fillStyle = C.green;
  ctx.fillText("~/projects $", 16, 30);
  ctx.fillStyle = C.text;
  ctx.fillText("ls", 190, 30);
  PROJECTS.forEach((name, i) => {
    const y = 74 + i * 36;
    ctx.fillStyle = C.amber;
    ctx.fillText(String(i + 1).padStart(2, "0"), 16, y);
    ctx.fillStyle = C.text;
    ctx.fillText(name, 62, y);
  });
}

// The motherboard behind the PC's glass: a dark board with slots, sockets and faint tracks.
function paintMainboard(ctx, w, h) {
  ctx.fillStyle = "#0b1018";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(96,165,250,.16)";
  ctx.lineWidth = 1;
  for (let i = 0; i < 26; i++) {
    const y = 8 + i * 9.6;
    ctx.beginPath();
    ctx.moveTo(8, y);
    ctx.lineTo(60 + ((i * 37) % 90), y);
    ctx.lineTo(80 + ((i * 37) % 90), y + 9);
    ctx.lineTo(w - 8, y + 9);
    ctx.stroke();
  }
  // socket, heatsinks, slots, a row of capacitors
  ctx.fillStyle = "#1b2432";
  ctx.fillRect(52, 34, 78, 78);
  ctx.fillStyle = "#232f40";
  ctx.fillRect(20, 20, 22, 104);
  ctx.fillRect(52, 8, 96, 16);
  ctx.fillStyle = "#05070b";
  [150, 172, 194].forEach((y) => ctx.fillRect(18, y, 190, 7));
  ctx.fillStyle = "#2b3a4f";
  for (let i = 0; i < 9; i++) {
    ctx.beginPath();
    ctx.arc(150 + (i % 3) * 14, 44 + Math.floor(i / 3) * 14, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#3b4a60";
  ctx.fillRect(214, 30, 22, 150);
}

// Seven fan blades on a clear square, for the spinning fans.
function paintFan(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h / 2);
  ctx.fillStyle = "rgba(15,23,42,.95)";
  for (let i = 0; i < 7; i++) {
    ctx.rotate((Math.PI * 2) / 7);
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.quadraticCurveTo(w * 0.3, -w * 0.2, w * 0.45, -6);
    ctx.quadraticCurveTo(w * 0.3, 10, 8, 8);
    ctx.fill();
  }
  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}

// --- pieces --------------------------------------------------------------------

/** A flat screen facing the room (+x in the model). */
const Face = ({ map, w, h, glow = false, ...rest }) => (
  <group {...rest} rotation-y={Math.PI / 2}>
    <mesh>
      <planeGeometry args={[w, h]} />
      <meshBasicMaterial map={map} toneMapped={false} fog={false} />
    </mesh>
    {glow && (
      <mesh position={[0, 0, -0.004]}>
        <planeGeometry args={[w + 0.16, h + 0.16]} />
        <meshBasicMaterial color={C.green} toneMapped={false} fog={false} />
      </mesh>
    )}
  </group>
);

/** A wall-mounted screen: a dark slab with the picture on its face. */
const Slab = ({ map, w, h, glow, ...rest }) => (
  <group {...rest}>
    <mesh>
      <boxGeometry args={[0.08, h + 0.12, w + 0.12]} />
      <meshStandardMaterial color="#15171c" roughness={0.5} />
    </mesh>
    <Face map={map} w={w} h={h} glow={glow} position={[0.045, 0, 0]} />
  </group>
);

/**
 * Something you can click. An invisible box takes the pointer; a small dot
 * shows it is there; hovering shows a label. `go` runs instead of opening a link.
 */
const Spot = ({ label, href, go, size, dot = [0, 0, 0], labelAt = [0, 0, 0], onOver, children, ...rest }) => {
  const [over, setOver] = useState(false);
  const { desk, board, shelf, pc, tour } = usePlace();
  const near = !!desk || board || shelf || pc || tour !== null; // the camera is close to a screen or the whiteboard: no markers in the way
  const pulse = useRef();
  const edges = useMemo(() => new THREE.EdgesGeometry(new THREE.BoxGeometry(...size)), [size]);
  useEffect(() => () => edges.dispose(), [edges]);
  useEffect(() => () => (document.body.style.cursor = ""), []);
  const fill = useRef();
  const line = useRef();
  useFrame((st, dt) => {
    if (pulse.current) pulse.current.scale.setScalar(1 + 0.35 * (0.5 + 0.5 * Math.sin(st.clock.elapsedTime * 2.2)));
    // the outline and the soft fill ease in and out under the pointer
    if (fill.current) fill.current.opacity = THREE.MathUtils.damp(fill.current.opacity, over ? 0.06 : 0, 12, dt);
    if (line.current) line.current.opacity = THREE.MathUtils.damp(line.current.opacity, over ? 0.95 : 0.16, 12, dt);
  });
  const set = (v) => {
    setOver(v);
    onOver?.(v);
    document.body.style.cursor = v ? "pointer" : "";
  };
  return (
    <group {...rest}>
      {children}
      <mesh
        onPointerOver={(e) => {
          e.stopPropagation();
          set(true);
        }}
        onPointerOut={() => set(false)}
        onClick={(e) => {
          e.stopPropagation();
          track("room", { label, target: href || label });
          if (go) go();
          else window.open(href, "_blank", "noopener,noreferrer");
        }}
      >
        <boxGeometry args={size} />
        <meshBasicMaterial ref={fill} color="#ffffff" transparent opacity={0} depthWrite={false} toneMapped={false} />
      </mesh>
      {/* a white outline: faint all the time, so it is clear what can be clicked; bright under the pointer */}
      <lineSegments geometry={edges} visible={!near}>
        <lineBasicMaterial ref={line} color="#ffffff" transparent opacity={0.16} depthWrite={false} toneMapped={false} fog={false} />
      </lineSegments>
      <mesh ref={pulse} position={dot} visible={!near}>
        <sphereGeometry args={[0.055, 12, 10]} />
        <meshBasicMaterial color={over ? "#ffffff" : go ? CYAN : C.green} toneMapped={false} fog={false} />
      </mesh>
      {over && (
        <Html center position={labelAt} style={{ pointerEvents: "none" }} zIndexRange={[5, 0]}>
          <div
            className="room-pop"
            style={{
              whiteSpace: "nowrap",
              font: '600 13px system-ui, -apple-system, "Segoe UI", sans-serif',
              color: "#0b1220",
              background: "#ffffff",
              border: `2px solid ${go ? CYAN : C.green}`,
              padding: "6px 12px",
              borderRadius: 999,
              boxShadow: "0 6px 20px rgba(0,0,0,.45)",
            }}
          >
            {label}
            {go ? "" : " ↗"}
          </div>
        </Html>
      )}
    </group>
  );
};

/** The round device on the desk that the hologram stands on. */
const Projector = ({ awake }) => {
  const ring = useRef();
  const beam = useRef();
  const lamp = useRef();
  const sweep = useRef();
  const all = useRef();
  useFrame((st, dt) => {
    if (all.current) all.current.visible = !surface.tall && !place.state.pc && TOUR[place.state.tour]?.view !== "pc"; // it stands in front of the tall monitor and the PC
    const t = st.clock.elapsedTime;
    // a thin ring of light climbs the figure, fades, and starts again: the projector "drawing" him
    if (sweep.current) {
      const k = (t * 0.28) % 1;
      sweep.current.position.y = 0.16 + k * 1.3;
      sweep.current.material.opacity = Math.sin(k * Math.PI) * (awake ? 0.75 : 0.45);
    }
    const want = awake ? 1 : 0.55 + 0.08 * Math.sin(t * 1.6);
    if (ring.current) ring.current.material.opacity = THREE.MathUtils.damp(ring.current.material.opacity, want, 6, dt);
    if (beam.current) {
      beam.current.material.opacity = THREE.MathUtils.damp(beam.current.material.opacity, awake ? 0.12 : 0.045, 6, dt);
      beam.current.rotation.y = t * 0.4;
    }
    if (lamp.current) lamp.current.intensity = THREE.MathUtils.damp(lamp.current.intensity, (awake ? 9 : 5) * (place.state.lighting === "off" ? 1.5 : 0.6), 5, dt);
  });
  return (
    <group ref={all} position={[FEET[0], 1.38, FEET[2]]}>
      <mesh position={[0, 0.05, 0]}>
        <cylinderGeometry args={[0.34, 0.38, 0.1, 48]} />
        <meshStandardMaterial color="#1a1d24" roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0.108, 0]}>
        <cylinderGeometry args={[0.27, 0.27, 0.02, 48]} />
        <meshBasicMaterial color="#0e3a47" toneMapped={false} />
      </mesh>
      <mesh ref={ring} position={[0, 0.112, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.31, 0.02, 8, 64]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.6} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={sweep} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.3, 0.008, 6, 56]} />
        <meshBasicMaterial color="#bff6ff" transparent opacity={0.4} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
      <mesh ref={beam} position={[0, 0.82, 0]}>
        <cylinderGeometry args={[0.36, 0.27, 1.4, 40, 1, true]} />
        <meshBasicMaterial color={CYAN} transparent opacity={0.08} side={THREE.DoubleSide} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} fog={false} />
      </mesh>
      <pointLight ref={lamp} color={CYAN} intensity={4} distance={3.6 * S} decay={1.7} position={[0.2, 0.7, 0]} />
    </group>
  );
};

/** The lights of the room. They ease between the states, never snap. */
const Lights = () => {
  const hemi = useRef();
  const sun = useRef();
  const ceiling = useRef();
  const lamp = useRef();
  const screens = useRef();
  const strip = useRef();
  const day = useMemo(() => new THREE.Color("#fff4e0"), []);
  const night = useMemo(() => new THREE.Color("#6f8cff"), []);
  useFrame((_, dt) => {
    const { lighting, environment } = place.state;
    const on = lighting === "on";
    const isDay = environment === "day";
    const to = (ref, v, k = 4) => ref.current && (ref.current.intensity = THREE.MathUtils.damp(ref.current.intensity, v, k, dt));
    to(hemi, on ? (isDay ? 0.36 : 0.3) : isDay ? 0.14 : 0.06);
    to(sun, isDay ? (on ? 0.55 : 0.5) : 0.22);
    if (sun.current) sun.current.color.lerp(isDay ? day : night, 1 - Math.exp(-dt * 3));
    to(ceiling, on ? 5.5 : 0);
    to(lamp, on ? 5 : 16);
    to(screens, on ? 2 : 7);
    to(strip, on ? 1.5 : 8);
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#fff3e0", "#3a3340", 0.36]} />
      <directionalLight ref={sun} position={[6 * S, 10 * S, -14 * S]} intensity={0.55} color="#fff4e0" />
      <pointLight ref={ceiling} color="#ffd9a8" intensity={8} distance={22 * S} decay={1.3} position={[0.5, 6.2, 0.5]} />
      <pointLight ref={lamp} color="#ffb060" intensity={5} distance={9 * S} decay={1.6} position={[0.25, 1.95, -3.3]} />
      <pointLight ref={screens} color="#7fd4ff" intensity={2} distance={6 * S} decay={1.7} position={[-2.6, 2.7, -1.1]} />
      <pointLight ref={strip} color={C.green} intensity={1.5} distance={4 * S} decay={1.8} position={[-2.1, 0.6, -1.4]} />
    </>
  );
};

/** What is outside the window: a soft sky by day, stars and a moon by night. */
function paintSky(night) {
  return (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (night) {
      g.addColorStop(0, "#050a1c");
      g.addColorStop(1, "#16244a");
    } else {
      g.addColorStop(0, "#7ec3f5");
      g.addColorStop(1, "#dff1ff");
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    if (night) {
      ctx.fillStyle = "#ffffff";
      for (let i = 0; i < 60; i++) {
        const r = Math.sin(i * 91.7) * 43758.5453;
        const r2 = Math.sin(i * 17.3) * 12345.678;
        ctx.globalAlpha = 0.4 + 0.6 * (r2 - Math.floor(r2));
        ctx.fillRect((r - Math.floor(r)) * w, (r2 - Math.floor(r2)) * h * 0.8, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#f4f1dc";
      ctx.beginPath();
      ctx.arc(w * 0.7, h * 0.3, 22, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(255,255,255,.85)";
      [[0.25, 0.35, 46], [0.34, 0.38, 34], [0.7, 0.55, 40]].forEach(([x, y, r]) => {
        ctx.beginPath();
        ctx.ellipse(w * x, h * y, r * 1.6, r * 0.6, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };
}
const Sky = () => {
  const { environment } = usePlace();
  const [map, draw] = useCanvasTexture(256, 256, paintSky(false));
  useEffect(() => {
    paintSky(environment === "night")(map.image.getContext("2d"), 256, 256);
    map.needsUpdate = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [environment, map, draw]);
  // just outside the back wall, behind the window opening
  return (
    <mesh position={[2.3, 4.0, -4.46]}>
      <planeGeometry args={[4.2, 3.4]} />
      <meshBasicMaterial map={map} toneMapped={false} fog={false} />
    </mesh>
  );
};

const Model = () => {
  const { scene } = useGLTF(MODEL, DRACO);
  const room = useMemo(() => {
    const copy = scene.clone(true);
    const mats = new Map();
    copy.traverse((m) => {
      if (!m.isMesh) return;
      const name = m.material.name;
      if (!mats.has(name)) {
        const mat = m.material.clone();
        if (name === "screen") {
          mat.map = null;
          mat.emissiveMap = null;
          mat.color.set("#070a10");
          mat.emissive.set("#000000");
        }
        // the walls' rough plaster sparkles under the small lights: soften it
        if (name === "pared" && mat.normalScale) mat.normalScale.set(0.3, 0.3);
        // the PC case and the other black parts: pure black only mirrors the warm lamps and turns
        // brown, so give it a graphite colour of its own and a duller surface
        if (name === "negro" || name === "silla2") {
          mat.color.set(name === "negro" ? "#1b1e25" : "#15171c");
          mat.roughness = 0.82;
        }
        // the PC's panels were a mirror-like metal, which also turned brown: brushed graphite
        if (name === "gris") {
          mat.color.set("#23272f");
          mat.metalness = 0.35;
          mat.roughness = 0.5;
        }
        if (name === "lamapra") {
          mat.emissive = new THREE.Color("#ffb060");
          mat.emissiveIntensity = 1.2;
        }
        mats.set(name, mat);
      }
      m.material = mats.get(name);
      // the PC's side picture is not drawn: the parts behind the glass are built for real (PcInside)
      if (name === "pcinsidenormal") m.visible = false;
      // the model's own books make room for the ones that can be read (Shelf.jsx)
      if (/^Object_5[45]/.test(m.name)) m.visible = false;
      m.castShadow = false;
      m.receiveShadow = false;
    });
    return { copy, mats };
  }, [scene]);
  useEffect(() => () => room.mats.forEach((m) => m.dispose()), [room]);
  // looking into the PC: the monitor and the bottle beside it are put away, like the other screens
  const { pc } = usePlace();
  useEffect(() => {
    room.copy.traverse((m) => {
      if (m.isMesh && /^Object_(25|26|33|34)/.test(m.name)) m.visible = !pc;
    });
  }, [room, pc]);
  // the studio's reflection map would light the room evenly: keep it faint, fainter with the lights off
  useFrame((_, dt) => {
    const on = place.state.lighting === "on";
    const lamp = room.mats.get("lamapra");
    room.mats.forEach((m) => {
      if ("envMapIntensity" in m) m.envMapIntensity = THREE.MathUtils.damp(m.envMapIntensity, on ? 0.14 : 0.03, 4, dt);
    });
    if (lamp) lamp.emissiveIntensity = THREE.MathUtils.damp(lamp.emissiveIntensity, on ? 0.9 : 2.4, 4, dt);
  });
  return <primitive object={room.copy} />;
};

/**
 * What is behind the PC's glass side: board, cooler with a spinning fan, memory
 * sticks, graphics card, power-supply cover and an exhaust fan. The light strips
 * breathe slowly, and brighten in a pulse while the assistant talks.
 */
const PcInside = () => {
  const [board] = useCanvasTexture(256, 256, paintMainboard);
  const [blades] = useCanvasTexture(128, 128, paintFan);
  const fan = useRef();
  const fan2 = useRef();
  const glow = useRef([]);
  const level = useRef(0);
  const hue = useMemo(() => new THREE.Color(), []);
  useFrame((st, dt) => {
    const t = st.clock.elapsedTime;
    level.current = THREE.MathUtils.damp(level.current, isSpeaking() ? 1 : 0, 6, dt);
    if (fan.current) fan.current.rotation.z -= dt * 9;
    if (fan2.current) fan2.current.rotation.z -= dt * 7;
    const idle = 0.55 + 0.12 * Math.sin(t * 1.1);
    const talk = 0.7 + 0.3 * Math.sin(t * 9);
    const power = idle + (talk - idle) * level.current;
    glow.current.forEach((m, i) => {
      if (!m) return;
      // a slow drift between cyan and violet, a step apart for each strip
      // unless the visitor picked a colour
      const picked = place.state.glow;
      hue.setHSL(picked ?? 0.52 + 0.14 * (0.5 + 0.5 * Math.sin(t * 0.35 + i * 0.7)), 0.9, 0.55);
      m.material.color.copy(hue).multiplyScalar(power);
    });
  });
  const lit = (i) => (m) => (glow.current[i] = m);
  const dark = <meshStandardMaterial color="#12161d" roughness={0.45} metalness={0.5} />;
  // the opening is 1.41 wide and 1.37 tall, centred here; +z is toward the room
  return (
    <group position={[-3.195, 2.255, -2.86]}>
      {/* back of the case and the board on it */}
      <mesh position={[0, 0, -0.5]}>
        <planeGeometry args={[1.41, 1.37]} />
        <meshStandardMaterial color="#080a0e" roughness={0.8} />
      </mesh>
      <mesh position={[-0.12, 0.14, -0.47]}>
        <planeGeometry args={[1.05, 1.0]} />
        <meshStandardMaterial map={board} roughness={0.6} metalness={0.2} />
      </mesh>
      {/* top, bottom and end walls, so the inside reads as a box */}
      {[
        [0, 0.685, -0.25, 1.41, 0.02, 0.5],
        [0, -0.685, -0.25, 1.41, 0.02, 0.5],
        [-0.705, 0, -0.25, 0.02, 1.37, 0.5],
        [0.705, 0, -0.25, 0.02, 1.37, 0.5],
      ].map(([x, y, z, w, h, d], i) => (
        <mesh key={i} position={[x, y, z]}>
          <boxGeometry args={[w, h, d]} />
          <meshStandardMaterial color="#0b0d12" roughness={0.7} />
        </mesh>
      ))}
      {/* power-supply cover along the bottom */}
      <mesh position={[0, -0.53, -0.24]}>
        <boxGeometry args={[1.39, 0.3, 0.46]} />
        {dark}
      </mesh>
      <mesh ref={lit(0)} position={[0, -0.375, -0.02]}>
        <boxGeometry args={[1.3, 0.015, 0.015]} />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </mesh>
      {/* cooler: block, lit ring, spinning fan */}
      <group position={[-0.22, 0.34, -0.36]}>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.2, 0.2, 0.18, 32]} />
          {dark}
        </mesh>
        <mesh ref={lit(1)} position={[0, 0, 0.095]}>
          <torusGeometry args={[0.185, 0.014, 8, 40]} />
          <meshBasicMaterial toneMapped={false} fog={false} />
        </mesh>
        <mesh ref={fan} position={[0, 0, 0.098]}>
          <planeGeometry args={[0.34, 0.34]} />
          <meshBasicMaterial map={blades} transparent toneMapped={false} />
        </mesh>
      </group>
      {/* four memory sticks with lit tops */}
      {[0, 1, 2, 3].map((i) => (
        <group key={i} position={[0.12 + i * 0.07, 0.34, -0.38]}>
          <mesh>
            <boxGeometry args={[0.03, 0.44, 0.16]} />
            {dark}
          </mesh>
          <mesh ref={lit(2 + i)} position={[0, 0, 0.085]}>
            <boxGeometry args={[0.032, 0.44, 0.012]} />
            <meshBasicMaterial toneMapped={false} fog={false} />
          </mesh>
        </group>
      ))}
      {/* graphics card: a long slab with a lit edge and a metal backplate */}
      <group position={[-0.08, -0.12, -0.27]}>
        <mesh>
          <boxGeometry args={[1.08, 0.14, 0.4]} />
          {dark}
        </mesh>
        <mesh position={[0, 0.073, 0]}>
          <boxGeometry args={[1.08, 0.006, 0.4]} />
          <meshStandardMaterial color="#2a3340" roughness={0.3} metalness={0.85} />
        </mesh>
        <mesh ref={lit(6)} position={[0.05, 0, 0.203]}>
          <boxGeometry args={[0.7, 0.03, 0.008]} />
          <meshBasicMaterial toneMapped={false} fog={false} />
        </mesh>
      </group>
      {/* exhaust fan on the end wall, turned to face along the case */}
      <group position={[-0.685, 0.34, -0.25]} rotation-y={Math.PI / 2}>
        <mesh ref={lit(7)}>
          <torusGeometry args={[0.17, 0.014, 8, 40]} />
          <meshBasicMaterial toneMapped={false} fog={false} />
        </mesh>
        <mesh ref={fan2}>
          <planeGeometry args={[0.32, 0.32]} />
          <meshBasicMaterial map={blades} transparent side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      </group>
      {/* the glass: dark, a little reflective, mostly clear */}
      <mesh position={[0, 0, 0.005]}>
        <planeGeometry args={[1.41, 1.37]} />
        <meshStandardMaterial color="#0c1622" transparent opacity={0.2} roughness={0.05} metalness={0.9} depthWrite={false} />
      </mesh>
    </group>
  );
};

/**
 * Keeps the computer (components/Desk.jsx, ordinary page content) laid on the glass of its monitor
 * while the camera moves. It fades in once the monitor is large enough to read.
 */
const OnGlass = () => {
  const { desk } = usePlace();
  const size = useThree((st) => st.size);
  const screen = screenFor(desk, size.width, size.height);
  const points = useMemo(() => screen && corners(screen).map((c) => new THREE.Vector3(...toWorld(c))), [screen]);
  const v = useMemo(() => new THREE.Vector3(), []);
  const tall = useMemo(() => new THREE.Vector3(...toWorld(SCREENS.portrait)), []);
  useEffect(() => () => (surface.tall = false), []);
  useFrame(({ camera }) => {
    const away = camera.position.distanceTo(tall);
    if (screen === "portrait" && away < 4.4) surface.tall = true;
    else if (away > 4.6) surface.tall = false;
    const el = surface.el;
    if (!el || !points) return;
    const { w, h } = fit(screen, size.width, size.height, camera.fov);
    camera.updateMatrixWorld();
    let behind = false;
    const p = points.map((c) => {
      v.copy(c).project(camera);
      if (v.z > 1) behind = true;
      return [((v.x + 1) / 2) * size.width, ((1 - v.y) / 2) * size.height];
    });
    const css = behind ? null : lay(w, h, p);
    const near = Math.abs(p[3][1] - p[0][1]) / h; // 1 = the camera has arrived
    const seen = css ? THREE.MathUtils.smoothstep(near, 0.45, 0.8) : 0;
    if (css) el.style.transform = css;
    el.style.opacity = seen;
    el.style.visibility = seen > 0.01 ? "visible" : "hidden";
  });
  return null;
};

/** Looking into the PC: each part can be picked, and the picked one is outlined. The words are in ShelfTools.jsx. */
const PcParts = () => {
  const { part } = usePlace();
  const [over, setOver] = useState(null);
  const lines = useMemo(() => PARTS.map((p) => new THREE.EdgesGeometry(new THREE.BoxGeometry(...p.size))), []);
  useEffect(() => () => lines.forEach((l) => l.dispose()), [lines]);
  useEffect(() => () => (document.body.style.cursor = ""), []);
  const mats = useRef([]);
  useFrame((st, dt) =>
    mats.current.forEach((m, i) => {
      if (m) m.opacity = THREE.MathUtils.damp(m.opacity, PARTS[i].id === part ? 0.8 + 0.2 * Math.sin(st.clock.elapsedTime * 4) : over === i ? 0.7 : 0.14, 10, dt);
    }),
  );
  return (
    <group position={PC.at}>
      {PARTS.map((p, i) => (
        <group key={p.id} position={p.at}>
          <mesh
            onPointerOver={(e) => {
              e.stopPropagation();
              setOver(i);
              document.body.style.cursor = "pointer";
            }}
            onPointerOut={() => {
              setOver((v) => (v === i ? null : v));
              document.body.style.cursor = "";
            }}
            onClick={(e) => {
              e.stopPropagation();
              place.pc.part(p.id);
            }}
          >
            <boxGeometry args={p.size} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} />
          </mesh>
          <lineSegments geometry={lines[i]} renderOrder={3}>
            <lineBasicMaterial ref={(m) => (mats.current[i] = m)} color="#ffffff" transparent opacity={0} depthTest={false} toneMapped={false} fog={false} />
          </lineSegments>
        </group>
      ))}
    </group>
  );
};

/** A clock over the door that shows the real time in Colombo, where I am. */
const WallClock = () => {
  const face = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const g = c.getContext("2d");
    g.fillStyle = "#1c2230";
    g.beginPath();
    g.arc(128, 128, 128, 0, 7);
    g.fill();
    g.fillStyle = "#f6f1e4";
    g.beginPath();
    g.arc(128, 128, 112, 0, 7);
    g.fill();
    g.strokeStyle = "#1c2230";
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.lineWidth = i % 3 ? 4 : 9;
      g.beginPath();
      g.moveTo(128 + Math.sin(a) * (i % 3 ? 96 : 88), 128 - Math.cos(a) * (i % 3 ? 96 : 88));
      g.lineTo(128 + Math.sin(a) * 104, 128 - Math.cos(a) * 104);
      g.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  useEffect(() => () => face.dispose(), [face]);
  const hour = useRef();
  const minute = useRef();
  const second = useRef();
  useFrame(() => {
    // Colombo is five and a half hours ahead of UTC all year
    const ms = Date.now() + 5.5 * 3600e3;
    const s = Math.floor(ms / 1000) % 60; // the second hand ticks
    const m = (ms / 60e3) % 60;
    const h = (ms / 3600e3) % 12;
    second.current.rotation.z = -(s / 60) * Math.PI * 2;
    minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    hour.current.rotation.z = -(h / 12) * Math.PI * 2;
  });
  const hand = (ref, len, wide, colour, z) => (
    <group ref={ref} position-z={z}>
      <mesh position-y={len / 2 - 0.03}>
        <planeGeometry args={[wide, len]} />
        <meshBasicMaterial color={colour} toneMapped={false} />
      </mesh>
    </group>
  );
  return (
    <group position={[-4.13, 5.78, 3.25]} rotation-y={Math.PI / 2}>
      <mesh>
        <circleGeometry args={[0.44, 40]} />
        <meshStandardMaterial map={face} roughness={0.8} transparent />
      </mesh>
      {hand(hour, 0.23, 0.035, "#1c2230", 0.004)}
      {hand(minute, 0.34, 0.024, "#1c2230", 0.008)}
      {hand(second, 0.36, 0.01, "#d1121f", 0.012)}
    </group>
  );
};

const Screens = () => {
  const { centre, focus, desk: opened, pc } = usePlace();
  const size = useThree((st) => st.size);
  const desk = screenFor(opened, size.width, size.height);
  // while one screen's computer is in use, the other two are put away
  const show = (id) => !pc && (!desk || desk === id);
  const [terminal, drawTerminal] = useCanvasTexture(640, 362, paintTerminal);
  const [projects] = useCanvasTexture(640, 362, paintProjects);
  const [editor, drawEditor] = useCanvasTexture(352, 640, paintEditor);
  const [pulls] = useCanvasTexture(736, 320, paintPulls);
  const last = useRef({ typed: -1, blink: -1 });
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    // the editor types its function, rests, then starts again
    const loop = CODE_CHARS / 14 + 3;
    const typed = Math.min(CODE_CHARS, Math.floor((t % loop) * 14));
    if (typed !== last.current.typed) {
      last.current.typed = typed;
      drawEditor(typed);
    }
    const blink = Math.floor(t * 2) % 2;
    if (blink !== last.current.blink) {
      last.current.blink = blink;
      drawTerminal(blink);
    }
  });
  return (
    <>
      {/* centre monitor: the model's own screen, with our picture just in front of it. Clicking opens the desktop. */}
      <Spot visible={show("centre")} label="Open the desktop" go={() => place.desk.open("centre")} size={[0.3, 1.45, 2.5]} dot={[0.2, 0.62, 1.12]} labelAt={[0.3, 1.0, 0]} position={[-3.775, 2.47, -1.13]}>
        <Face map={centre === "projects" ? projects : terminal} w={GLASS.centre.w} h={GLASS.centre.h} glow={focus === "centre"} />
      </Spot>
      {/* portrait monitor on the wall beside it: the projects */}
      <Spot visible={show("portrait")} label="Open the files" go={() => place.desk.open("portrait")} size={[0.3, 1.6, 0.95]} dot={[0.2, 0.72, 0.4]} labelAt={[0.3, 1.05, 0]} position={[-4.05, 2.62, 0.62]}>
        <Slab map={editor} w={GLASS.portrait.w} h={GLASS.portrait.h} />
      </Spot>
      {/* wide monitor mounted above: the status monitor */}
      <Spot visible={show("wall")} label="Open the monitor" go={() => place.desk.open("wall")} size={[0.3, 1.15, 2.5]} dot={[0.2, 0.5, 1.12]} labelAt={[0.3, 0.85, 0]} position={[-4.05, 3.95, -1.13]}>
        <Slab map={pulls} w={GLASS.wall.w} h={GLASS.wall.h} glow={focus === "wall"} />
      </Spot>
    </>
  );
};


/**
 * A whiteboard on the wall above the bed, to the right of the window. It starts with a sketch of
 * how an order travels. Clicking it brings the camera close, and then the visitor can draw on it
 * with the pointer: pick a colour and a pen size, rub out, or wipe it clean (the controls are in
 * RoomHud). The drawing is kept in this browser.
 */
const BOARD_PX = [1024, Math.round((1024 * BOARD.h) / BOARD.w)];
const BOARD_KEY = "vm.board";
const Whiteboard = () => {
  const { board: drawing, wipe } = usePlace();
  const made = useMemo(() => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = BOARD_PX;
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas, ctx: canvas.getContext("2d"), tex };
  }, []);
  useEffect(() => () => made.tex.dispose(), [made]);
  const blank = () => {
    made.ctx.fillStyle = "#f8fafc";
    made.ctx.fillRect(0, 0, ...BOARD_PX);
  };
  // first: the visitor's own drawing if there is one, else the starting sketch
  useEffect(() => {
    const starter = () => {
      const c = document.createElement("canvas");
      c.width = 816;
      c.height = 500;
      paintWhiteboard(c.getContext("2d"), 816, 500);
      blank();
      const w = BOARD_PX[0] * 0.92;
      made.ctx.drawImage(c, (BOARD_PX[0] - w) / 2, 30, w, (w * 500) / 816);
      made.tex.needsUpdate = true;
    };
    let saved = null;
    try {
      saved = localStorage.getItem(BOARD_KEY);
    } catch {
      /* private mode */
    }
    if (!saved) return starter();
    const img = new Image();
    img.onload = () => {
      made.ctx.drawImage(img, 0, 0, ...BOARD_PX);
      made.tex.needsUpdate = true;
    };
    img.onerror = starter;
    img.src = saved;
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);
  const save = () => {
    try {
      localStorage.setItem(BOARD_KEY, made.canvas.toDataURL("image/webp", 0.85));
    } catch {
      /* full or private: the drawing just isn't kept */
    }
  };
  // "Clear" in the toolbar
  const wiped = useRef(wipe);
  useEffect(() => {
    if (wipe === wiped.current) return;
    wiped.current = wipe;
    blank();
    made.tex.needsUpdate = true;
    save();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wipe]);

  const last = useRef(null);
  const point = (e) => [e.uv.x * BOARD_PX[0], (1 - e.uv.y) * BOARD_PX[1]];
  const stroke = (from, to) => {
    const { ink, pen, tool } = place.state;
    const c = made.ctx;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = tool === "eraser" ? "#f8fafc" : ink;
    c.lineWidth = tool === "eraser" ? 46 : pen;
    c.beginPath();
    c.moveTo(...from);
    c.lineTo(to[0] + 0.01, to[1] + 0.01); // a tap leaves a dot
    c.stroke();
    made.tex.needsUpdate = true;
  };
  const down = (e) => {
    e.stopPropagation();
    e.target.setPointerCapture?.(e.pointerId);
    last.current = point(e);
    stroke(last.current, last.current);
  };
  const move = (e) => {
    if (!last.current || !e.uv) return;
    e.stopPropagation();
    const p = point(e);
    stroke(last.current, p);
    last.current = p;
  };
  const up = (e) => {
    if (!last.current) return;
    e.target.releasePointerCapture?.(e.pointerId);
    last.current = null;
    save();
  };

  const face = useRef();
  // the drawing stays crisp (it is not washed out by the ceiling light) and dims with the room;
  // while someone is drawing it is fully lit
  useFrame((_, dt) => {
    if (!face.current) return;
    const want = place.state.board ? 1 : place.state.lighting === "on" ? 0.9 : 0.3;
    face.current.color.setScalar(THREE.MathUtils.damp(face.current.color.r, want, 5, dt));
  });
  useEffect(() => {
    document.body.style.cursor = drawing ? "crosshair" : "";
    return () => (document.body.style.cursor = "");
  }, [drawing]);

  const { w, h } = BOARD;
  const body = (
    <>
      {/* frame, board, pen tray, three markers */}
      <mesh position={[0, 0, -0.01]}>
        <boxGeometry args={[w + 0.1, h + 0.1, 0.05]} />
        <meshStandardMaterial color="#c9ced6" roughness={0.4} metalness={0.6} />
      </mesh>
      <mesh position={[0, 0, 0.018]} onPointerDown={drawing ? down : undefined} onPointerMove={drawing ? move : undefined} onPointerUp={drawing ? up : undefined} onPointerCancel={drawing ? up : undefined}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={face} map={made.tex} color="#e6e6e6" toneMapped={false} fog={false} />
      </mesh>
      <mesh position={[0, -h / 2 - 0.08, 0.06]}>
        <boxGeometry args={[w * 0.6, 0.04, 0.12]} />
        <meshStandardMaterial color="#aeb4bd" roughness={0.4} metalness={0.6} />
      </mesh>
      {["#ef4444", "#2563eb", "#111827"].map((c, i) => (
        <mesh key={c} position={[-0.3 + i * 0.16, -h / 2 - 0.05, 0.08]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.018, 0.018, 0.13, 8]} />
          <meshStandardMaterial color={c} roughness={0.5} />
        </mesh>
      ))}
    </>
  );
  return drawing ? (
    <group position={BOARD.at}>{body}</group>
  ) : (
    <Spot label="Draw on the whiteboard" go={() => place.board.open()} size={[w + 0.2, h + 0.2, 0.2]} dot={[w / 2, h / 2, 0.1]} labelAt={[0, h / 2 + 0.3, 0.1]} position={BOARD.at}>
      {body}
    </Spot>
  );
};

const Scene = () => {
  // tell the store once the room has really been drawn (the first frame builds its shaders)
  const drawn = useRef(0);
  useFrame(({ scene }) => {
    if (scene.fog) scene.fog = null; // never the studio's fog: it would hide everything in here
    if (drawn.current < 3 && ++drawn.current === 3) place.ready("room");
  });
  const [awake, setAwake] = useState(false);
  const s = usePlace();
  return (
    <group rotation-y={TURN}>
      <group scale={S} position={[-FEET[0] * S, -FEET[1] * S, -FEET[2] * S]}>
        <Lights />
        <Sky />
        <Model />
        <Screens />
        <OnGlass />
        <PcInside />
        <Projector awake={awake} />
        <Spot label="Enter virtual world" go={() => place.go("studio")} onOver={setAwake} size={[0.9, 1.6, 0.9]} dot={[0.42, -0.68, 0.42]} labelAt={[0, 1.0, 0]} position={[FEET[0], 2.22, FEET[2]]} />
        <Whiteboard />
        {!s.pc && <Spot label="Look inside the PC" go={() => place.pc.open()} size={[1.75, 1.75, 0.85]} dot={[0.7, 0.75, 0.45]} labelAt={[0, 1.15, 0]} position={[-3.2, 2.2, -3.18]} />}
        {s.pc && <PcParts />}
        <Shelf state={s} />
        <WallClock />
        {/* dust in the light from the window, by day */}
        {s.environment === "day" && <Sparkles count={26} scale={[2.2, 2.4, 2.2]} position={[1.35, 3.1, -2.9]} size={1.6} speed={0.12} opacity={0.45} color="#fff1cf" />}
        {!s.shelf && <Spot label="Take a book" go={() => place.shelf.open()} size={[2.5, 1.35, 1.0]} dot={[1.1, 0.5, 0.5]} labelAt={[0, 0.95, 0]} position={[SHELF.at[0], 4.75, -3.72]} />}
        <Spot label={s.lighting === "on" ? "Turn the lights off" : "Turn the lights on"} go={() => place.apply("setLighting", s.lighting === "on" ? "off" : "on")} size={[0.75, 0.85, 0.75]} dot={[0.3, 0.38, 0.38]} labelAt={[0, 0.7, 0]} position={[0.245, 1.36, -3.31]} />
        <Spot label={s.environment === "day" ? "Make it night" : "Make it day"} go={() => place.apply("setEnvironment", s.environment === "day" ? "night" : "day")} size={[2.1, 2.2, 0.3]} dot={[0.95, 1.0, 0.15]} labelAt={[0, 1.3, 0.1]} position={[1.35, 4.0, -4.2]} />
      </group>
    </group>
  );
};

// the room failed to load: tell the store, which sends the visitor back to the studio
class Guard extends Component {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidCatch(err) {
    track("vm_error", { label: `room failed: ${String(err?.message || err).slice(0, 80)}` });
    place.fail();
  }
  render() {
    return this.state.bad ? null : this.props.children;
  }
}

export default function Bedroom() {
  return (
    <Guard>
      <Scene />
    </Guard>
  );
}
