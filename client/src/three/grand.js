import { SphereGeometry } from 'three';
import { once } from './materials';
import { bollard, chiller, cross, glazing, lights, parasol, planter, shelves } from './outlets';
import { oval, rounded, sail, slab, wall } from './shapes';

/* The mall, the hotel and the pharmacy, with the small parts all seven landmarks share. One unit is four metres. */
export const DARK = '#23282c';
export const WHITE = '#f6f6f3';
export const GOODS = ['#d9482b', '#f0b429', '#2f7d4a', '#2b63a8', '#f3efe4', '#e8792b', '#8c2f5a', '#5aa2c9'];
const PILLS = ['#f7f9fa', '#e4eef2', '#4d9fd0', '#58b48b', '#f3f3ee', '#e58a7a'];

export const shift = (plan, dx, dz) => plan.map(([x, z]) => [x + dx, z + dz]);
/** Round things that stand on their edge: a rail or a rim following a plan. */
export const rim = (b, material, plan, y, thick, color) => b.tube(material, [...plan, plan[0]].map(([x, z]) => [x, y, z]), thick, color, { n: plan.length * 2, sides: 6 });
/** Soft light along the edge of something. */
export const strip = (b, plan, y, color = '#fff1d6') => wall(b, 'lamp', plan, { from: y, to: y + 0.03, color });
/* ---------- The mall: 64 metres of glass and pearl, round a domed atrium ---------- */

/** Walks round a rounded rectangle and hands over evenly spaced places with the way they face. */
function round(w, d, r, count, draw) {
  const [halfX, halfZ] = [w / 2, d / 2];
  const [long, short, bend] = [w - 2 * r, d - 2 * r, (Math.PI * r) / 2];
  const legs = [
    [long, (s) => [s - long / 2, halfZ, 0]],
    [bend, (s) => { const a = Math.PI / 2 - s / r; return [halfX - r + Math.cos(a) * r, halfZ - r + Math.sin(a) * r, Math.PI / 2 - a]; }],
    [short, (s) => [halfX, short / 2 - s, Math.PI / 2]],
    [bend, (s) => { const a = -s / r; return [halfX - r + Math.cos(a) * r, -halfZ + r + Math.sin(a) * r, Math.PI / 2 - a]; }],
    [long, (s) => [long / 2 - s, -halfZ, Math.PI]],
    [bend, (s) => { const a = -Math.PI / 2 - s / r; return [-halfX + r + Math.cos(a) * r, -halfZ + r + Math.sin(a) * r, Math.PI / 2 - a]; }],
    [short, (s) => [-halfX, s - short / 2, -Math.PI / 2]],
    [bend, (s) => { const a = Math.PI - s / r; return [-halfX + r + Math.cos(a) * r, halfZ - r + Math.sin(a) * r, Math.PI / 2 - a]; }],
  ];
  const total = legs.reduce((sum, [length]) => sum + length, 0);
  for (let i = 0; i < count; i += 1) {
    let s = (i / count) * total;
    const leg = legs.find(([length]) => { if (s <= length) return true; s -= length; return false; });
    draw(...leg[1](s), i / count);
  }
}

