import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, CanvasTexture, MeshBasicMaterial, PlaneGeometry, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { SERVICES } from '../lib/services';
import { Contact, Model } from './Model';
import { Copies, KINDS, Many, building, sizeOfKind } from './blocks';
import { once, seeded, softSpot } from './materials';
import { Crowd, Outlet, palm, planter } from './outlets';
import { Walker } from './people';
import { Sky } from './sky';
import { LightPool, Sea, lampPost, tree } from './street';
import { TOPS, upperOf } from './uppers';
import { Vehicle } from './vehicles';

/*
 * A city by the sea. Blocks stand in columns and rows with streets between them. The seven services
 * have the middle nine blocks, with a park and a square among them, and everything else is town.
 */
const PITCH = [9.4, 8.2];
const BLOCK = [7.4, 6.2];
const COLUMNS = [-4, 4];
const ROWS = [-6, 1];
const SHORE = ROWS[1] * PITCH[1] + BLOCK[1] / 2 + 2; // Where the road along the sea ends.
const HOMES = { Stay: [-1, -1], Shopping: [0, -1], Pharmacy: [1, -1], Food: [-1, 0], HomeService: [1, 0], Grocery: [-1, 1], Ride: [1, 1] };
const FRONT = 1.85; // From the middle of a block to the middle of the building on its sunny side.
/** The ground in front of each of the seven, for the camera. */
export const doorOf = (id) => [HOMES[id][0] * PITCH[0], HOMES[id][1] * PITCH[1] + FRONT];
export const LIMITS = { x: COLUMNS[1] * PITCH[0], north: ROWS[0] * PITCH[1], south: SHORE + 9 };

/** Something small, drawn only while the camera is close enough to make it out. It throws no moving shadow. */
function Near({ within, children, ...rest }) {
  const group = useRef();
  const place = useRef(new Vector3());
  useEffect(() => { group.current.traverse((part) => { part.castShadow = false; }); }, []);
  useFrame(({ camera }) => { group.current.visible = camera.position.distanceTo(group.current.getWorldPosition(place.current)) < within; });
  return <group ref={group} {...rest}>{children}</group>;
}

