// A developer's workspace behind the avatar: desk with two live screens, a
// whiteboard, a server rack and a neon prompt. Everything is built from boxes and
// drawn-on-canvas textures, so nothing is downloaded. Five things are doors:
// hover shows a label, a click opens that part of the portfolio in a new tab.
//
// Cost: about 35 draw calls, no shadows, two small textures redrawn a few times
// a second. Experience.jsx leaves the room out on the lowest quality step, in the
// corner bubble, and with ?room=0.
import { Html } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { track } from "../lib/track";

const SITE = "https://harshanalf.netlify.app";
const MONO = '600 22px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const C = { bg: "#0b1020", dim: "#64748b", text: "#e2e8f0", green: "#34d399", blue: "#7dd3fc", amber: "#fbbf24", pink: "#f472b6", violet: "#a78bfa" };

/** A canvas you can draw on, as a texture. `paint(ctx, w, h, state)` draws it. */
function useCanvasTexture(w, h, paint) {
  const made = useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return { ctx, texture };
  }, [w, h]);
  const draw = (state) => {
    paint(made.ctx, w, h, state);
    made.texture.needsUpdate = true;
  };
  useEffect(() => {
    draw(0);
    return () => made.texture.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [made]);
  return [made.texture, draw];
}

// --- what is on the screens ------------------------------------------------

// A small Go function (the idea behind a real merged change: count only ready pods), typed out again and again. [text, colour] pieces per line.
const CODE = [
  [["// count only the pods that can serve", C.dim]],
  [["func ", C.pink], ["readyPods", C.blue], ["(pods []Pod) ", C.text], ["int", C.amber], [" {", C.text]],
  [["    n := ", C.text], ["0", C.amber]],
  [["    for ", C.pink], ["_, p := ", C.text], ["range ", C.pink], ["pods {", C.text]],
  [["        if ", C.pink], ["p.Running && p.Ready {", C.text]],
  [["            n++", C.text]],
  [["        }", C.text]],
  [["    }", C.text]],
  [["    return ", C.pink], ["n", C.text]],
  [["}", C.text]],
];
const CODE_CHARS = CODE.reduce((n, line) => n + line.reduce((m, [t]) => m + t.length, 0), 0);

function paintEditor(ctx, w, h, typed) {
  const tall = h > w; // the portrait monitor: smaller type, more air between lines
  const step = tall ? 44 : 31;
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#111833";
  ctx.fillRect(0, 0, w, 40);
  ctx.font = tall ? MONO.replace("22px", "17px") : MONO;
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.dim;
  ctx.fillText("scaler.go", 60, 21);
  [C.pink, C.amber, C.green].forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(18 + i * 14, 20, 4.5, 0, Math.PI * 2);
    ctx.fill();
  });
  let left = typed;
  let cursor = null;
  CODE.forEach((line, row) => {
    const y = (tall ? 90 : 72) + row * step;
    ctx.fillStyle = "#334155";
    ctx.fillText(String(row + 1).padStart(2, " "), 12, y);
    let x = tall ? 46 : 62;
    for (const [text, colour] of line) {
      if (left <= 0) break;
      const part = text.slice(0, left);
      ctx.fillStyle = colour;
      ctx.fillText(part, x, y);
      x += ctx.measureText(part).width;
      left -= part.length;
      cursor = [x, y];
    }
  });
  if (cursor && typed < CODE_CHARS) {
    ctx.fillStyle = C.green;
    ctx.fillRect(cursor[0] + 2, cursor[1] - 12, 11, 24);
  }
}

// Real merged work, as a git log. The short ids are only decoration.
const LOG = [
  ["*", "", "jaeger: bound the tool-name label", C.green],
  ["*", "", "camel-k: NATS JetStream scaler", C.green],
  ["| *", "", "banyandb: accept any-case bearer", C.violet],
  ["|/", "", "", C.violet],
  ["*", "", "keda: onlyReadyPods option", C.green],
  ["*", "", "kgateway: build_info metric", C.green],
];