export function mall(b) {
  const plan = (grow) => rounded(16 + grow, 7 + grow, 1.5 + grow / 2, 9);
  slab(b, 'granite', rounded(17.4, 9.6, 1.8, 9), 0, 0.05, '#ffffff', { at: [0, 0, 0.6] });
  // Ground floor: shops behind clear glass, all of them lit.
  wall(b, 'clear', plan(0), { from: 0.05, to: 1.2 });
  slab(b, 'inside', plan(-0.3), 0.05, 0.012, '#e9e4da');
  wall(b, 'inside', rounded(14, 5, 1, 7), { from: 0.05, to: 1.2, color: '#efe9dc' });
  for (let i = 0; i <= 26; i += 1) [1, -1].forEach((side) => b.box('frame', [0.03, 1.15, 0.06], [-6.5 + i * 0.5, 0.62, side * 3.49], '#c9ced1'));
  for (let i = 0; i < 12; i += 1) {
    const x = (i < 6 ? -6.6 : 2.55) + (i % 6) * 0.82;
    b.box('lamp', [0.7, 0.9, 0.01], [x, 0.56, 2.53], ['#f3e3c8', '#e6eef4', '#f6d9c4', '#e9e2f2', '#dff0e6'][i % 5]);
    [0.24, 0.48].forEach((y) => b.box('inside', [0.6, 0.012, 0.2], [x, y, 2.68], '#c9a77a'));
    for (let n = 0; n < 6; n += 1) b.box('inside', [0.05 + b.random() * 0.03, 0.08 + b.random() * 0.09, 0.07], [x - 0.25 + n * 0.1, 0.3 + (n % 2) * 0.24, 2.7], GOODS[Math.floor(b.random() * 8)]);
  }
  for (let x = -7; x <= 7; x += 0.9) b.box('lamp', [0.4, 0.01, 0.05], [x, 1.19, 3], '#fffaf0');
  // Upper floors: blue glass, wrapped in pearl fins that swell and thin like a wave.
  slab(b, 'pearl', plan(0.3), 1.2, 0.16, WHITE);
  strip(b, plan(0.32), 1.18);
  wall(b, 'tower-blue', plan(-0.2), { from: 1.36, to: 3.5, tile: [6.4, 9] });
  round(16, 7, 1.5, 230, (x, z, turn, part) => {
    const deep = 0.17 + 0.13 * Math.sin(part * Math.PI * 18);
    const out = deep / 2 - 0.06;
    b.box('pearl', [0.035, 2.16, deep], [x + Math.sin(turn) * out, 2.44, z + Math.cos(turn) * out], WHITE, { turn: [0, turn + 0.35 * Math.sin(part * Math.PI * 10 + 1), 0] });
  });
  slab(b, 'pearl', plan(0.6), 3.5, 0.22, WHITE);
  slab(b, 'concrete', plan(0), 3.72, 0.02, '#d9d6cf');
  atrium(b);
  // The entrance: a floating oval over granite.
  const porch = (w, d) => shift(oval(w, d, 44), 0, 5.2);
  slab(b, 'pearl', porch(5, 2.2), 1.55, 0.1, WHITE);
  slab(b, 'wood', porch(4.8, 2.05), 1.53, 0.02, '#c78a4e');
  strip(b, porch(5.02, 2.22), 1.58);
  [-1.7, 1.7].forEach((x) => b.tube('pearl', [[x, 0, 5.7], [x * 0.98, 0.8, 5.6], [x * 0.9, 1.55, 5.35]], 0.055, WHITE, { n: 10, sides: 12 }));
  [[-3.6, 4.6], [-5.6, 4.5], [3.6, 4.6], [5.6, 4.5]].forEach(([x, z]) => planter(b, [x, 0.05, z], [1.2, 0.16, 0.46], { pot: '#efe8da', plant: 0.2 }));
  // The roof, seen from above: long skylights, solar panels, cooling plant.
  [-5.2, 5.2].forEach((x) => {
    b.box('pearl', [3.6, 0.12, 1.5], [x, 3.79, 0.6], WHITE);
    b.box('window', [3.4, 0.03, 1.3], [x, 3.86, 0.6], '#86b3c4');
    for (let i = 0; i < 9; i += 1) b.box('frame', [0.03, 0.04, 1.34], [x - 1.7 + i * 0.425, 3.875, 0.6], '#eef0f0');
  });
  for (let i = 0; i < 9; i += 1) for (let n = 0; n < 2; n += 1) b.box('window', [1.1, 0.02, 0.5], [-5 + i * 1.25, 3.86, -1.2 - n * 0.7], '#1c2f4a', { turn: [0.25, 0, 0] });
  for (let i = 0; i < 5; i += 1) chiller(b, [-2.4 + i * 1.2, 3.72, -2.8]);
  for (let i = -5; i <= 5; i += 1) if (Math.abs(i) > 1) bollard(b, i * 0.62, 6.3);
}