/** The whole plan, worked out once: which building stands where, and every tree and lamp. */
const plan = () => once('plan', () => {
  const random = seeded(2027);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const [houses, trees, lamps, lawns, solids] = [new Map(), [], [], [], []];
  const put = (kind, x, z, turn) => {
    if (!houses.has(kind)) houses.set(kind, []);
    houses.get(kind).push([x, z, turn]);
    const [w, d, h] = sizeOfKind(kind);
    solids.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, h]);
  };
  const row = (list, x, z, turn, space = BLOCK[0] - 0.7) => {
    let left = -space / 2;
    while (left < space / 2 - 2) {
      const fits = list.filter((kind) => sizeOfKind(kind)[0] <= space / 2 - left + 0.01);
      if (!fits.length) return;
      const kind = pick(fits);
      const [w, d] = sizeOfKind(kind);
      put(kind, x + left + w / 2, z + (turn ? -1 : 1) * (BLOCK[1] / 2 - 0.55 - d / 2), turn);
      left += w + 0.03;
    }
  };
  for (let c = COLUMNS[0]; c <= COLUMNS[1]; c += 1) for (let r = ROWS[0]; r <= ROWS[1]; r += 1) {
    const [x, z] = [c * PITCH[0], r * PITCH[1]];
    const core = Math.abs(c) <= 1 && r >= -1;
    const home = Object.entries(HOMES).find(([, at]) => at[0] === c && at[1] === r)?.[0];
    const list = Math.abs(c) <= 2 && r >= -2 ? KINDS.near : KINDS.far;
    if (home) {
      solids.push([x - 1.2, x + 1.2, z + FRONT - 0.8, z + FRONT + 0.4, home === 'Ride' ? 1.1 : TOPS[home]]);
      if (r === -1) {
        [-1, 1].forEach((side) => put(KINDS.near[(c + 4 + side) % 3 === 0 ? 1 : 0], x + side * 2.42, z + BLOCK[1] / 2 - 1.6, 0));
        row(KINDS.near, x, z, Math.PI);
      } else {
        put(KINDS.near[c > 0 ? 1 : 0], x + c * 2.42, z + BLOCK[1] / 2 - 1.6, 0);
        lawns.push([x, z - 1.5, 6.6, 2.4]);
        for (let i = 0; i < 9; i += 1) trees.push([x - 2.9 + (i % 5) * 1.45 + random() * 0.4, z - 2.2 + Math.floor(i / 5) * 1.3 + random() * 0.3, random() * 6, 0.95 + random() * 0.5, 0.03]);
      }
    } else if (core) {
      lawns.push([x - 2.3, z, 2.3, 5], [x + 2.3, z, 2.3, 5]);
      [-1, 1].forEach((side) => [-1.9, -0.6, 0.7, 2].forEach((tz) => trees.push([x + side * (2.2 + random() * 0.7), z + tz, random() * 6, 1.05 + random() * 0.5, 0.03])));
    } else if (r <= -4 && random() > 0.45) put(pick(KINDS.towers), x + (random() - 0.5) * 2.4, z + (random() - 0.5) * 1.4, random() > 0.5 ? 0 : Math.PI);
    else {
      row(list, x, z, 0);
      row(list, x, z, Math.PI);
    }
    if (Math.abs(c) > 3 || r < -4) continue;
    [1, -1].forEach((side) => {
      const [edge, turn] = [z + side * (BLOCK[1] / 2 - 0.13), side > 0 ? 0 : Math.PI];
      [-2.45, 2.45].forEach((dx) => lamps.push([x + dx, edge, turn]));
      [-3.35, -1.62, 1.62, 3.35].forEach((dx) => trees.push([x + dx, edge - side * 0.06, random() * 6, 0.62 + random() * 0.24]));
    });
  }
  for (let x = -34; x <= 34; x += 3.4) lamps.push([x, SHORE + 0.2, Math.PI]);
  const palms = [];
  for (let x = -35; x <= 35; x += 1.7) palms.push([x + (random() - 0.5) * 0.2, SHORE + 0.95, random() * 6, 1.05 + random() * 0.35]);
  return { houses: [...houses], trees, lamps, lawns, palms, solids };
});
/** How high the camera has to be to clear whatever stands at this spot. */
export const heightAt = (x, z) => plan().solids.reduce((top, [x0, x1, z0, z1, h]) => (x > x0 - 0.3 && x < x1 + 0.3 && z > z0 - 0.3 && z < z1 + 0.3 ? Math.max(top, h + 0.5) : top), 0.32);

/* ---------- Name tags ---------- */

const tag = (text, active, night) => once(`tag:${text}${active}${night}`, () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 168;
  const pen = canvas.getContext('2d');
  pen.font = '400 72px "Marcellus", Georgia, serif';
  const width = pen.measureText(text).width + 76;
  const left = (512 - width) / 2;
  pen.fillStyle = active ? '#ecd9a6' : night ? '#1a262e' : '#fbfcfb';
  pen.strokeStyle = active ? '#a98a45' : night ? '#dcc07a' : '#c9d3d3';
  pen.lineWidth = 4;
  pen.beginPath();
  pen.roundRect(left, 6, width, 114, 18);
  pen.fill();
  pen.stroke();
  pen.beginPath();
  pen.moveTo(236, 118);
  pen.lineTo(256, 150);
  pen.lineTo(276, 118);
  pen.closePath();
  pen.fill();
  pen.fillStyle = night && !active ? '#f3ead2' : '#1e2c34';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 256, 69);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return new SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false, fog: false });
});

const hitBox = () => once('hit-box', () => new BoxGeometry(1, 1, 1));
const unseen = () => once('unseen', () => new MeshBasicMaterial());
const spot = new Vector3();