function paintTerminal(ctx, w, h, blink) {
  ctx.fillStyle = "#060912";
  ctx.fillRect(0, 0, w, h);
  ctx.font = MONO;
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.green;
  ctx.fillText("~/open-source $", 16, 30);
  ctx.fillStyle = C.text;
  ctx.fillText("git log --graph --format=%s", 232, 30);
  LOG.forEach(([graph, id, msg, colour], i) => {
    const y = 76 + i * 34;
    ctx.fillStyle = colour;
    ctx.fillText(graph, 16, y);
    // no commit ids: made-up hashes would look like real ones
    ctx.fillStyle = C.text;
    ctx.fillText(msg, id ? 174 : 70, y);
  });
  const y = 76 + LOG.length * 34 + 6;
  ctx.fillStyle = C.green;
  ctx.fillText("~/open-source $", 16, y);
  if (blink) ctx.fillRect(232, y - 12, 11, 24);
}

function paintBoard(ctx, w, h) {
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(0, 0, w, h);
  const marker = (colour, width = 5) => {
    ctx.strokeStyle = colour;
    ctx.fillStyle = colour;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  };
  const box = (x, y, bw, bh, label, colour) => {
    marker(colour);
    ctx.beginPath();
    ctx.roundRect(x, y, bw, bh, 14);
    ctx.stroke();
    ctx.font = '600 30px "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, x + bw / 2, y + bh / 2 + 2);
  };
  const arrow = (x1, y1, x2, colour) => {
    marker(colour, 4);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y1);
    ctx.moveTo(x2 - 14, y1 - 10);
    ctx.lineTo(x2, y1);
    ctx.lineTo(x2 - 14, y1 + 10);
    ctx.stroke();
  };
  marker("#dc2626");
  ctx.font = '700 40px "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText("How an order travels", 40, 58);
  ctx.fillRect(40, 86, 392, 4);
  box(40, 150, 170, 84, "broker", "#1d4ed8");
  arrow(222, 192, 286, "#0f172a");
  box(298, 150, 190, 84, "gateway", "#1d4ed8");
  arrow(500, 192, 564, "#0f172a");
  box(576, 150, 200, 84, "exchange", "#1d4ed8");
  marker("#0f172a", 3);
  ctx.font = '500 24px "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
  ctx.textAlign = "center";
  ctx.fillText("order", 254, 166);
  ctx.fillText("FIX", 532, 166);
  ctx.fillText("fills come back the same way", 408, 276);
  // sticky notes
  [
    ["#fde68a", 60, "open source", "KEDA, Jaeger"],
    ["#bbf7d0", 300, "ship small", "test first"],
    ["#fbcfe8", 540, "read the", "code"],
  ].forEach(([colour, x, a, b]) => {
    ctx.fillStyle = colour;
    ctx.fillRect(x, 330, 200, 130);
    ctx.fillStyle = "#0f172a";
    ctx.font = '600 26px "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
    ctx.fillText(a, x + 100, 378);
    ctx.fillText(b, x + 100, 416);
  });
}

function paintNeon(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  ctx.font = '700 58px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = C.green;
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#a7f3d0";
  ctx.fillText('$ git commit -m "ship it"', w / 2, h / 2);
  ctx.fillText('$ git commit -m "ship it"', w / 2, h / 2);
}

const paintPlaque = (label) => (ctx, w, h) => {
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, w - 6, h - 6);
  ctx.font = '700 46px ui-monospace, "SF Mono", Menlo, Consolas, monospace';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = C.text;
  ctx.fillText(label, w / 2, h / 2 + 2);
};

// --- pieces ------------------------------------------------------------------

const dark = { color: "#151a24", roughness: 0.7, metalness: 0.3 };
const Screen = ({ map, w, h, ...rest }) => (
  <mesh {...rest}>
    <planeGeometry args={[w, h]} />
    <meshBasicMaterial map={map} toneMapped={false} fog={false} />
  </mesh>
);