/** A glass drum under a dome, with three floors of galleries and escalators inside. */
function atrium(b) {
  const ring = (w, d, n = 48) => shift(oval(w, d, n), 0, 2.5);
  wall(b, 'clear', ring(5.2, 4.4), { from: 0.05, to: 4.5 });
  slab(b, 'inside', ring(5.1, 4.3), 0.05, 0.014, '#f3ede0');
  [1.3, 2.4, 3.45].forEach((y) => {
    wall(b, 'inside', ring(4.9, 4.1), { from: y, to: y + 0.12, color: WHITE });
    wall(b, 'lamp', ring(4.92, 4.12), { from: y - 0.02, to: y + 0.01, color: '#ffe3b3' });
    rim(b, 'metal', ring(4.86, 4.06, 40), y + 0.36, 0.012, '#e3bd63');
  });
  for (let i = 0; i < 24; i += 1) {
    const [a, next] = [(i / 24) * Math.PI * 2, ((i + 1.5) / 24) * Math.PI * 2];
    const p = (angle, y) => [Math.cos(angle) * 2.62, y, 2.5 + Math.sin(angle) * 2.22];
    for (let n = 0; n < 3; n += 1) {
      const [y0, y1] = [0.05 + n * 1.48, 0.05 + (n + 1) * 1.48];
      b.tube('metal', [p(a, y0), p(next, y1)], 0.018, '#eef0f0', { n: 6, sides: 5 });
      b.tube('metal', [p(next, y0), p(a, y1)], 0.018, '#eef0f0', { n: 6, sides: 5 });
    }
  }
  slab(b, 'pearl', ring(5.7, 4.9), 4.46, 0.16, WHITE);
  strip(b, ring(5.72, 4.92), 4.44);
  b.add('clear', once('mall-dome', () => new SphereGeometry(1, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2).scale(2.5, 1.35, 2.1)), [0, 4.6, 2.5], '#ffffff');
  for (let i = 0; i < 16; i += 1) {
    const a = (i / 16) * Math.PI * 2;
    b.tube('metal', Array.from({ length: 9 }, (_, n) => {
      const up = (n / 8) * (Math.PI / 2);
      return [Math.cos(a) * Math.cos(up) * 2.52, 4.6 + Math.sin(up) * 1.37, 2.5 + Math.sin(a) * Math.cos(up) * 2.12];
    }), 0.017, '#f3f4f3', { n: 12, sides: 5 });
  }
  // A chandelier of falling rods.
  for (let i = 0; i < 44; i += 1) {
    const [a, reach] = [i * 2.4, 0.15 + (i % 7) * 0.12];
    b.cyl('lamp', 0.014, 0.3 + (i % 5) * 0.14, [Math.cos(a) * reach, 3.7 - (i % 5) * 0.12, 2.5 + Math.sin(a) * reach], '#ffe2a8', { n: 6 });
  }
  [-1, 1].forEach((side) => [0, 1].forEach((n) => {
    const turn = [side * 0.62, 0, 0];
    b.box('metal', [0.26, 0.09, 1.75], [side * 0.95, 0.72 + n * 1.12, 2.2], '#c3c8ca', { turn });
    [-0.14, 0.14].forEach((dx) => b.box('clear', [0.01, 0.24, 1.75], [side * 0.95 + dx, 0.86 + n * 1.12, 2.2], '#ffffff', { turn }));
  }));
}

/* ---------- The hotel: a white sail over a pool ---------- */