function Home({ service, onOpen, night, large }) {
  const [active, setActive] = useState(false);
  const label = useRef();
  const { id } = service;
  const [x, z] = doorOf(id);
  const height = TOPS[id] + 0.3;
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);
  // The name keeps about the same size on the screen, from above the city or from across the street.
  useFrame(({ camera }, dt) => {
    const away = camera.position.distanceTo(spot.set(x, height, z));
    const base = Math.min(3.2, Math.max(0.34, away * (large ? 0.034 : 0.027))) * (active ? 1.18 : 1);
    const size = label.current.scale.y + (base - label.current.scale.y) * (1 - Math.exp(-12 * dt));
    label.current.scale.set(size * (512 / 168), size, 1);
  });
  const point = (on) => (event) => {
    event.stopPropagation();
    setActive(on);
    document.body.style.cursor = on ? 'pointer' : '';
  };
  const press = {
    onPointerOver: point(true),
    onPointerOut: point(false),
    onClick: (event) => {
      event.stopPropagation();
      if (event.delta < 8) onOpen(service); // Not at the end of a drag.
    },
  };
  const upper = upperOf(id);
  return (
    <group position={[x, 0, z]}>
      <Contact size={[3.1, 2.3]} at={[0, 0.003, -0.05]} strength={0.45} />
      <Outlet id={id} />
      <Near within={16}><Crowd id={id} /></Near>
      {upper && <Model id={`upper-${id}`} make={upper} />}
      <LightPool at={[0, 0.02, 0.86]} size={[3.2, 1.8]} strength={0.75} />
      {night && <mesh geometry={once('wash', () => new PlaneGeometry(3.4, 2.6))} material={glow('#ffbe7a', 0.34)} position={[0, 1.05, 0.62]} />}
      <sprite ref={label} material={tag(tr(service.name), active, night)} position={[0, height, 0.35]} center={[0.5, 0.1]} scale={[0.01, 0.01, 1]} renderOrder={5} {...press} />
      <mesh visible={false} geometry={hitBox()} material={unseen()} position={[0, height / 2, 0]} scale={[2.6, height, 2.1]} {...press} />
    </group>
  );
}

/* ---------- Ground ---------- */

function ground(b) {
  const [w, d] = BLOCK;
  const width = (COLUMNS[1] - COLUMNS[0] + 1) * PITCH[0] + 2;
  const north = ROWS[0] * PITCH[1] - d / 2 - 2;
  b.box('asphalt', [width, 0.04, SHORE - north], [0, -0.096, (SHORE + north) / 2], '#ffffff');
  b.box('concrete', [260, 0.04, 120], [0, -0.14, north - 58], '#b9b5aa');
  [-1, 1].forEach((side) => b.box('concrete', [90, 0.04, SHORE - north], [side * (width / 2 + 45), -0.14, (SHORE + north) / 2], '#b9b5aa'));
  const white = '#ecece6';
  const paint = (wide, deep, x, z, color = white) => b.box('matte', [wide, 0.003, deep], [x, -0.0745, z], color);
  for (let c = COLUMNS[0]; c <= COLUMNS[1]; c += 1) for (let r = ROWS[0]; r <= ROWS[1]; r += 1) {
    const [x, z] = [c * PITCH[0], r * PITCH[1]];
    b.box('pavers', [w - 0.1, 0.074, d - 0.1], [x, -0.037, z], '#d6d0c5');
    [-1, 1].forEach((side) => {
      b.box('concrete', [w, 0.076, 0.06], [x, -0.037, z + side * (d / 2 - 0.03)], '#cbc8c0');
      b.box('concrete', [0.06, 0.076, d], [x + side * (w / 2 - 0.03), -0.037, z], '#cbc8c0');
    });
    // Lane lines beside each block, and crossings at its corners in the middle of town.
    if (Math.abs(c) > 3 || r < -4) continue;
    for (let at = -w / 2 + 0.5; at < w / 2 - 0.3; at += 0.75) paint(0.36, 0.026, x + at, z + d / 2 + 1);
    for (let at = -d / 2 + 0.5; at < d / 2 - 0.3; at += 0.75) paint(0.026, 0.36, x + w / 2 + 1, z + at);
    for (let i = 0; i < 9; i += 1) {
      paint(0.42, 0.085, x + w / 2 - 0.4, z + d / 2 + 0.16 + i * 0.21);
      paint(0.085, 0.42, x + w / 2 + 0.16 + i * 0.21, z + d / 2 - 0.4);
    }
    paint(0.06, 0.85, x + w / 2 - 0.78, z + d / 2 + 0.5);
  }
}