/** Something you can click: grows a little, shows a label, opens `href` in a new tab. */
const Door = ({ label, href, labelAt = [0, 0.4, 0], children, ...rest }) => {
  const [over, setOver] = useState(false);
  const group = useRef();
  useEffect(() => () => (document.body.style.cursor = ""), []);
  useFrame((_, dt) => {
    if (!group.current) return;
    const s = THREE.MathUtils.damp(group.current.scale.x, over ? 1.05 : 1, 10, dt);
    group.current.scale.setScalar(s);
  });
  return (
    <group
      ref={group}
      {...rest}
      onPointerOver={(e) => {
        e.stopPropagation();
        setOver(true);
        document.body.style.cursor = "pointer";
      }}
      onPointerOut={() => {
        setOver(false);
        document.body.style.cursor = "";
      }}
      onClick={(e) => {
        e.stopPropagation();
        track("room", { label, target: href });
        window.open(href, "_blank", "noopener,noreferrer");
      }}
    >
      {children}
      {over && (
        <Html center position={labelAt} style={{ pointerEvents: "none" }} zIndexRange={[5, 0]}>
          <div
            style={{
              whiteSpace: "nowrap",
              font: '600 13px system-ui, -apple-system, "Segoe UI", sans-serif',
              color: "#0b1020",
              background: "#a7f3d0",
              padding: "6px 12px",
              borderRadius: 999,
              boxShadow: "0 6px 20px rgba(0,0,0,.45)",
            }}
          >
            {label} ↗
          </div>
        </Html>
      )}
    </group>
  );
};

const Monitor = ({ map, w = 0.92, h = 0.55, ...rest }) => (
  <group {...rest}>
    <mesh position={[0, 0, -0.015]}>
      <boxGeometry args={[w, h, 0.03]} />
      <meshStandardMaterial {...dark} />
    </mesh>
    <Screen map={map} w={w - 0.05} h={h - 0.05} position={[0, 0, 0.002]} />
    <mesh position={[0, -h / 2 - 0.06, -0.03]}>
      <boxGeometry args={[0.05, 0.14, 0.03]} />
      <meshStandardMaterial {...dark} />
    </mesh>
    <mesh position={[0, -h / 2 - 0.13, -0.02]}>
      <boxGeometry args={[0.3, 0.012, 0.18]} />
      <meshStandardMaterial {...dark} />
    </mesh>
  </group>
);

/** Server rack with rows of lights that blink out of step. */
const Rack = (props) => {
  const leds = useRef();
  const colour = useMemo(() => new THREE.Color(), []);
  const COLS = 4;
  const ROWS = 9;
  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < COLS * ROWS; i++) {
      m.setPosition(-0.2 + (i % COLS) * 0.055, 0.72 - Math.floor(i / COLS) * 0.18, 0.306);
      leds.current.setMatrixAt(i, m);
    }
    leds.current.instanceMatrix.needsUpdate = true;
  }, []);
  const last = useRef(-1);
  useFrame((st) => {
    const step = Math.floor(st.clock.elapsedTime * 5);
    if (step === last.current || !leds.current) return;
    last.current = step;
    for (let i = 0; i < COLS * ROWS; i++) {
      const r = Math.sin(i * 12.9898 + step * 78.233) * 43758.5453;
      const on = r - Math.floor(r);
      colour.set(on > 0.82 ? C.amber : on > 0.3 ? C.green : "#0f3d2e");
      leds.current.setColorAt(i, colour);
    }
    leds.current.instanceColor.needsUpdate = true;
  });
  return (
    <group {...props}>
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[0.62, 1.9, 0.6]} />
        <meshStandardMaterial {...dark} color="#0d1119" />
      </mesh>
      {Array.from({ length: ROWS }, (_, r) => (
        <mesh key={r} position={[0, 0.72 - r * 0.18, 0.302]}>
          <boxGeometry args={[0.54, 0.13, 0.008]} />
          <meshStandardMaterial color="#1b2230" roughness={0.5} metalness={0.6} />
        </mesh>
      ))}
      <instancedMesh ref={leds} args={[undefined, undefined, COLS * ROWS]}>
        <boxGeometry args={[0.022, 0.022, 0.006]} />
        <meshBasicMaterial toneMapped={false} fog={false} />
      </instancedMesh>
    </group>
  );
};