const RISE = 15.5;
export function hotel(b) {
  const plan = sail(6.2, 1.3, 1.15);
  const bend = (t) => ({ k: 1 - 0.34 * t ** 2.2, z: -0.5 * t * t });
  slab(b, 'travertine', rounded(10.4, 7.4, 0.7), 0, 0.05, '#ffffff', { at: [0, 0, 1.3] });
  wall(b, 'tower-band', plan, { from: 1.5, to: RISE, steps: 18, tile: [6.3, 7.2], bend, lid: ['concrete', '#d9d6cf'] });
  // White edges run up both sides and meet over the roof.
  [-1, 1].forEach((side) => {
    const edge = Array.from({ length: 15 }, (_, i) => {
      const { k, z } = bend(i / 14);
      return [side * 3.14 * k, 1.4 + ((RISE - 1.4) * i) / 14, z + 0.05];
    });
    b.tube('pearl', [...edge, [side * 1.3, RISE + 1.2, -0.55], [0, RISE + 1.75, -0.6]], 0.13, WHITE, { n: 60, sides: 12 });
  });
  // A balcony all along every floor.
  const front = plan.slice(0, 23);
  for (let floor = 1; floor < 17; floor += 1) {
    const { k, z } = bend(floor / 17);
    const ledge = [...front.map(([x, pz]) => [x * k, (pz + 0.2) * k + z]), ...[...front].reverse().map(([x, pz]) => [x * k, (pz - 0.05) * k + z])];
    const y = 1.5 + ((RISE - 1.5) * floor) / 17;
    slab(b, 'pearl', ledge, y, 0.045, WHITE);
    wall(b, 'clear', ledge, { from: y + 0.045, to: y + 0.24 });
  }
  for (let n = 0; n < 5; n += 1) b.cyl('pearl', 0.02, 1.1, [(n - 2) * 0.5, RISE + 0.6, -0.5], WHITE, { n: 8 });
  // The podium: travertine arches round a glowing lobby.
  wall(b, 'clear', rounded(8.3, 3.6, 0.4), { from: 0.05, to: 1.3 });
  wall(b, 'inside', rounded(6, 2, 0.3), { from: 0.05, to: 1.3, color: '#d9b98a' });
  slab(b, 'inside', rounded(8.2, 3.5, 0.4), 0.05, 0.01, '#efe4d0');
  slab(b, 'travertine', rounded(8.6, 3.9, 0.5), 1.3, 0.3, '#ffffff');
  for (let i = 0; i < 11; i += 1) {
    const x = -4 + i * 0.8;
    b.box('travertine', [0.17, 1.26, 0.2], [x, 0.66, 1.86], '#ffffff');
    if (i < 10) b.ring('travertine', 0.33, 0.055, [x + 0.4, 0.98, 1.86], '#ffffff', { arc: Math.PI, n: 16 });
  }
  strip(b, rounded(8.62, 3.92, 0.5), 1.28);
  for (let x = -3.4; x <= 3.4; x += 0.85) b.ball('lamp', 0.06, [x, 1.1, 1.4], '#ffdf9e', { n: 10 });
  slab(b, 'pearl', rounded(3, 1.8, 0.6), 1.12, 0.12, WHITE, { at: [0, 0, 2.7] });
  slab(b, 'wood', rounded(2.86, 1.66, 0.55), 1.1, 0.02, '#b57b45', { at: [0, 0, 2.7] });
  [-1.15, 1.15].forEach((x) => b.cyl('travertine', 0.075, 1.1, [x, 0.55, 3.3], '#ffffff', { n: 24 }));
  b.box('fabric', [0.7, 0.012, 1.9], [0, 0.058, 2.6], '#8c2f33');
  // The pool, with its deck, beds and parasols.
  const pool = [[-1.7, -0.5], [0.3, -0.65], [1.5, -0.35], [1.7, 0.35], [0.6, 0.7], [-0.9, 0.55], [-1.8, 0.2]];
  const smooth = pool.flatMap(([x, z], i) => { const [nx, nz] = pool[(i + 1) % pool.length]; return [[x * 0.75 + nx * 0.25, z * 0.75 + nz * 0.25], [x * 0.5 + nx * 0.5, z * 0.5 + nz * 0.5], [x * 0.25 + nx * 0.75, z * 0.25 + nz * 0.75]]; });
  slab(b, 'wood', rounded(4.7, 2.3, 0.3), 0.05, 0.03, '#c9a06d', { at: [-2.6, 0, 3.75] });
  slab(b, 'travertine', smooth.map(([x, z]) => [x * 1.09, z * 1.16]), 0.08, 0.03, '#ffffff', { at: [-2.6, 0, 3.75] });
  slab(b, 'pool', smooth, 0.1, 0.014, '#38b6c6', { at: [-2.6, 0, 3.75] });
  [[1.6, 3.3], [2.3, 3.3], [3, 3.3], [3.7, 3.3], [1.6, 4.3], [2.3, 4.3], [3, 4.3], [3.7, 4.3]].forEach(([x, z], i) => {
    b.box('pearl', [0.2, 0.04, 0.5], [x, 0.13, z], WHITE, { r: 0.015 });
    b.box('pearl', [0.2, 0.04, 0.2], [x, 0.18, z - 0.28], WHITE, { r: 0.015, turn: [0.7, 0, 0] });
    if (i % 2 === 0) parasol(b, x + 0.35, z, '#f4ead6');
  });
}

/* ---------- Health: a pharmacy you can find from the end of the street ---------- */