const BLOOMS = ['#d9583f', '#e9b43a', '#f3efe6', '#b7568e', '#e07a4a'];
const bed = (b, x, z, w, d) => {
  planter(b, [x, 0, z], [w, 0.12, d], { pot: '#d8d2c6', plant: 0.08 });
  for (let n = 0; n < w * 44; n += 1) b.fruit(0.017 + b.random() * 0.012, [x + (b.random() - 0.5) * w * 0.92, 0.2 + b.random() * 0.03, z + (b.random() - 0.5) * d * 0.8], BLOOMS[Math.floor(b.random() * 5)]);
};
const bench = (b, x, z, turn) => b.group([x, 0, z], turn, () => {
  [0, 0.045, 0.09].forEach((bz) => b.box('wood', [0.6, 0.014, 0.036], [0, 0.12, -0.045 + bz], '#b57b45'));
  [0.18, 0.225].forEach((y) => b.box('wood', [0.6, 0.032, 0.012], [0, y, -0.075], '#b57b45'));
  [-0.24, 0.24].forEach((x1) => b.box('frame', [0.014, 0.12, 0.13], [x1, 0.06, 0], '#25292d'));
});

function gardens(b) {
  plan().lawns.forEach(([x, z, w, d]) => {
    b.box('grass', [w, 0.04, d], [x, 0.012, z], '#ffffff', { r: 0.015 });
    [-1, 1].forEach((side) => b.box('hedge', [w + 0.06, 0.13, 0.09], [x, 0.07, z + side * (d / 2)], '#ffffff', { r: 0.03 }));
  });
  // The park's pool, and the square by the sea with its bandstand.
  b.box('stone', [2, 0.12, 0.12], [0, 0.06, -1.9], '#efe8da', { r: 0.02 });
  b.box('stone', [2, 0.12, 0.12], [0, 0.06, 1.9], '#efe8da', { r: 0.02 });
  [-1, 1].forEach((side) => b.box('stone', [0.12, 0.12, 3.9], [side * 0.98, 0.06, 0], '#efe8da', { r: 0.02 }));
  b.box('tiles', [1.9, 0.02, 3.8], [0, 0.011, 0], '#3f7f8a');
  b.cyl('stone', 0.14, 0.32, [0, 0.16, 0], '#e6dcc8', { top: 0.09, n: 28 });
  b.cyl('stone', 0.1, 0.08, [0, 0.36, 0], '#efe8da', { top: 0.42, n: 36 });
  b.cyl('stone', 0.05, 0.24, [0, 0.5, 0], '#e6dcc8', { top: 0.035, n: 20 });
  b.cyl('stone', 0.05, 0.05, [0, 0.64, 0], '#efe8da', { top: 0.2, n: 30 });
  [-2.55, 2.55].forEach((z) => bed(b, 0, z, 1.7, 0.42));
  [-1, 1].forEach((side) => bench(b, side * 1.35, 1.2, -side * (Math.PI / 2)));
  const square = PITCH[1];
  b.cyl('stone', 0.95, 0.16, [0, 0.08, square], '#e8e0d0', { n: 48 });
  for (let i = 0; i < 8; i += 1) {
    const turn = (i / 8) * Math.PI * 2;
    b.cyl('satin', 0.026, 0.85, [Math.cos(turn) * 0.8, 0.58, square + Math.sin(turn) * 0.8], '#f3efe6', { n: 12 });
  }
  b.cyl('ribs', 1, 0.42, [0, 1.2, square], '#2c6b6d', { top: 0.05, n: 40 });
  b.cyl('satin', 1.02, 0.05, [0, 0.99, square], '#f3efe6', { n: 40 });
  b.ball('metal', 0.05, [0, 1.45, square], '#d6b565');
  [-2.4, 2.4].forEach((z) => bed(b, 0, square + z, 1.8, 0.36));
}

