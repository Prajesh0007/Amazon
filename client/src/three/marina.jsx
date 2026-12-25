import { useContext, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Color, PlaneGeometry, Vector3 } from 'three';
import { Water } from 'three/addons/objects/Water.js';
import { skin } from './Builder';
import { Many } from './instances';
import { Night } from './Model';
import { ripples } from './materials';
import { parasol, planter } from './outlets';
import { rounded, slab, wall } from './shapes';

/* Everything that belongs to the water: the sea itself, the quay, the piers and the yachts. */
export const QUAY = 13.2; // Where the promenade ends and the water begins.
export const LEVEL = -0.62;

/** Real reflections: the city is drawn once more, upside down and small, and the waves bend it. */
export function Sea({ size, small }) {
  const night = useContext(Night);
  const surface = useRef();
  const sea = useMemo(() => {
    const waves = ripples().clone();
    const water = new Water(new PlaneGeometry(...size), {
      textureWidth: small ? 256 : 768,
      textureHeight: small ? 256 : 768,
      waterNormals: waves,
      sunDirection: new Vector3(-0.55, 0.62, 0.48).normalize(),
      sunColor: new Color(night ? '#27354f' : '#fff0d2'),
      waterColor: new Color(night ? '#03202c' : '#15899a'),
      distortionScale: night ? 1.1 : 0.95,
      alpha: 1,
      fog: true,
    });
    water.material.uniforms.size.value = 13;
    water.rotation.x = -Math.PI / 2;
    // The mirrored city is drawn on every second frame, which nobody can tell from the waves.
    const mirror = water.onBeforeRender;
    let frame = 0;
    water.onBeforeRender = (...scene) => {
      frame += 1;
      if (!(frame % 2)) return;
      // On phones only the sky is mirrored. The city would need a second set of shaders, and be drawn twice.
      const left = small ? water.parent.children.filter((thing) => thing !== water && thing.visible && thing.name !== 'sky') : [];
      left.forEach((thing) => { thing.visible = false; });
      mirror.apply(water, scene);
      left.forEach((thing) => { thing.visible = true; });
    };
    return water;
  }, [night, size, small]);
  useFrame((_, dt) => { surface.current.material.uniforms.time.value += Math.min(dt, 0.1) * 0.28; });
  return <primitive ref={surface} object={sea} position={[0, LEVEL, QUAY + size[1] / 2]} />;
}

/** The promenade, with its glass railing, planters, steps and the quay wall. */
export function quay(b) {
  b.box('paving', [420, 0.1, 3.2], [0, -0.05, QUAY - 1.6], '#c9bda8');
  b.box('travertine', [420, 0.14, 0.5], [0, 0.02, QUAY - 0.25], '#ffffff', { r: 0.03 });
  b.box('travertine', [420, 1.6, 0.3], [0, -0.78, QUAY - 0.12], '#d9d2c4');
  b.box('concrete', [420, 0.5, 0.06], [0, -0.75, QUAY + 0.06], '#4d5a50'); // The line the tide leaves.
  for (let x = -60; x < 60; x += 1.2) {
    if ([-9, 6, 19].some((pier) => Math.abs(x + 0.6 - pier) < 0.7)) continue;
    b.box('clear', [1.12, 0.24, 0.012], [x + 0.6, 0.25, QUAY - 0.2], '#ffffff');
    b.box('metal', [1.2, 0.018, 0.03], [x + 0.6, 0.38, QUAY - 0.2], '#d9dddd');
    b.box('metal', [0.02, 0.3, 0.03], [x, 0.23, QUAY - 0.2], '#d9dddd');
  }
  for (let x = -57; x <= 57; x += 6) {
    planter(b, [x, 0, QUAY - 2.5], [2, 0.14, 0.42], { pot: '#efe8da', plant: 0.16 });
    b.group([x + 3, 0, QUAY - 1.1], 0, () => {
      b.box('travertine', [1, 0.1, 0.24], [0, 0.05, 0], '#ffffff', { r: 0.02 });
      [-0.03, 0.05].forEach((z) => b.box('wood', [0.96, 0.016, 0.07], [0, 0.112, z], '#b57b45'));
    });
  }
  for (let x = -60; x <= 60; x += 1.5) b.box('lamp', [0.5, 0.012, 0.012], [x, 0.092, QUAY - 0.505], '#ffe1ad');
}

