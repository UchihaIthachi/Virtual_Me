// The bookshelf. Every book can be hovered, dragged off the shelf and let go; a click, or
// letting go of it in the open, brings it up to the camera and opens it. Its pages bend as they
// turn and follow the pointer. What is written in the books is in lib/books.js, how they look in
// lib/bookPaint.js, and the buttons under the picture in ShelfTools.jsx.
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { paintCover, paintPage, paintSpine } from "../lib/bookPaint";
import { BOOKS, sheetsOf } from "../lib/books";
import { place } from "../lib/place";
import { S, SHELF } from "../lib/roomSpace";
import { track } from "../lib/track";

const BOARD_TOP = 4.13; // the shelf's wood, in model units
const FRONT = -3.4; // where the spines line up
const COVER = 0.022; // thickness of a cover
const SEG = 18; // a page bends in this many steps
const damp = THREE.MathUtils.damp;
const TAN = Math.tan((40 * Math.PI) / 360);

/** Upright phones show one page at a time; anything wider shows the two facing pages. */
export const onePage = (w, h) => w / h < 0.9;
/** which of the two facing pages a phone shows (0 left, 1 right): shared with ShelfTools.jsx */
export const phone = { side: 0 };
const hand = { d: 2 }; // how far from the camera the open book is held

const texture = (canvas, gl) => {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  return t;
};

/** A sheet of paper: a strip of quads that is bent on the CPU, with one picture on each side. */
const makeSheet = (w, h) => {
  const n = (SEG + 1) * 2;
  const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3);
  const build = (back) => {
    const g = new THREE.BufferGeometry();
    const uv = new Float32Array(n * 2);
    const ix = [];
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      uv.set([back ? 1 - u : u, 1, back ? 1 - u : u, 0], i * 4);
      if (i < SEG) {
        const a = i * 2;
        ix.push(...(back ? [a, a + 2, a + 1, a + 1, a + 2, a + 3] : [a, a + 1, a + 2, a + 1, a + 3, a + 2]));
      }
    }
    g.setAttribute("position", pos);
    g.setAttribute("color", col);
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(ix);
    return g;
  };
  return { w, h, pos, col, front: build(false), back: build(true), at: -1 };
};
/** Bend a sheet: p = 0 lies on the right, p = 1 lies on the left. The free edge trails behind. */
const bend = (sheet, p) => {
  if (Math.abs(sheet.at - p) < 0.0004) return;
  sheet.at = p;
  const { w, h, pos, col } = sheet;
  const lag = 0.45;
  let x = 0;
  let z = 0;
  const step = w / SEG;
  for (let i = 0; i <= SEG; i++) {
    const u = i / SEG;
    const k = THREE.MathUtils.clamp(p * (1 + lag) - lag * u, 0, 1);
    const a = -Math.PI * k * k * (3 - 2 * k);
    if (i) {
      x += Math.cos(a) * step;
      z -= Math.sin(a) * step;
    }
    // lying flat, a page still rises a little out of the fold
    const rise = Math.sin(Math.min(1, u * 1.6) * Math.PI) * 0.016 * Math.abs(1 - 2 * p);
    pos.setXYZ(i * 2, x, h / 2, z + rise);
    pos.setXYZ(i * 2 + 1, x, -h / 2, z + rise);
    const light = 0.68 + 0.32 * Math.abs(Math.cos(a)); // a page standing on edge gets less light
    col.setXYZ(i * 2, light, light, light);
    col.setXYZ(i * 2 + 1, light, light, light);
  }
  pos.needsUpdate = true;
  col.needsUpdate = true;
  sheet.front.computeBoundingSphere();
  sheet.back.computeBoundingSphere();
};