/** The promenade: a wide pavement, the sea wall people sit on, and boats beyond it. */
function shore(b) {
  b.box('pavers', [150, 0.08, 2.3], [0, -0.04, SHORE + 1.15], '#ded8cc');
  b.box('concrete', [150, 0.078, 0.06], [0, -0.038, SHORE + 0.03], '#cbc8c0');
  b.box('stone', [150, 0.24, 0.3], [0, 0.1, SHORE + 2.25], '#e6dfd0', { r: 0.02 });
  b.box('concrete', [150, 1.2, 0.3], [0, -0.55, SHORE + 2.42], '#a9a59b');
  for (let x = -38; x <= 38; x += 3.4) bench(b, x + 1.7, SHORE + 1.7, 0);
  for (let i = 0; i < 260; i += 1) b.add('concrete', once('rock', () => new BoxGeometry(0.42, 0.34, 0.4)), [-42 + i * 0.325, -0.62 + b.random() * 0.2, SHORE + 2.8 + b.random() * 0.55], ['#8f8c84', '#7d7a73', '#a19d93'][i % 3], [b.random() * 3, b.random() * 3, b.random() * 3]);
}
function boat(b) {
  b.box('paintwork', [1.3, 0.2, 0.4], [0, 0.04, 0], '#2b63a8', { r: 0.09 });
  b.box('satin', [1.26, 0.04, 0.38], [0, 0.14, 0], '#f3efe6', { r: 0.01 });
  b.box('wood', [0.4, 0.2, 0.26], [-0.3, 0.26, 0], '#e8dcc2');
  b.box('satin', [0.46, 0.02, 0.32], [-0.3, 0.37, 0], '#c8402b');
  b.cyl('wood', 0.012, 0.9, [0.2, 0.6, 0], '#8c6a44', { n: 8 });
}

/** The cable-stayed bridge across the bay. */
function bridge(b) {
  const deck = 0.95;
  b.box('concrete', [60, 0.1, 0.62], [0, deck, 0], '#cfcdc7');
  [-0.32, 0.32].forEach((z) => b.box('concrete', [60, 0.07, 0.03], [0, deck + 0.08, z], '#e0deda'));
  for (let x = -29.4; x <= 29.4; x += 0.98) {
    b.cyl('frame', 0.008, 0.24, [x, deck + 0.2, 0.3], '#8d9498', { n: 5 });
    b.ball('lamp', 0.028, [x, deck + 0.33, 0.3], '#fff0d0', { n: 6 });
  }
  for (let x = -29; x <= 29; x += 2.4) {
    if (Math.abs(Math.abs(x) - 4.4) > 3.4) b.box('concrete', [0.18, 1.5, 0.42], [x, deck - 0.75, 0], '#c2c0ba');
  }
  [-4.4, 4.4].forEach((x) => {
    [-1, 1].forEach((side) => b.tube('concrete', [[x, -0.5, side * 0.62], [x, deck, side * 0.46], [x, 4.2, side * 0.1], [x, 5.1, side * 0.06]], 0.085, '#e3e1dc', { n: 20, sides: 10 }));
    b.box('concrete', [0.16, 0.14, 0.9], [x, deck - 0.05, 0], '#d3d1cb');
    [-1, 1].forEach((way) => [-0.3, 0.3].forEach((z) => {
      for (let i = 0; i < 15; i += 1) b.tube('metal', [[x, 4.95 - i * 0.1, z * 0.25], [x + way * (3.75 - i * 0.235), deck + 0.05, z]], 0.0075, '#eceff0', { n: 1, sides: 4 });
    }));
  });
}