/** A floating pier of timber, with lights along its edge and posts at its sides. */
export function pier(b) {
  b.box('wood', [1.1, 0.1, 9], [0, LEVEL + 0.42, 4.6], '#b08a62');
  b.box('concrete', [1, 0.2, 8.9], [0, LEVEL + 0.28, 4.6], '#8f948f');
  b.box('wood', [1, 0.05, 1.2], [0, -0.09, 0.4], '#a87845', { turn: [0.2, 0, 0] });
  for (let z = 1; z <= 9; z += 2) [-0.6, 0.6].forEach((x) => {
    b.cyl('wood', 0.07, 1.3, [x, LEVEL + 0.45, z], '#6b5642', { n: 14 });
    b.cyl('pearl', 0.075, 0.05, [x, LEVEL + 1.12, z], '#f6f6f3', { n: 14 });
    b.box('lamp', [0.04, 0.02, 0.12], [x * 0.86, LEVEL + 0.48, z + 0.9], '#ffe1ad');
  });
}

/** The strip of beach on both sides of the marina. */
export function beach(b) {
  [-1, 1].forEach((side) => {
    b.box('sand', [34, 0.3, 9], [side * 47, -0.32, QUAY + 2], '#ffffff', { turn: [0.09, 0, 0] });
    for (let i = 0; i < 12; i += 1) b.group([side * (33 + i * 1.7), -0.02, QUAY - 0.6 + (i % 2) * 1.3], 0, () => {
      parasol(b, 0, 0, i % 3 ? '#f4ead6' : '#c8553d');
      [-0.22, 0.22].forEach((x) => b.box('pearl', [0.18, 0.04, 0.5], [x, 0.08, 0.2], '#f6f6f3', { r: 0.015 }));
    });
  });
}

/* ---------- Yachts ---------- */

/** One rib of the hull at `t` from stern to bow, from one rail, under the keel, to the other. */
const rib = (t, long, beam, high) => {
  const x = -long / 2 + long * t;
  const wide = (beam / 2) * Math.min(1, 1.02 - 0.12 * (1 - t)) * (t < 0.45 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.45) / 0.55) ** 2.3)));
  const rail = high * (0.78 + 0.42 * t ** 2.4);
  const keel = -0.16 + 0.2 * Math.max(0, (t - 0.72) / 0.28) ** 2;
  return Array.from({ length: 21 }, (_, i) => {
    const s = (i / 20) * 2 - 1;
    const side = Math.abs(s);
    // Nearly upright above the water, rounding in below it.
    const across = side > 0.5 ? 0.86 + 0.14 * ((side - 0.5) / 0.5) ** 0.8 : 0.86 * Math.sin((side / 0.5) * (Math.PI / 2));
    const up = side > 0.5 ? 0.06 + (rail - 0.06) * ((side - 0.5) / 0.5) : keel + (0.06 - keel) * (1 - Math.cos((side / 0.5) * (Math.PI / 2)));
    return [x + (side > 0.5 ? 0.1 * t * ((side - 0.5) / 0.5) * long * 0.4 * t ** 3 : 0), up, Math.sign(s) * across * wide];
  });
};