const Book = ({ book, slot, on, open, leaf, busy }) => {
  const [w, h, t] = book.size;
  const sheets = sheetsOf(book);
  const { gl, camera, size } = useThree();
  const root = useRef();
  const spine = useRef();
  const spineBoard = useRef();
  const front = useRef();
  const left = useRef();
  const right = useRef();
  const inner = useRef();
  const whole = useRef(); // the book's parts, drawn while it is in use
  const solid = useRef(); // one plain block, drawn while nobody is at the shelf
  const [over, setOver] = useState(false);
  const [near, setNear] = useState(false); // it has been taken out, so its pages are needed

  // --- how it looks -------------------------------------------------------------------
  // One plain material for the boards and one picture each for the spine and the front: a box with
  // a different material on every side is drawn six times, and seven books of those cost more than the room.
  const skin = useMemo(() => {
    const cloth = (map) => new THREE.MeshStandardMaterial({ map, color: "#7d7d7d", roughness: 0.62, metalness: 0.05, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.12 });
    const s = cloth(texture(paintSpine(book), gl));
    const f = cloth(texture(paintCover(book), gl));
    const plain = new THREE.MeshStandardMaterial({ color: book.kind === "manga" ? "#111111" : book.cover, roughness: 0.7 });
    const block = new THREE.MeshBasicMaterial({ color: book.kind === "blueprint" ? "#123f80" : "#e9e0cd", toneMapped: false, fog: false });
    return { s, f, plain, block };
  }, [book, gl]);
  useEffect(
    () => () => {
      [skin.s, skin.f].forEach((m) => {
        m.map.dispose();
        m.dispose();
      });
      skin.plain.dispose();
      skin.block.dispose();
    },
    [skin],
  );
  useEffect(() => {
    if (open) setNear(true);
    else if (near) {
      const id = setTimeout(() => setNear(false), 1600); // back on the shelf: let its pages go
      return () => clearTimeout(id);
    }
    return undefined;
  }, [open, near]);

  // the paper between the covers; sheet 0 and the last one are the covers' insides
  const pages = useMemo(() => {
    if (!near) return null;
    return Array.from({ length: sheets }, () => {
      const sheet = makeSheet(w * 0.97, h * 0.965);
      const mat = () => new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true, toneMapped: false, fog: false });
      return { ...sheet, a: mat(), b: mat() };
    });
  }, [near, sheets, w, h]);
  useEffect(
    () => () =>
      pages?.forEach((p) => {
        p.front.dispose();
        p.back.dispose();
        [p.a, p.b].forEach((m) => {
          m.map?.dispose();
          m.dispose();
        });
      }),
    [pages],
  );
  // draw a page's picture shortly before it is needed: one per frame, so turning never stutters
  const wanted = useRef([]);
  useEffect(() => {
    if (!pages || !open) return;
    const list = [];
    const ask = (i) => {
      if (i < 0 || i >= sheets) return;
      if (i > 0 && !pages[i].a.map) list.push([i, "a", book.sides[i * 2 - 1], false, i * 2]);
      if (i < sheets - 1 && !pages[i].b.map) list.push([i, "b", book.sides[i * 2], true, i * 2 + 1]);
    };
    const l = Math.max(1, leaf);
    [l - 1, l, l + 1, l - 2].forEach(ask);
    wanted.current = list;
  }, [pages, open, leaf, book, sheets]);

  // --- how it moves -------------------------------------------------------------------
  const turned = useRef(Array.from({ length: sheets }, () => 0));
  const pull = useRef(null); // a page held by the pointer: { sheet, p }
  const grab = useRef(null); // the whole book held by the pointer: { x, y (page), moved, at }
  const seen = useRef(0); // seconds since it was picked: it opens once it has arrived
  const tmp = useMemo(() => ({ pos: new THREE.Vector3(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), pq: new THREE.Quaternion(), dir: new THREE.Vector3(), e: new THREE.Euler(), ray: new THREE.Raycaster(), plane: new THREE.Plane(), hit: new THREE.Vector3(), n: new THREE.Vector3() }), []);
  const home = useMemo(() => new THREE.Vector3(slot, BOARD_TOP + h / 2, FRONT), [slot, h]);
  const started = useRef(false);

  useFrame((st, dt0) => {
    const g = root.current;
    if (!g) return;
    const dt = Math.min(dt0, 0.05);
    if (!started.current) {
      started.current = true;
      g.position.copy(home);
      g.rotation.set(0, Math.PI / 2, 0);
    }
    const next = wanted.current.shift();
    if (next && pages) {
      const [i, side, what, isLeft, folio] = next;
      const m = pages[i][side];
      m.map = texture(paintPage(book, what, isLeft, folio, size.height * gl.getPixelRatio() > 1100 ? 1500 : 1200), gl);
      m.needsUpdate = true;
    }
    // from across the room a book is a block with a spine: 2 draws in place of 7
    const far = !on && !open && !grab.current && Math.abs(g.position.z - home.z) < 0.01;
    whole.current.visible = !far;
    solid.current.visible = far;
    seen.current = open ? seen.current + dt : 0;
    const arrived = open && seen.current > 0.45;

    // where it should be
    const single = onePage(size.width, size.height);
    g.parent.getWorldQuaternion(tmp.pq).invert();
    let pace = 7;
    if (open) {
      const cols = single ? 1 : 2;
      const d = Math.max((h * S) / (2 * TAN * 0.74), (cols * w * S) / (2 * TAN * (size.width / size.height) * 0.92));
      hand.d = d;
      camera.getWorldDirection(tmp.dir);
      tmp.pos.copy(camera.position).addScaledVector(tmp.dir, d);
      // a little above the middle, clear of the buttons; on a phone, slide to the page being read
      const up = tmp.n.set(0, 1, 0).applyQuaternion(camera.quaternion);
      tmp.pos.addScaledVector(up, d * TAN * 0.07);
      g.parent.worldToLocal(tmp.pos);
      tmp.q.copy(tmp.pq).multiply(camera.quaternion);
      // it leans a little toward the pointer, like something held
      if (!single) tmp.q.multiply(tmp.q2.setFromEuler(tmp.e.set(-st.pointer.y * 0.05, st.pointer.x * 0.08, 0)));
      pace = 5.5;
    } else if (grab.current?.at) {
      tmp.pos.copy(grab.current.at);
      // turned enough to show its cover, and swinging with the movement
      const swing = THREE.MathUtils.clamp((tmp.pos.x - g.position.x) * 1.6, -0.5, 0.5);
      tmp.q.setFromEuler(tmp.e.set(0.12, 0.55, -swing));
      pace = 13;
    } else {
      tmp.pos.copy(home);
      if (over && on && !busy) tmp.pos.z += 0.2;
      tmp.q.setFromEuler(tmp.e.set(over && on && !busy ? 0.1 : 0, Math.PI / 2, 0, "XYZ"));
    }
    const k = 1 - Math.exp(-dt * pace);
    // out: forward first; back: into line first, so books don't pass through each other
    const out = open || grab.current;
    g.position.z += (tmp.pos.z - g.position.z) * (1 - Math.exp(-dt * (out ? pace * 1.8 : pace * 0.8)));
    g.position.x += (tmp.pos.x - g.position.x) * k;
    g.position.y += (tmp.pos.y - g.position.y) * k;
    g.quaternion.slerp(tmp.q, k);

    // pages
    const target = arrived ? leaf : 0;
    let sum = 0;
    for (let i = 0; i < sheets; i++) {
      const held = pull.current?.sheet === i;
      const want = held ? pull.current.p : i < target ? 1 : 0;
      let p = damp(turned.current[i], want, held ? 22 : open ? 5.2 : 11, dt);
      if (Math.abs(p - want) < 0.002) p = want;
      turned.current[i] = p;
      sum += p;
    }
    // heights of the paper on each side. A sheet lies on what is left of its pile, so the piles stop
    // exactly at the topmost sheet that rests on them, never at one that is on its way over
    const inside = t - 2 * COVER;
    const floor = -t / 2 + COVER;
    const R = (i) => (inside * (sheets - 1 - i)) / (sheets - 1);
    const L = (i) => (inside * Math.max(0, i - 1)) / (sheets - 1);
    let resting = 0; // first sheet still lying on the right
    while (resting < sheets - 1 && turned.current[resting] > 0.001) resting++;
    let done = 0; // how many lie on the left
    while (done < sheets && turned.current[done] > 0.999) done++;
    if (pages)
      pages.forEach((sheet, i) => {
        const m = sheet.group;
        if (!m) return;
        const p = turned.current[i];
        m.visible = sum > 0.001 && i >= done - 1 && i <= resting;
        if (!m.visible) return;
        m.position.z = floor + THREE.MathUtils.lerp(i === 0 ? inside + 0.001 : R(i), L(i + 1), p) + 0.006;
        bend(sheet, p);
      });
    const p0 = turned.current[0];
    // the front cover is a stiff board: it swings as one piece
    front.current.rotation.y = -Math.PI * p0;
    front.current.position.z = THREE.MathUtils.lerp(t / 2, -t / 2, p0);
    // the spine lies down as the book opens
    const flat = Math.min(1, sum);
    spine.current.rotation.y = (-Math.PI / 2) * (1 - flat);
    spine.current.position.z = (-t / 2 + COVER / 2) * flat;
    spineBoard.current.rotation.y = spine.current.rotation.y;
    spineBoard.current.position.z = spine.current.position.z;
    // the paper still to read on the right, the paper already read on the left
    const r = Math.max(0.0001, R(resting));
    const l = Math.max(0.0001, L(done));
    right.current.scale.z = r;
    right.current.position.z = -t / 2 + COVER + r / 2;
    left.current.scale.z = l;
    left.current.position.z = -t / 2 + COVER + l / 2;
    left.current.visible = l > 0.001;
    // closed, the book is centred on itself; open, on its fold; on a phone, on the page being read
    const centre = open ? (single && arrived ? (phone.side ? -w / 2 : w / 2) : (-w / 2) * (1 - Math.min(1, sum))) : 0;
    // a thick book pressed open is flatter
    inner.current.scale.z = damp(inner.current.scale.z, open && sum > 0.3 ? 0.5 : 1, 5, dt);
    inner.current.position.x = damp(inner.current.position.x, centre, 7, dt);

    // light: in the hands it is well lit, on the shelf it follows the room
    const dim = place.state.lighting === "on" ? 0.04 : 0.02;
    const want = open || grab.current ? 0.32 : over && on ? 0.22 : dim;
    [skin.s, skin.f].forEach((m) => (m.emissiveIntensity = damp(m.emissiveIntensity, want, 6, dt)));
    skin.block.color.set(book.kind === "blueprint" ? "#123f80" : "#e9e0cd").multiplyScalar(open || grab.current ? 1 : place.state.lighting === "on" ? 0.8 : 0.22);
  });

  // --- the pointer --------------------------------------------------------------------
  const hover = (v) => {
    setOver(v);
    if (on) document.body.style.cursor = v ? (open ? "pointer" : "grab") : "";
  };
  useEffect(() => {
    if (!on) setOver(false);
  }, [on]);
  /** Hold the whole book: it follows the pointer in front of the shelf. */
  const hold = (e) => {
    e.stopPropagation();
    if (busy) return;
    const start = { x: e.clientX, y: e.clientY };
    grab.current = { moved: false, at: null };
    document.body.style.cursor = "grabbing";
    const rect = gl.domElement.getBoundingClientRect();
    const move = (ev) => {
      if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 7) grab.current.moved = true;
      if (!grab.current.moved) return;
      tmp.ray.setFromCamera({ x: ((ev.clientX - rect.left) / rect.width) * 2 - 1, y: 1 - ((ev.clientY - rect.top) / rect.height) * 2 }, camera);
      // a plane in front of the shelf, facing the room
      const p = root.current.parent;
      tmp.plane.setFromNormalAndCoplanarPoint(tmp.n.set(0, 0, 1).transformDirection(p.matrixWorld), p.localToWorld(tmp.hit.set(0, 0, FRONT + 0.55)));
      if (tmp.ray.ray.intersectPlane(tmp.plane, tmp.hit)) grab.current.at = p.worldToLocal(tmp.hit).clone().add(tmp.n.set(-w * 0.4, 0, 0));
    };
    const up = (ev) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      document.body.style.cursor = "";
      const { moved, at } = grab.current;
      grab.current = null;
      // a click opens it; so does letting go of it in the open. Near its place it slides back in
      const away = at ? Math.hypot(at.x + w * 0.4 - slot, at.y - home.y) : 0;
      if (ev.type !== "pointercancel" && (!moved || away > 0.42)) {
        track("room", { label: `Book · ${book.name}`, target: "bookshelf" });
        phone.side = 0;
        place.shelf.pick(book.id);
      }
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };
  /** Hold a page: the right one is pulled to the left, the left one back to the right. */
  const turn = (e) => {
    e.stopPropagation();
    const isRight = inner.current.worldToLocal(tmp.hit.copy(e.point)).x > 0;
    const sheet = isRight ? leaf : leaf - 1;
    const can = isRight ? leaf < sheets - 1 : leaf > 1;
    const x0 = e.clientX;
    let dx = 0;
    const reach = Math.min(size.width * 0.45, 420);
    const amount = () => THREE.MathUtils.clamp((isRight ? -dx : dx) / reach, 0, 1);
    const single = onePage(size.width, size.height);
    const move = (ev) => {
      dx = ev.clientX - x0;
      if (can && !single) pull.current = { sheet, p: isRight ? amount() : 1 - amount() };
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      pull.current = null;
      if (single) {
        // a swipe or a tap goes on to the next page, one side at a time
        if (Math.abs(dx) < 8 || dx < -30) step(1);
        else if (dx > 30) step(-1);
      } else if (can && (Math.abs(dx) < 6 || amount() > 0.22)) place.shelf.turn(leaf + (isRight ? 1 : -1));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  return (
    <group
      ref={root}
      onPointerOver={(e) => {
        if (!on) return;
        e.stopPropagation();
        hover(true);
      }}
      onPointerOut={() => hover(false)}
      onPointerDown={on ? (open ? (leaf ? turn : undefined) : hold) : undefined}
    >
      <group ref={inner}>
        <mesh ref={solid} position={[w / 2, 0, 0]} material={skin.plain} visible={false}>
          <boxGeometry args={[w, h, t]} />
        </mesh>
        <group ref={spine}>
          <mesh position={[0, 0, COVER / 2 + 0.0015]} material={skin.s}>
            <planeGeometry args={[t, h]} />
          </mesh>
        </group>
        <group ref={whole}>
          {/* front cover, hinged at the spine */}
          <group ref={front} position={[0, 0, t / 2]}>
            <mesh position={[w / 2, 0, -COVER / 2]} material={skin.plain}>
              <boxGeometry args={[w, h, COVER]} />
            </mesh>
            <mesh position={[w / 2, 0, 0.0015]} material={skin.f}>
              <planeGeometry args={[w, h]} />
            </mesh>
          </group>
          <mesh position={[w / 2, 0, -t / 2 + COVER / 2]} material={skin.plain}>
            <boxGeometry args={[w, h, COVER]} />
          </mesh>
          <mesh ref={spineBoard} material={skin.plain}>
            <boxGeometry args={[t, h, COVER]} />
          </mesh>
          <mesh ref={right} position={[w * 0.485, 0, 0]} material={skin.block}>
            <boxGeometry args={[w * 0.965, h * 0.96, 1]} />
          </mesh>
          <mesh ref={left} position={[-w * 0.485, 0, 0]} material={skin.block}>
            <boxGeometry args={[w * 0.965, h * 0.96, 1]} />
          </mesh>
        </group>
        {pages?.map((p, i) => (
          <group key={i} ref={(g) => (p.group = g)} visible={false}>
            <mesh geometry={p.front} material={p.a} visible={i > 0} />
            <mesh geometry={p.back} material={p.b} visible={i < sheets - 1} />
          </group>
        ))}
      </group>
    </group>
  );
};

/** One page forward or back; on a phone that is one side, elsewhere one opening. */
export const step = (n) => {
  const { leaf } = place.state;
  if (!onePage(window.innerWidth, window.innerHeight)) return place.shelf.turn(leaf + n);
  const book = BOOKS.find((b) => b.id === place.state.book);
  if (!book) return undefined;
  const at = (leaf - 1) * 2 + phone.side + n;
  if (at < 0 || at >= book.sides.length) return undefined;
  phone.side = at % 2;
  return place.shelf.turn(Math.floor(at / 2) + 1);
};

export const Shelf = ({ state }) => {
  const { shelf: on, book: open, leaf } = state;
  // the books stand side by side with a hair of space, centred on the shelf
  const slots = useMemo(() => {
    const gap = 0.035;
    const wide = BOOKS.reduce((n, b) => n + b.size[2] + gap, -gap);
    let x = SHELF.at[0] - wide / 2;
    return BOOKS.map((b) => {
      const at = x + b.size[2] / 2;
      x += b.size[2] + gap;
      return at;
    });
  }, []);
  const shade = useRef();
  const lamp = useRef();
  const camera = useThree((st) => st.camera);
  const dir = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    // while a book is read, the shelf behind it goes dark
    const m = shade.current;
    m.material.opacity = damp(m.material.opacity, open ? 0.72 : 0, 5, dt);
    m.visible = m.material.opacity > 0.01;
    if (m.visible) {
      camera.getWorldDirection(dir);
      m.position.copy(camera.position).addScaledVector(dir, hand.d + 0.4);
      m.parent.worldToLocal(m.position);
      m.parent.getWorldQuaternion(m.quaternion).invert().multiply(camera.quaternion);
    }
    lamp.current.intensity = damp(lamp.current.intensity, on ? 1.3 : place.state.lighting === "on" ? 0.4 : 1.6, 4, dt);
  });
  useEffect(() => () => (document.body.style.cursor = ""), []);
  return (
    <group>
      {BOOKS.map((b, i) => (
        <Book key={b.id} book={b} slot={slots[i]} on={on} open={open === b.id} leaf={open === b.id ? leaf : 0} busy={!!open && open !== b.id} />
      ))}
      {/* a small warm light on the row, brighter while someone is choosing */}
      <pointLight ref={lamp} color="#ffd9a0" intensity={2} distance={4} decay={1.6} position={[SHELF.at[0], 5.4, -2.9]} />
      <mesh ref={shade} visible={false} renderOrder={1}>
        <planeGeometry args={[30, 30]} />
        <meshBasicMaterial color="#05070c" transparent opacity={0} depthWrite={false} toneMapped={false} fog={false} />
      </mesh>
    </group>
  );
};