/** Water thrown up by the fountain and falling back. */
function Fountain() {
  const drops = useRef();
  const seeds = once('drops', () => { const random = seeded(5); return Array.from({ length: 80 }, () => [random() * 6.283, random(), 0.2 + random() * 0.45]); });
  useFrame(({ clock }) => {
    drops.current.children.forEach((drop, i) => {
      const [angle, start, reach] = seeds[i];
      const t = (clock.elapsedTime * 0.8 + start) % 1;
      drop.position.set(Math.cos(angle) * reach * t, 0.68 + 1.5 * t - 2.1 * t * t, Math.sin(angle) * reach * t);
    });
  });
  return (
    <group ref={drops}>
      {seeds.map(([angle]) => <mesh key={angle} geometry={once('drop', () => new BoxGeometry(0.009, 0.02, 0.009))} material={once('drop-paint', () => new MeshBasicMaterial({ color: '#eaf6fa', transparent: true, opacity: 0.65, depthWrite: false }))} />)}
    </group>
  );
}

/* ---------- Light after dark ---------- */

const glow = (color, strength) => once(`glow:${color}${strength}`, () => new MeshBasicMaterial({ color, map: softSpot(), transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false, fog: false }));
const lying = (w, d) => once(`lying:${w},${d}`, () => new PlaneGeometry(w, d).rotateX(-Math.PI / 2));

/** What every street lamp throws on the ground, and the long reflections of the shore in the water. */
function LampLight() {
  const { lamps } = plan();
  const [pools, bulbs, streaks] = useMemo(() => {
    const under = lamps.map(([x, z, turn]) => [x, z + (turn ? -0.24 : 0.24), 0, 1, 0.014]);
    const water = Array.from({ length: 46 }, (_, i) => [-37 + i * 1.65, SHORE + 7.5 + (i % 4) * 0.9, 0, 0.7 + ((i * 7) % 5) * 0.16, -0.72]);
    return [under, under.map(([x, z]) => [x, z, 0, 1, 1.05]), water];
  }, [lamps]);
  return (
    <>
      <Copies geometry={lying(2.7, 2.5)} material={glow('#ffbf73', 0.62)} spots={pools} receive={false} />
      <Copies geometry={once('bulb', () => new PlaneGeometry(0.5, 0.5))} material={glow('#ffd9a0', 0.85)} spots={bulbs} receive={false} />
      <Copies geometry={lying(0.75, 9)} material={glow('#ffb765', 0.3)} spots={streaks} receive={false} />
    </>
  );
}

/* ---------- Traffic ---------- */

/** Cars go round a block with it on their left, as they do in India. Each block has its own lane, so nobody ever meets. */
function Traffic({ kind, block: [c, r], start, pace = 1, night }) {
  const ref = useRef();
  const travelled = useRef(start);
  const loop = useMemo(() => {
    const [x, z] = [BLOCK[0] / 2 + 0.5, BLOCK[1] / 2 + 0.5];
    const corners = [[-x, z], [x, z], [x, -z], [-x, -z]];
    const sides = corners.map((from, i) => {
      const to = corners[(i + 1) % 4];
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      return { from, length, way: [(to[0] - from[0]) / length, (to[1] - from[1]) / length] };
    });
    return { sides, total: sides.reduce((sum, side) => sum + side.length, 0) };
  }, []);
  useFrame((_, dt) => {
    travelled.current = (travelled.current + Math.min(dt, 0.1) * pace) % loop.total;
    let left = travelled.current;
    let i = 0;
    while (left > loop.sides[i].length) {
      left -= loop.sides[i].length;
      i += 1;
    }
    const { from, way } = loop.sides[i];
    const { position, rotation } = ref.current;
    position.set(c * PITCH[0] + from[0] + way[0] * left, -0.075, r * PITCH[1] + from[1] + way[1] * left);
    const goal = Math.atan2(-way[1], way[0]);
    const turn = Math.atan2(Math.sin(goal - rotation.y), Math.cos(goal - rotation.y));
    rotation.y += turn * (1 - Math.exp(-5 * dt));
  });
  return (
    <group ref={ref}>
      <Near within={38}><Vehicle kind={kind} scale={0.8} speed={pace * 14} /></Near>
      {night && <><mesh geometry={lying(2.1, 0.95)} material={glow('#fff1cf', 0.75)} position={[1.35, 0.016, 0]} /><mesh geometry={lying(0.7, 0.5)} material={glow('#ff3a24', 0.6)} position={[-0.62, 0.016, 0]} /></>}
    </group>
  );
}