export function pharmacy(b) {
  const plan = (grow) => rounded(7.4 + grow, 4.2 + grow, 0.7 + grow / 4);
  slab(b, 'granite', rounded(9.2, 7, 0.8), 0, 0.05, '#ffffff', { at: [0, 0, 1.2] });
  // The shop floor: white, bright and open to the street.
  wall(b, 'clear', plan(0), { from: 0.05, to: 1.1 });
  slab(b, 'inside', plan(-0.1), 0.05, 0.012, '#f4f7f6');
  slab(b, 'inside', plan(-0.1), 1.08, 0.01, '#ffffff');
  for (let x = -3; x <= 3; x += 0.5) if (Math.abs(x) > 0.6) b.box('frame', [0.02, 1.05, 0.05], [x, 0.58, 2.1], '#dfe5e3');
  b.group([0, 0.06, -1.6], 0, () => shelves(b, { w: 6.4, h: 0.86, levels: 6, goods: PILLS, size: [0.05, 0.08], d: 0.16, frame: '#ffffff' }));
  [-2.4, -1.5, 1.5, 2.4].forEach((x) => [0.1, 1.2].forEach((z) => [-1, 1].forEach((side) => b.group([x + side * 0.07, 0.06, z], side * (Math.PI / 2), () => shelves(b, { w: 0.85, h: 0.48, levels: 4, goods: PILLS, d: 0.12, size: [0.05, 0.07], frame: '#ffffff' })))));
  b.box('pearl', [2.6, 0.3, 0.3], [0, 0.21, -0.75], WHITE, { r: 0.04 });
  b.box('lamp', [2.5, 0.03, 0.01], [0, 0.12, -0.595], '#3ddc84');
  [-0.8, 0, 0.8].forEach((x) => {
    b.box('inside', [0.16, 0.11, 0.02], [x, 0.44, -0.74], '#1f2529');
    b.box('lamp', [0.14, 0.09, 0.005], [x, 0.44, -0.727], '#9fd4ee');
  });
  lights(b, [-2.6, -1.3, 0, 1.3, 2.6], 1.075, [-1.4, 0, 1.4], [0.8, 0.05]);
  // A green line of light, then the clinic's floor behind white panels.
  slab(b, 'pearl', plan(0.3), 1.1, 0.42, WHITE);
  wall(b, 'lamp', plan(0.32), { from: 1.12, to: 1.19, color: '#19c566' });
  wall(b, 'tower-blue', plan(-0.2), { from: 1.52, to: 2.32, tile: [6.4, 9] });
  slab(b, 'pearl', plan(0.3), 2.32, 0.2, WHITE);
  for (let i = 0; i < 13; i += 1) b.box('pearl', [0.05, 0.8, 0.16], [-2.95 + i * 0.42, 1.92, 2.05], WHITE);
  slab(b, 'concrete', plan(-0.2), 2.5, 0.02, '#e3e5e3');
  // A tower with the lit cross on every side.
  b.box('pearl', [0.95, 4.3, 0.95], [3.1, 2.15, 1.75], WHITE, { r: 0.05 });
  b.box('satin', [0.97, 0.5, 0.97], [3.1, 2.5, 1.75], '#0f9a4e', { r: 0.04 });
  for (let n = 0; n < 4; n += 1) b.group([3.1, 3.6, 1.75], n * (Math.PI / 2), () => cross(b, [0, 0, 0.47], 0.72));
  // Doors and planters.
  b.box('pearl', [1.5, 0.08, 0.9], [0, 1.04, 2.5], WHITE, { r: 0.02 });
  glazing(b, { x0: -0.55, x1: 0.55, y0: 0.05, y1: 0.95, z: 2.13, cols: 2, door: [0, 1], frame: '#e8ecea' });
  [-1.05, 1.05].forEach((x) => planter(b, [x, 0.05, 2.65], [0.5, 0.18, 0.3], { pot: '#ffffff', plant: 0.18 }));
  [-2, -1.4].forEach((x) => chiller(b, [x, 2.52, -0.9]));
  b.group([-2.6, 0.05, 3.7], 0, () => ambulance(b));
}

function ambulance(b) {
  const red = '#d4252a';
  b.box('paintwork', [0.95, 0.44, 0.42], [-0.14, 0.33, 0], '#fbfcfb', { r: 0.03 });
  b.box('paintwork', [0.36, 0.26, 0.4], [0.47, 0.22, 0], '#fbfcfb', { r: 0.06 });
  b.box('carglass', [0.16, 0.16, 0.37], [0.4, 0.39, 0], '#1b2429', { r: 0.03, turn: [0, 0, -0.45] });
  [1, -1].forEach((side) => {
    b.box('satin', [1.05, 0.07, 0.006], [-0.05, 0.27, side * 0.213], red);
    b.box('satin', [0.05, 0.16, 0.007], [-0.3, 0.43, side * 0.213], red);
    b.box('satin', [0.16, 0.05, 0.007], [-0.3, 0.43, side * 0.213], red);
    [-0.38, 0.42].forEach((x) => {
      b.cyl('rubber', 0.095, 0.06, [x, 0.095, side * 0.185], '#1a1c1e', { turn: [Math.PI / 2, 0, 0], n: 24 });
      b.cyl('metal', 0.05, 0.064, [x, 0.095, side * 0.186], '#c3c8ca', { turn: [Math.PI / 2, 0, 0], n: 16 });
    });
    b.box('lamp', [0.02, 0.05, 0.08], [0.645, 0.22, side * 0.14], '#f6fbff', { r: 0.01 });
  });
  b.box('lamp', [0.08, 0.05, 0.34], [0.26, 0.575, 0], '#3f8cff', { r: 0.015 });
}