/** A motor yacht: a drawn-out white hull, three decks of dark glass, teak, and a mast full of domes. */
export function yacht(b) {
  const [long, beam, high] = [6.4, 1.36, 0.62];
  const ribs = Array.from({ length: 27 }, (_, i) => rib(i / 26, long, beam, high));
  b.add('paintwork', skin(ribs), undefined, '#fbfbf9');
  b.add('paintwork', skin([ribs[0].map(([x, , z]) => [x, 0.3, z * 0.02]), ribs[0]]), undefined, '#fbfbf9');
  // A dark line of windows along the hull.
  [-1, 1].forEach((side) => { for (let i = 0; i < 9; i += 1) b.box('carglass', [0.26, 0.075, 0.02], [-1.7 + i * 0.36, 0.33, side * (0.664 - Math.max(0, i - 5) * 0.012)], '#10161a', { r: 0.009, turn: [0, side * Math.max(0, i - 5) * 0.03, 0] }); });
  // The main deck in teak, then two houses set back on top of each other.
  const deck = (from, to, y, inset) => {
    const row = ribs.filter((_, i) => i / 26 >= from && i / 26 <= to);
    return [...row.map((r) => [r[0][0], r[0][2] * inset]), ...[...row].reverse().map((r) => [r[20][0], r[20][2] * inset])];
  };
  slab(b, 'wood', deck(0, 0.94, 0, 0.94), 0.5, 0.02, '#c39a6b');
  const house = (length, width, x, y, tall, lean) => {
    const plan = rounded(length, width, width * 0.42, 9);
    wall(b, 'carglass', plan, { from: y, to: y + tall, steps: 3, at: [x, 0, 0], color: '#12191e', bend: (t) => ({ k: 1 - lean * t, x: -lean * t * length * 0.22 }) });
    slab(b, 'pearl', rounded(length * 1.05, width * 1.07, width * 0.44, 9), y + tall, 0.045, '#fbfbf9', { at: [x - lean * length * 0.2, 0, 0] });
    wall(b, 'pearl', plan.map(([px, z]) => [px * 1.005, z * 1.01]), { from: y, to: y + 0.07, at: [x, 0, 0], color: '#fbfbf9' });
  };
  house(3.7, 1.02, -0.1, 0.52, 0.3, 0.07);
  house(2.5, 0.86, -0.15, 0.865, 0.27, 0.1);
  wall(b, 'carglass', rounded(1.5, 0.7, 0.3, 9), { from: 1.18, to: 1.29, at: [-0.05, 0, 0], color: '#1b252b' });
  // Sun beds, sofas, rails, a hot tub on the bow, and the bathing platform.
  [-0.24, 0.24].forEach((z) => b.box('pearl', [0.44, 0.05, 0.36], [-2.1, 0.555, z], '#e9e2d2', { r: 0.02 }));
  b.box('pearl', [0.2, 0.09, 0.8], [-1.08, 1.225, 0], '#e9e2d2', { r: 0.025 });
  b.cyl('pearl', 0.22, 0.09, [1.98, 0.565, 0], '#fbfbf9', { n: 28 });
  b.cyl('pool', 0.18, 0.02, [1.98, 0.606, 0], '#38b6c6', { n: 28 });
  b.box('wood', [0.5, 0.05, 1.1], [-3.35, 0.06, 0], '#c39a6b', { r: 0.02 });
  [0, 20].forEach((edge) => b.tube('metal', ribs.filter((_, i) => i > 13).map((r) => [r[edge][0] - 0.03, r[edge][1] + 0.13, r[edge][2] * 0.96]), 0.007, '#e6eaea', { n: 40, sides: 5 }));
  b.tube('pearl', [[-0.75, 1.18, 0.34], [-0.62, 1.52, 0.3], [-0.6, 1.56, 0], [-0.62, 1.52, -0.3], [-0.75, 1.18, -0.34]], 0.035, '#fbfbf9', { n: 30, sides: 8 });
  [-0.16, 0.16].forEach((z) => b.ball('pearl', 0.075, [-0.6, 1.64, z], '#fbfbf9', { n: 18 }));
  b.cyl('metal', 0.007, 0.4, [-0.6, 1.76, 0], '#e6eaea', { n: 6 });
  [[-2.9, 0.5], [2.6, 0.62], [-0.6, 1.98]].forEach(([x, y]) => b.ball('lamp', 0.018, [x, y, 0], '#fff3dc', { n: 8 }));
  wall(b, 'lamp', rounded(3.72, 1.04, 0.43, 9), { from: 0.525, to: 0.54, at: [-0.1, 0, 0], color: '#ffe1ad' });
}

/** Moored at the piers and out in the bay: [x, z, turn, size]. */
const FLEET = [
  [-10.9, 20, Math.PI / 2, 0.9], [-7.1, 19.6, Math.PI / 2, 0.78], [4.1, 20.4, Math.PI / 2, 1.02], [7.9, 19.4, Math.PI / 2, 0.8], [17.1, 19.8, Math.PI / 2, 0.86], [20.9, 20.2, Math.PI / 2, 0.95],
  [-24, 30, 0.35, 1.5], [15, 41, Math.PI + 0.3, 1.2],
];
export const Yachts = () => <Many id="yacht" make={yacht} spots={FLEET.map(([x, z, turn, k]) => [x, z, turn, k, LEVEL + 0.02])} />;