const CARS = [
  ['Taxi', [0, 1], 2], ['Auto', [0, 1], 14, 0.8], ['Mini', [-1, 1], 5], ['Taxi', [1, 1], 9], ['Bike', [1, 1], 20, 1.25], ['SUV', [0, 0], 12, 1.1], ['Taxi', [-1, 0], 3], ['Auto', [-1, 0], 18, 0.8],
  ['Electric', [1, 0], 7], ['Taxi', [0, -1], 16], ['Van', [0, -1], 4, 0.85], ['Mini', [-1, -1], 21], ['SUV', [1, -1], 11], ['Taxi', [2, 0], 1], ['Auto', [-2, 0], 13, 0.8], ['Taxi', [-2, 1], 6], ['Mini', [2, 1], 19],
];
/** Who is out: [look, block, along, beside, how far they walk, start]. */
const PEOPLE = [
  [0, -1, -1, 2.92, 2.6, 0], [2, 0, -1, 2.94, 2.7, 3], [4, 1, -1, 2.92, 2.4, 6], [1, -1, 0, 2.94, 2.5, 1], [6, 1, 0, 2.93, 2.6, 5], [3, -1, 1, 2.94, 2.4, 2], [5, 1, 1, 2.95, 2.3, 7], [7, 0, 0, 2.9, 2.8, 4], [2, 0, 1, 2.9, 2.6, 8], [4, 0, 1, 1.25, 1.6, 1],
];

export function Town({ onOpen, large, night }) {
  const { houses, trees, lamps, palms } = plan();
  const cars = large ? CARS.slice(0, 8) : CARS;
  const people = large ? PEOPLE.slice(0, 5) : PEOPLE;
  return (
    <group dispose={null}>
      <Sky night={night} />
      <Model id="ground" make={ground} />
      <Model id="gardens" make={gardens} />
      <Model id="shore" make={shore} />
      <Sea at={[0, -0.75, SHORE + 92]} size={[300, 180]} />
      <Sea at={[0, 0.085, 0]} size={[1.86, 3.76]} />
      <Model id="bridge" make={bridge} position={[24, -0.75, SHORE + 32]} rotation={[0, Math.PI / 2, 0]} />
      {[[-9, 9, 0.4], [6, 13, 2.2], [-20, 17, 1.2]].map(([x, z, turn]) => <Model key={x} id="boat" make={boat} position={[x, -0.72, SHORE + z]} rotation={[0, turn, 0]} />)}
      <Fountain />
      {houses.map(([kind, spots]) => <Many key={kind.id} id={`house-${kind.id}`} make={building(kind)} spots={spots} shadow={!kind.far} />)}
      <Many id="tree" make={tree} spots={trees} />
      <Many id="palm-tree" make={palmTree} spots={palms} />
      <Many id="lamp-post" make={lampPost} spots={lamps} />
      {night && <LampLight />}
      {SERVICES.map((service) => <Home key={service.id} service={service} onOpen={onOpen} large={large} night={night} />)}
      {people.map(([look, c, r, z, reach, start]) => <Near within={21} key={`${look},${c},${r}`} position={[c * PITCH[0], 0, r * PITCH[1]]}><Walker look={look} z={z} reach={reach} start={start} /></Near>)}
      {[[1, 1.35, 5, 0], [6, 1.5, 6, 9], [3, 1.2, 4, 4]].map(([look, z, reach, start]) => <Near within={21} key={look} position={[0, 0, SHORE]}><Walker look={look} z={z} reach={reach} start={start} /></Near>)}
      {cars.map(([kind, block, start, pace]) => <Traffic key={`${kind},${block}`} kind={kind} block={block} start={start} pace={pace} night={night} />)}
    </group>
  );
}
const palmTree = (b) => palm(b, [0, 0, 0], 0.95);