export const Room = () => {
  const [editor, drawEditor] = useCanvasTexture(400, 704, paintEditor); // portrait
  const [terminal, drawTerminal] = useCanvasTexture(704, 400, paintTerminal);
  const [board] = useCanvasTexture(816, 500, paintBoard);
  const [neon] = useCanvasTexture(1024, 128, paintNeon);
  const [github] = useCanvasTexture(384, 128, paintPlaque("GitHub"));
  const [linkedin] = useCanvasTexture(384, 128, paintPlaque("LinkedIn"));

  // the editor types its function, rests, and starts again; the terminal cursor blinks
  const at = useRef({ typed: -1, blink: -1 });
  const sign = useRef();
  useFrame((st) => {
    const t = st.clock.elapsedTime;
    const typed = Math.min(CODE_CHARS, Math.floor((t * 16) % (CODE_CHARS + 70)));
    if (typed !== at.current.typed) {
      at.current.typed = typed;
      drawEditor(typed);
    }
    const blink = Math.floor(t * 2) % 2;
    if (blink !== at.current.blink) {
      at.current.blink = blink;
      drawTerminal(blink);
    }
    // the neon sign breathes, with a rare flicker
    if (sign.current) sign.current.opacity = 0.88 + Math.sin(t * 1.7) * 0.08 - (Math.sin(t * 23) > 0.995 ? 0.5 : 0);
  });

  // Layout: the avatar's own hologram panels float at head height on both sides, so
  // the workspace sits outside them. Desk and rack to the left, whiteboard on a stand
  // to the right, the neon prompt high on the wall. Both sides are turned inward.
  return (
    <group>
      {/* back wall, behind the light halo */}
      <mesh position={[0, 2.2, -3.45]}>
        <planeGeometry args={[13, 4.6]} />
        <meshStandardMaterial color="#0c1017" roughness={0.95} metalness={0} />
      </mesh>
      <pointLight position={[-2.4, 1.8, -1.7]} intensity={0.9} distance={3.4} color="#7dd3fc" />
      <pointLight position={[2.5, 2.1, -1.7]} intensity={0.8} distance={3.4} color="#fde68a" />

      {/* neon prompt, high on the wall */}
      <mesh position={[0, 2.72, -3.38]}>
        <planeGeometry args={[2.3, 0.29]} />
        <meshBasicMaterial ref={sign} map={neon} transparent depthWrite={false} toneMapped={false} fog={false} />
      </mesh>

      {/* desk, left */}
      <group position={[-2.3, 0, -2.4]} rotation-y={0.45}>
        <mesh position={[0, 0.75, 0]}>
          <boxGeometry args={[2.1, 0.05, 0.8]} />
          <meshStandardMaterial color="#1c222e" roughness={0.6} metalness={0.2} />
        </mesh>
        {[-1, 1].map((x) => (
          <mesh key={x} position={[x, 0.36, 0]}>
            <boxGeometry args={[0.05, 0.73, 0.75]} />
            <meshStandardMaterial {...dark} />
          </mesh>
        ))}
        {/* light strip under the desk edge */}
        <mesh position={[0, 0.715, 0.39]}>
          <boxGeometry args={[2, 0.012, 0.012]} />
          <meshBasicMaterial color={C.green} toneMapped={false} fog={false} />
        </mesh>
        {/* keyboard, mug, tower */}
        <mesh position={[0.05, 0.785, 0.22]} rotation-x={-0.06}>
          <boxGeometry args={[0.5, 0.018, 0.16]} />
          <meshStandardMaterial color="#232b3a" roughness={0.5} />
        </mesh>
        <mesh position={[-0.45, 0.83, 0.2]}>
          <cylinderGeometry args={[0.04, 0.035, 0.1, 16]} />
          <meshStandardMaterial color="#f8fafc" roughness={0.4} />
        </mesh>
        <mesh position={[-0.72, 0.22, 0.05]}>
          <boxGeometry args={[0.2, 0.44, 0.45]} />
          <meshStandardMaterial {...dark} color="#0d1119" />
        </mesh>
        <mesh position={[-0.72, 0.22, 0.277]}>
          <boxGeometry args={[0.012, 0.36, 0.004]} />
          <meshBasicMaterial color={C.blue} toneMapped={false} fog={false} />
        </mesh>

        {/* one wide screen and one turned on its side, the way developers set them up */}
        <Door label="Career as a git log" href={`${SITE}/journey?mode=dev`} position={[0.02, 1.18, -0.14]} rotation-y={0.08} labelAt={[0, 0.38, 0]}>
          <Monitor map={terminal} />
        </Door>
        <Door label="Projects" href={`${SITE}/portfolio#projects`} position={[0.78, 1.34, -0.1]} rotation-y={-0.3} labelAt={[0, 0.56, 0]}>
          <Monitor map={editor} w={0.52} h={0.88} />
        </Door>
      </group>

      {/* server rack, behind the desk */}
      <Rack position={[-4.0, 0.95, -2.85]} rotation-y={0.6} />

      {/* whiteboard on a stand, right */}
      <group position={[2.75, 0, -2.35]} rotation-y={-0.5}>
        {[-0.72, 0.72].map((x) => (
          <mesh key={x} position={[x, 0.95, -0.03]}>
            <boxGeometry args={[0.04, 1.9, 0.04]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.7} />
          </mesh>
        ))}
        {[-0.72, 0.72].map((x) => (
          <mesh key={x} position={[x, 0.02, 0]}>
            <boxGeometry args={[0.05, 0.04, 0.6]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.7} />
          </mesh>
        ))}
        <Door label="Open source, explained" href={`${SITE}/open-source`} position={[0, 1.6, 0]} labelAt={[0, 0.62, 0]}>
          <mesh position={[0, 0, -0.012]}>
            <boxGeometry args={[1.6, 1.0, 0.02]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh>
            <planeGeometry args={[1.52, 0.93]} />
            <meshBasicMaterial map={board} toneMapped={false} />
          </mesh>
          {/* marker tray */}
          <mesh position={[0, -0.53, 0.03]}>
            <boxGeometry args={[0.7, 0.02, 0.06]} />
            <meshStandardMaterial color="#94a3b8" roughness={0.4} metalness={0.7} />
          </mesh>
        </Door>
        {/* name plates under the board: words, not logos */}
        <Door label="GitHub" href="https://github.com/UchihaIthachi" position={[-0.36, 0.82, 0]} labelAt={[0, 0.2, 0]}>
          <Screen map={github} w={0.6} h={0.2} />
        </Door>
        <Door label="LinkedIn" href="https://www.linkedin.com/in/harshana-lakshara/" position={[0.36, 0.82, 0]} labelAt={[0, 0.2, 0]}>
          <Screen map={linkedin} w={0.6} h={0.2} />
        </Door>
      </group>

      {/* a plant, so it is not all machines */}
      <group position={[4.15, 0, -2.75]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.15, 0.11, 0.32, 14]} />
          <meshStandardMaterial color="#3f3a36" roughness={0.9} />
        </mesh>
        {[
          [0, 0.62, 0, 0.3, 0.62],
          [0.12, 0.5, 0.05, 0.2, 0.42],
          [-0.11, 0.48, -0.04, 0.18, 0.38],
        ].map(([x, y, z, r, h], i) => (
          <mesh key={i} position={[x, y, z]}>
            <coneGeometry args={[r * 0.5, h, 7]} />
            <meshStandardMaterial color="#166534" roughness={0.8} flatShading />
          </mesh>
        ))}
      </group>
    </group>
  );
};

// shared with the bedroom scene (components/Bedroom.jsx)
export { C, MONO, SITE, LOG, CODE_CHARS, useCanvasTexture, paintEditor, paintTerminal, paintBoard as paintWhiteboard };
