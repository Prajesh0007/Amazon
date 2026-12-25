import { use, useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, CanvasTexture, InstancedMesh, Matrix4, MeshBasicMaterial, PlaneGeometry, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { SERVICES } from '../lib/services';
import { Cars, garage, lap } from './traffic';
import { built } from './Builder';
import { Flag } from './flag';
import { Copies, Many } from './instances';
import { cityKit } from './kit';
import { Crowd, LANDMARKS, Landmark } from './landmarks';
import { QUAY, Sea, Yachts, beach, pier, quay } from './marina';
import { once, seeded, setNight, softSpot } from './materials';
import { Model, Sign } from './Model';
import { planter } from './outlets';
import { palmCrown } from './palms';
import { Walker } from './people';
import { oval, rounded, slab, wall } from './shapes';
import { RoadPaint, mast, motorists, motorway, onRoad, roadLamps, roadSigns } from './highway';
import { FILLERS, NEEDLE, PLACES, TOWERS, filled } from './skyline';
import { Sky } from './sky';
import { BLOCK, inLake, isPark, kerbAt, kerbs, middleOf } from './streets';
import { crown, lampPost } from './street';

/*
 * A small city on a marina. Six plots hold the seven landmarks, a boulevard of palms runs between them,
 * the promenade and the sea lie in front, and a handful of towers stand behind.
 */
const PLOTS = [[-26, -13.6, -19.4, -6.6], [-11.4, 11.4, -19.4, -6.6], [13.6, 26, -19.4, -6.6], [-26, -13.6, -3.4, 8], [-11.4, 11.4, -3.4, 8], [13.6, 26, -3.4, 8]];
const HOMES = { Stay: [-19.8, -12], Shopping: [0, -13.2], Pharmacy: [19.8, -11.8], Grocery: [-19.8, -0.4], Food: [-7.1, 1.4], Ride: [6.7, 1.6], HomeService: [19.8, -0.6] };
/** Where the camera goes to when a landmark is chosen: [x, height, z] of the eye, then of what it looks at. */
export const doorOf = (id) => {
  const [x, z] = HOMES[id];
  // The hotel is taller than its street is wide, so it is met from the corner.
  const [side, up, away, aim] = { Shopping: [0, 1.6, 8.1, 1.9], Stay: [8.4, 2.6, 9, 4.6], Pharmacy: [0.4, 1.4, 6.3, 1.35], Food: [0, 1.5, 8.2, 1.1] }[id] || [0.8, 1.35, 8.3, 1.15];
  return [[x + side, up, z + away], [x, aim, z]];
};
export const LIMITS = { x: 125, north: -150, south: 80, high: 60 };

const solids = () => once('solids', () => [
  ...Object.entries(HOMES).map(([id, [x, z]]) => [x, z, LANDMARKS[id].reach[0] / 2, LANDMARKS[id].reach[1] / 2, LANDMARKS[id].tall - 0.6]),
  ...PLACES.map(([kind, x, z, , k = 1]) => (kind === 'needle' ? [x, z, 3.4, 3.4, 52] : [x, z, 2.1 * k, 1.9 * k, 18 * k])),
  ...Object.entries({ a: [1.3, 1.2, 9], c: [1.1, 1.1, 13], d: [1.7, 1, 7], e: [1, 1, 17], f: [1.5, 1.3, 6], h1: [1.8, 1.7, 2.4], h2: [1.6, 1.6, 2.2], h3: [1.7, 1.5, 2.9] }).flatMap(([kind, [w, d, h]]) => filled()[kind].map(([x, z, , k]) => [x, z, w * k, d * k, h * k])),
]);
/** How high the camera has to be to clear whatever stands at this spot. */
export const heightAt = (x, z) => solids().reduce((top, [cx, cz, w, d, h]) => (Math.abs(x - cx) < w + 0.25 && Math.abs(z - cz) < d + 0.25 ? Math.max(top, h + 0.3) : top), z > QUAY ? -0.25 : 0.34);

/* ---------- Names ---------- */

const tag = (text, active, night) => once(`tag:${text}${active}${night}`, () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 168;
  const pen = canvas.getContext('2d');
  pen.font = '400 72px "Marcellus", Georgia, serif';
  const width = pen.measureText(text).width + 76;
  const left = (512 - width) / 2;
  pen.fillStyle = active ? '#ecd9a6' : night ? '#16212a' : '#fbfcfb';
  pen.strokeStyle = active ? '#a98a45' : night ? '#c9ae6c' : '#c9d3d3';
  pen.lineWidth = 4;
  pen.beginPath();
  pen.roundRect(left, 6, width, 114, 26);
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

const spot = new Vector3();
function Home({ service, onOpen, night, large }) {
  const [active, setActive] = useState(false);
  const label = useRef();
  const { id } = service;
  const [x, z] = HOMES[id];
  const { tall, reach } = LANDMARKS[id];
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);
  // The name keeps about the same size on the screen, from out at sea or from across the street.
  useFrame(({ camera }, dt) => {
    const away = camera.position.distanceTo(spot.set(x, tall, z));
    const base = Math.min(4, Math.max(0.4, away * (large ? 0.034 : 0.026))) * (active ? 1.18 : 1);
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
  return (
    <group position={[x, 0, z]}>
      <Landmark id={id} />
      <Near within={22}><Crowd id={id} /></Near>
      <sprite ref={label} material={tag(tr(service.shop), active, night)} position={[0, tall, 0]} center={[0.5, 0.1]} scale={[0.01, 0.01, 1]} renderOrder={5} {...press} />
      <mesh visible={false} geometry={once('hit-box', () => new BoxGeometry(1, 1, 1))} material={once('unseen', () => new MeshBasicMaterial())} position={[0, tall / 2, 0]} scale={[reach[0], tall, reach[1]]} {...press} />
    </group>
  );
}

/* ---------- Ground ---------- */

/** Every tree and lamp, placed once. */
const planted = () => once('planted', () => {
  const random = seeded(2027);
  const [palms, trees, lamps] = [[], [], []];
  const palmAt = (x, z, k = 1) => palms.push([x, z, random() * 6, k * (0.88 + random() * 0.28)]);
  for (let x = -25; x <= 25; x += 3.6) if (Math.abs(Math.abs(x) - 12.5) > 1.4 && Math.abs(x) > 1.6 && Math.abs(Math.abs(x) - 19.8) > 1.5) palmAt(x, -5);
  for (let x = -41; x <= 41; x += 4.4) if (!Object.values(HOMES).some(([at, z]) => z > -5 && Math.abs(at - x) < 1.7)) palmAt(x, QUAY - 2.5, 0.86);
  [[-9.4, -7.4], [9.4, -7.4], [-24.7, -8.4], [-14.9, -8.4], [-24.7, -11.5], [-14.9, -11.5], [-2.9, 6.6], [2.4, 6.6], [-2.9, 3.4], [2.4, 3.4], [-2.9, 0.2], [2.4, 0.2], [-25.2, -15.4], [-14.4, -15.4]].forEach(([x, z]) => palmAt(x, z, 1.05));
  const tree = (x, z, k) => trees.push([x, z, random() * 6, k * (0.85 + random() * 0.35)]);
  LAWNS.forEach(([x, z, w, d]) => { for (let i = 0; i < w * d * 0.22; i += 1) tree(x + (random() - 0.5) * (w - 1.1), z + (random() - 0.5) * (d - 1.1), 1.75); });
  for (let i = 0; i < 150; i += 1) {
    const [x, z] = kerbAt((random() - 0.5) * 120, -24 - random() * 34);
    if (!onRoad(x, z, 0.8) && !inLake(x, z, 0.6) && !PLACES.some(([, px, pz, , k = 1]) => Math.hypot(px - x, pz - z) < (px === 5 ? 9 : 4.2 * k))) tree(x, z, 1.6);
  }
  // Groves in the parks close enough to be seen.
  for (let i = -5; i < 5; i += 1) for (let j = -7; j < -2; j += 1) for (let n = 0; isPark(i, j) && n < 9; n += 1) {
    const [x, z] = [middleOf(i, j)[0] + (random() - 0.5) * 10, middleOf(i, j)[1] + (random() - 0.5) * 7];
    if (!onRoad(x, z, 0.8) && !inLake(x, z, 0.6)) tree(x, z, 1.7);
  }
  PLOTS.forEach(([x0, x1, z0, z1]) => {
    for (let x = x0 + 1.8; x < x1 - 1; x += 4.2) {
      if (!Object.values(HOMES).some(([at]) => Math.abs(at - x) < 1.5)) lamps.push([x, z1 - 0.2, 0, 1.55]);
      lamps.push([x, z0 + 0.2, Math.PI, 1.55]);
    }
  });
  for (let x = -57; x <= 57; x += 6) lamps.push([x + 1.5, QUAY - 2.9, 0, 1.45]);
  // Simple ones for all the other streets.
  const saplings = kerbs(-98, 98, -112, 4).filter(([x, z]) => (z < -22.5 || Math.abs(x) > (z > -11.5 ? 43 : 29)) && random() < 0.72 && !onRoad(x, z, 0.8) && !inLake(x, z, 0.6) && !trees.some(([tx, tz]) => Math.hypot(tx - x, tz - z) < 1.3) && !PLACES.some(([, px, pz, , k = 1]) => Math.hypot(px - x, pz - z) < (px === 5 ? 9 : 4.2 * k))).map(([x, z]) => [x, z, random() * 6, 1.15 + random() * 0.45]);
  return { palms, trees, lamps, saplings };
});
/** [x, z, width, depth]. */
const LAWNS = [[-9.9, -13, 2.4, 9.6], [9.9, -13, 2.4, 9.6], [15.2, -12.6, 2.2, 11.4], [24.8, -12.6, 1.8, 11.4], [19.8, -17.4, 7, 3], [-19.8, -17.6, 11, 2.6], [14.6, 4.8, 1.4, 5.4], [25.2, 4.8, 1.2, 5.4], [-19.8, -4.1 + 1.2, 11.6, 0.7]];

function ground(b) {
  b.box('road', [56.4, 0.06, 31.6], [0, -0.09, -5.7], '#ffffff');
  b.box('streets', [900, 0.06, 500], [0, -0.1, -271.4], '#ffffff');
  [-1, 1].forEach((side) => {
    b.box('streets', [420, 0.06, 32], [side * 238.1, -0.1, -5.7], '#ffffff');
    slab(b, 'lawn', rounded(13, 17, 3), -0.07, 0.05, '#ffffff', { at: [side * 35.5, 0, -1.5] });
  });
  for (let i = -11; i < 11; i += 1) for (let j = -12; j < -2; j += 1) if (isPark(i, j)) slab(b, 'lawn', rounded(BLOCK[0] - 2.4, BLOCK[1] - 2.4, 0.9), -0.07, 0.03, '#ffffff', { at: [middleOf(i, j)[0], 0, middleOf(i, j)[1]] });
  // The lake round the foot of the needle.
  slab(b, 'travertine', LAKE.map(([x, z]) => [x * 1.05, z * 1.07]), -0.07, 0.11, '#ffffff', { at: [4, 0, -56] });
  slab(b, 'pool', LAKE, 0.035, 0.012, '#1f8aa0', { at: [4, 0, -56] });
  PLOTS.forEach(([x0, x1, z0, z1]) => {
    const plan = rounded(x1 - x0, z1 - z0, 0.9, 7);
    slab(b, 'travertine', plan, -0.07, 0.066, '#e6e5e1', { at: [(x0 + x1) / 2, 0, (z0 + z1) / 2] });
    slab(b, 'paving', rounded(x1 - x0 - 0.2, z1 - z0 - 0.2, 0.82, 7), -0.07, 0.07, '#d0cfca', { at: [(x0 + x1) / 2, 0, (z0 + z1) / 2] });
  });
  LAWNS.forEach(([x, z, w, d]) => {
    const r = Math.min(w, d) * 0.32;
    slab(b, 'travertine', rounded(w + 0.14, d + 0.14, r + 0.07), 0, 0.05, '#ffffff', { at: [x, 0, z] });
    slab(b, 'lawn', rounded(w, d, r), 0, 0.058, '#ffffff', { at: [x, 0, z] });
  });
  // The boulevard's planted middle, lane lines and crossings.
  [[-26, -13.9], [-11.1, 11.1], [13.9, 26]].forEach(([x0, x1]) => {
    const [w, x] = [x1 - x0, (x0 + x1) / 2];
    slab(b, 'travertine', rounded(w, 0.74, 0.36), -0.07, 0.13, '#ffffff', { at: [x, 0, -5] });
    slab(b, 'lawn', rounded(w - 0.12, 0.62, 0.3), 0.05, 0.02, '#ffffff', { at: [x, 0, -5] });
    b.box('hedge', [w - 1.4, 0.12, 0.2], [x, 0.12, -5], '#ffffff', { r: 0.03 });
  });
  const paint = (w, d, x, z, color = '#f1f1ec') => b.box('matte', [w, 0.003, d], [x, -0.0575, z], color);
  for (let x = -25.6; x < 26; x += 1.1) if (Math.abs(Math.abs(x) - 12.5) > 1.5) paint(0.5, 0.035, x, 9);
  for (let x = -26; x < 26; x += 1.1) paint(0.5, 0.035, x, -20.3);
  [-12.5, 12.5].forEach((x) => { for (let z = -19; z < 8; z += 1.1) if (Math.abs(z + 5) > 2.4) paint(0.035, 0.5, x, z); });
  [-12.5, 12.5].forEach((x) => [-7.1, -2.9, 7.4].forEach((z) => { for (let i = 0; i < 8; i += 1) paint(0.14, 0.62, x - 0.92 + i * 0.263, z); }));
  [-9, 0, 9, -19.8, 19.8].forEach((x) => { for (let i = 0; i < 7; i += 1) paint(0.62, 0.13, x, 8.2 + i * 0.27); });
  carPark(b);
}

const LAKE = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2; const r = 9 + 2.2 * Math.sin(a * 3 + 1) + 1.4 * Math.cos(a * 2); return [Math.cos(a) * r * 1.45, Math.sin(a) * r * 0.62]; });

/** Bays in front of the supermarket and the workshop's yard. */
function carPark(b) {
  b.box('road', [11.4, 0.02, 3.4], [-19.8, 0.004, 5.7], '#ffffff', { r: 0.004 });
  for (let i = 0; i <= 10; i += 1) b.box('matte', [0.03, 0.004, 1.35], [-24.8 + i, 0.017, 4.85], '#f4f4f0');
  b.box('matte', [10.03, 0.004, 0.03], [-19.8, 0.017, 4.18], '#f4f4f0');
  b.box('road', [8, 0.02, 3.4], [6.7, 0.004, 3.05], '#ffffff', { r: 0.004 });
}

/* ---------- The fountain square ---------- */

const SQUARE = [-0.25, 3.2];
function square(b) {
  const [x, z] = SQUARE;
  const pool = (w, d) => rounded(w, d, 0.7, 8);
  slab(b, 'granite', rounded(5, 8.4, 0.3), 0, 0.012, '#ffffff', { at: [x, 0, z] });
  wall(b, 'travertine', pool(3.7, 6.1), { from: 0, to: 0.16, at: [x, 0, z] });
  slab(b, 'travertine', pool(3.7, 6.1), 0.1, 0.06, '#ffffff', { at: [x, 0, z] });
  slab(b, 'pool', pool(3.4, 5.8), 0.15, 0.014, '#2d93a5', { at: [x, 0, z] });
  for (let i = 0; i < 26; i += 1) {
    const [px, pz] = oval(2.6, 4.9, 26)[i];
    b.cyl('metal', 0.02, 0.07, [x + px, 0.19, z + pz], '#c3c8ca', { n: 8 });
    b.box('lamp', [0.06, 0.008, 0.06], [x + px * 1.09, 0.168, z + pz * 1.05], '#bfeaf2');
  }
  [-1, 1].forEach((end) => planter(b, [x, 0, z + end * 3.6], [2.6, 0.15, 0.4], { pot: '#efe8da', plant: 0.16 }));
}

const JETS = 27;
const DROPS = 26;
/** Jets that rise and fall together in a slow wave. Each drop follows the arc a real one would. */
function Jets() {
  const mesh = useRef();
  const drops = once('jets', () => {
    const ring = oval(2.6, 4.9, JETS - 1);
    const material = new MeshBasicMaterial({ color: '#f2fafc', map: softSpot(), transparent: true, opacity: 0.42, depthWrite: false });
    const made = new InstancedMesh(new PlaneGeometry(0.085, 0.16), material, JETS * DROPS);
    made.frustumCulled = false;
    made.layers.set(1);
    made.userData.jets = [[0, 0], ...ring];
    return made;
  });
  const matrix = useRef(new Matrix4());
  useFrame(({ clock, camera }) => {
    const { current } = mesh;
    const { jets } = current.userData;
    const turn = Math.atan2(camera.position.x - SQUARE[0], camera.position.z - SQUARE[1]);
    jets.forEach(([x, z], j) => {
      const high = j ? 0.55 + 0.45 * Math.sin(clock.elapsedTime * 0.9 + (j / JETS) * Math.PI * 4) : 2.1 + 0.5 * Math.sin(clock.elapsedTime * 0.45);
      for (let i = 0; i < DROPS; i += 1) {
        const t = ((i + ((j * 7) % 5) / 5) / DROPS + clock.elapsedTime * 0.62) % 1;
        const wide = 0.5 + t * (j ? 1 : 1.9);
        const drift = ((i * 0.618) % 1) - 0.5;
        matrix.current.makeRotationY(turn).scale(spot.set(wide, 1 + high * 0.4, 1)).setPosition(SQUARE[0] + x * (1 - 0.22 * t) + drift * 0.13 * t, 0.2 + high * 4 * t * (1 - t), SQUARE[1] + z * (1 - 0.22 * t) + drift * 0.1 * t);
        current.setMatrixAt(j * DROPS + i, matrix.current);
      }
    });
    current.instanceMatrix.needsUpdate = true;
  });
  return <primitive ref={mesh} object={drops} />;
}

/* ---------- Planting ---------- */

/** A date palm: a rough tapering trunk and a full, hanging crown. */
function datePalm(b) {
  b.tube('bark', [[0, -0.05, 0], [0.02, 0.8, 0.01], [0.05, 1.6, 0], [0.07, 2.2, 0]], 0.075, '#8a745b', { n: 14, sides: 9 });
  for (let i = 0; i < 12; i += 1) b.ring('bark', 0.078, 0.012, [0.005 + i * 0.005, 0.15 + i * 0.17, 0], '#6f5b45', { turn: [Math.PI / 2, 0, 0], n: 12 });
  b.ball('bark', 0.12, [0.07, 2.2, 0], '#6f5b45', { n: 10 });
  palmCrown(b, [0.07, 2.26, 0], 1.25);
}

/** The same from further away: a stem and a few big sprays of leaves. */
function sapling(b) {
  b.tube('bark', [[0, -0.03, 0], [0.01, 0.3, 0], [0, 0.62, 0]], 0.026, '#6f5d49', { n: 2, sides: 5 });
  crown(b, [0, 0.84, 0], [0.34, 0.3, 0.34], 34, 0.4);
}

/** A round, dense street tree. */
function shadeTree(b) {
  b.tube('bark', [[0, -0.03, 0], [0.015, 0.25, 0.005], [-0.008, 0.5, 0]], 0.028, '#6f5d49', { n: 10, sides: 9 });
  [[0.15, 0.72, 0.06], [-0.15, 0.7, 0.07], [0.02, 0.78, -0.15]].forEach((tip) => b.tube('bark', [[0, 0.42, 0], [tip[0] * 0.5, 0.56, tip[2] * 0.5], tip], 0.013, '#6f5d49', { n: 6, sides: 6 }));
  crown(b, [0, 0.84, 0], [0.38, 0.31, 0.37], 170, 0.21);
}

/* ---------- Light after dark ---------- */

const glow = (color, strength) => once(`glow:${color}${strength}`, () => new MeshBasicMaterial({ color, map: softSpot(), transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false }));
const lying = (w, d) => once(`lying:${w},${d}`, () => new PlaneGeometry(w, d).rotateX(-Math.PI / 2));
const pools = () => once('pools', () => planted().lamps.map(([x, z, turn]) => [x, z + (turn ? -0.36 : 0.36), 0, 1, 0.02]));
/** Seen from afar, the lamps of the old town are only warm smudges between the houses. */
const smudges = () => once('smudges', () => ['h1', 'h2', 'h3'].flatMap((kind) => filled()[kind].filter((_, i) => i % 2 === 0).map(([x, z]) => [x + 1.4, z + 1.3, 0, 1, 0.03])));

/* ---------- Who and what is moving ---------- */

const round = ([x0, x1, z0, z1]) => [x0 - 0.56, x1 + 0.56, z0 - 0.56, z1 + 0.56];
const MOVING = [
  ['taxi', 1, 0.02], ['white', 1, 0.2], ['black', 1, 0.43], ['taxi', 1, 0.7], ['taxi', 4, 0.1], ['silver', 4, 0.32], ['red', 4, 0.55], ['taxi', 4, 0.8],
  ['white', 0, 0.15], ['gold', 0, 0.6], ['taxi', 2, 0.3], ['blue', 2, 0.75], ['grey', 3, 0.05], ['taxi', 3, 0.52], ['white', 5, 0.25], ['taxi', 5, 0.7],
].map(([paint, plot, start], i) => ({ paint, at: lap(round(PLOTS[plot]), 1.35, start), key: i }));
const everyone = () => once('everyone', () => [...MOVING, ...motorists()]);
const up = Math.PI / 2;
const PARKED = [
  ['white', -24.3, 4.85, up, 'Mini'], ['silver', -23.3, 4.85, -up, 'Sedan'], ['blue', -21.3, 4.85, up, 'SUV'], ['white', -20.3, 4.85, up, 'Electric'], ['red', -18.3, 4.85, -up, 'Mini'], ['black', -16.3, 4.85, up, 'SUV'], ['gold', -15.3, 4.85, up, 'Sedan'], ['taxi', -22.3, 4.85, up, 'Auto'], ['red', -17.5, 4.9, up, 'Bike'], ['red', -17.2, 4.9, up, 'Bike'],
  ['black', -18.4, -8, 0, 'Sedan'], ['white', -21.2, -8, 0, 'SUV'], ['black', 7.7, -7.4, 0, 'SUV'], ['gold', 6.2, -7.4, 0, 'Sedan'], ['taxi', 4.7, -7.4, 0, 'Taxi'], ['taxi', 9.1, -7.4, 0, 'Auto'], ['silver', 21.6, -7.6, 0, 'Electric'],
];
const everyoneParked = () => once('parked', () => [...PARKED, ...filled().cars]);
/** Who is out: [look, x, z, how far they walk, start]. */
const PEOPLE = [[0, 0, 10.9, 6, 0], [2, 6, 11.3, 5, 3], [4, -8, 11.1, 5, 6], [1, -16, 11, 5, 1], [6, 15, 11.2, 5, 5], [3, 0, -7.2, 4, 2], [5, -3, 7.4, 3, 7], [7, 0, -0.9, 2, 4], [2, -19, -7.1, 4, 8], [4, 19, -7.1, 4, 1], [6, -19, 7.5, 4, 3], [1, 5, 7.3, 4, 9]];

/** Something small, drawn only while the camera is close enough to make it out. */
function Near({ within, children, ...rest }) {
  const group = useRef();
  const at = useRef(new Vector3());
  useEffect(() => { group.current.traverse((part) => { part.castShadow = false; part.layers.set(1); }); }, []);
  useFrame(({ camera }) => { group.current.visible = camera.position.distanceTo(group.current.getWorldPosition(at.current)) < within; });
  return <group ref={group} {...rest}>{children}</group>;
}

const ALONE = { ground, square, quay, beach, motorway };
const REPEATED = { pier, mast, 'date-palm': datePalm, 'shade-tree': shadeTree, sapling, 'lamp-post': lampPost, ...Object.fromEntries([...Object.entries(TOWERS).map(([kind, make]) => [`tower-${kind}`, make]), ...Object.entries(FILLERS).map(([kind, make]) => [`filler-${kind}`, make])]) };
/** Builds everything while the pictures are still being fetched, one model at a time so the page stays alive. */
export const cityParts = () => once('parts', async () => {
  const kit = cityKit();
  const jobs = [planted, everyoneParked, everyone, ...Object.entries(ALONE).map(([id, make]) => () => built(id, make)), ...Object.entries(REPEATED).map(([id, make]) => () => built(id, make, id.length - 1)), ...Object.keys(LANDMARKS).map((id) => () => built(`landmark-${id}`, LANDMARKS[id].make)), ...garage()];
  for (const job of jobs) { job(); await new Promise((next) => { setTimeout(next); }); }
  return kit;
});

const SEA = [900, 500];
export function Town({ onOpen, large, sky }) {
  const night = sky !== 'day';
  use(cityParts());
  const { palms, trees, lamps, saplings } = planted();
  useEffect(() => { setNight(night); }, [night]);
  return (
    <group dispose={null}>
      <Sky time={sky} />
      <Sea size={SEA} small={large} />
      <Model id="ground" make={ground} />
      <Model id="square" make={square} />
      <Jets />
      <Model id="quay" make={quay} />
      <Model id="beach" make={beach} />
      <Many id="pier" make={pier} spots={[[-9, QUAY], [6, QUAY], [19, QUAY]]} />
      <Yachts />
      {Object.keys(TOWERS).map((kind) => <Many key={kind} id={`tower-${kind}`} make={TOWERS[kind]} spots={PLACES.filter(([name]) => name === kind).map(([, ...place]) => place)} shadow={false} />)}
      {Object.keys(FILLERS).map((kind) => <Many key={kind} id={`filler-${kind}`} make={FILLERS[kind]} spots={filled()[kind]} shadow={false} />)}
      <Flag position={[NEEDLE.x, NEEDLE.top - 0.4, NEEDLE.z]} night={night} />
      <Model id="motorway" make={motorway} />
      <RoadPaint night={night} />
      {roadSigns().map((sign) => <Sign key={sign.id} {...sign} />)}
      <Many id="mast" make={mast} spots={roadLamps()} shadow={false} />
      <Many id="date-palm" make={datePalm} spots={palms} />
      <Many id="shade-tree" make={shadeTree} spots={trees} />
      <Many id="sapling" make={sapling} spots={saplings} shadow={false} />
      <Many id="lamp-post" make={lampPost} spots={lamps} />
      {night && <Copies geometry={lying(3.6, 3.2)} material={glow('#ffb870', 0.42)} spots={pools()} receive={false} />}
      {night && <Copies geometry={lying(6.5, 6.5)} material={glow('#ff9440', 0.3)} spots={smudges()} receive={false} />}
      {SERVICES.map((service) => <Home key={service.id} service={service} onOpen={onOpen} large={large} night={night} />)}
      <Cars moving={everyone()} parked={everyoneParked()} night={night} />
      {PEOPLE.slice(0, large ? 5 : undefined).map(([look, x, z, reach, start]) => <Near within={24} key={`${x},${z}`} position={[x, 0, z]}><Walker look={look} z={0} reach={reach} start={start} /></Near>)}
    </group>
  );
}
