import { PlaneGeometry } from 'three';
import { Model, Sign } from './Model';
import { once } from './materials';
import { Person } from './people';
import { cabin, houseboat, villa } from './stays';
import { Car, Van } from './vehicles';

/*
 * The seven outlets. One unit is about four metres, the ground is y = 0 and every front faces +z.
 * Names on the signs are made up for this project.
 */

const STEEL = '#25292d';
const GOODS = {
  grocery: ['#d9482b', '#f0b429', '#2f7d4a', '#2b63a8', '#f3efe4', '#e8792b', '#8c2f5a', '#5aa2c9', '#c4d14a'],
  medicine: ['#f7f9fa', '#e4eef2', '#4d9fd0', '#58b48b', '#f3f3ee', '#e58a7a', '#f1d58a', '#8fb7d8'],
  bottles: ['#2f4a2c', '#5b2d1c', '#a9702d', '#d8c79a', '#1f2f3a', '#8c3b2a'],
  clothes: ['#23303d', '#c9b79c', '#8d3b34', '#54708a', '#e9e4da', '#7b7f5a', '#b98a5e'],
  tools: ['#c8402b', '#2b4d78', '#d8a02a', '#4a4f54', '#2f6b4c'],
};
const pick = (b, list) => list[Math.floor(b.random() * list.length)];

/* ---------- Parts every building uses ---------- */

export function glazing(b, { x0, x1, y0, y1, z, cols, rows = 1, frame = STEEL, door = [], t = 0.018 }) {
  const [w, h] = [x1 - x0, y1 - y0];
  const [cx, cy, bay] = [(x0 + x1) / 2, (y0 + y1) / 2, w / cols];
  b.box('glass', [w, h, 0.006], [cx, cy, z]);
  for (let i = 0; i <= cols; i += 1) b.box('frame', [t, h, t * 2], [x0 + bay * i, cy, z], frame);
  for (let j = 0; j <= rows; j += 1) b.box('frame', [w + t, t, t * 2], [cx, y0 + (h * j) / rows, z], frame);
  door.forEach((column) => {
    const x = x0 + bay * (column + 0.5);
    b.box('frame', [bay, t * 1.5, t * 2.4], [x, y0 + 0.54, z], frame);
    b.box('frame', [t * 1.2, 0.54, t * 1.8], [x, y0 + 0.27, z], frame);
    b.box('frame', [bay, 0.05, t * 1.8], [x, y0 + 0.025, z], frame);
    [-1, 1].forEach((side) => b.cyl('metal', 0.005, 0.2, [x + side * 0.03, y0 + 0.28, z + 0.032], '#f1f1ee', { n: 8 }));
  });
}

/** Three outer walls with a lined room inside. The front is left open for the shop window. */
export function shell(b, { w, h, d, z = 0, wall, color, floor = '#cbbfa9', lining = '#efebe2', y = 0, t = 0.05 }) {
  b.box(wall, [w, h, t], [0, y + h / 2, z - d / 2 + t / 2], color);
  b.box('inside', [w - t * 2, h, 0.01], [0, y + h / 2, z - d / 2 + t + 0.005], lining);
  b.box('inside', [w - t * 2, 0.012, d - t], [0, y + 0.006, z + t / 2], floor);
  b.box('inside', [w - t * 2, 0.012, d - t], [0, y + h - 0.006, z + t / 2], '#f7f5f0');
  [-1, 1].forEach((side) => {
    b.box(wall, [t, h, d], [side * (w / 2 - t / 2), y + h / 2, z], color);
    b.box('inside', [0.01, h, d - t], [side * (w / 2 - t - 0.005), y + h / 2, z + t / 2], lining);
  });
}

export function roof(b, { w, d, y, z = 0, wall = 'plaster', color = '#e4e0d8', rise = 0.11, cap = '#8f9497' }) {
  const t = 0.045;
  b.box('concrete', [w - 0.02, 0.05, d - 0.02], [0, y + 0.025, z], '#aeaca6');
  [-1, 1].forEach((side) => {
    b.box(wall, [w, rise + 0.05, t], [0, y + (rise + 0.05) / 2, z + side * (d / 2 - t / 2)], color);
    b.box(wall, [t, rise + 0.05, d], [side * (w / 2 - t / 2), y + (rise + 0.05) / 2, z], color);
    b.box('frame', [w + 0.012, 0.012, t + 0.02], [0, y + rise + 0.056, z + side * (d / 2 - t / 2)], cap);
    b.box('frame', [t + 0.02, 0.012, d + 0.012], [side * (w / 2 - t / 2), y + rise + 0.056, z], cap);
  });
}

/** Rooftop cooling unit with its fan. */
export function chiller(b, at, turn = 0) {
  b.group(at, turn, () => {
    b.box('satin', [0.24, 0.17, 0.12], [0, 0.105, 0], '#dcdedc', { r: 0.008 });
    b.cyl('frame', 0.066, 0.006, [-0.035, 0.105, 0.062], '#1d2225', { turn: [Math.PI / 2, 0, 0], n: 24 });
    [0.02, 0.042, 0.063].forEach((r) => b.ring('frame', r, 0.0022, [-0.035, 0.105, 0.067], '#8b9195', { n: 22 }));
    for (let i = 0; i < 6; i += 1) b.box('frame', [0.05, 0.006, 0.004], [0.08, 0.05 + i * 0.022, 0.062], '#a2a7a9');
    [-0.09, 0.09].forEach((x) => b.box('frame', [0.02, 0.02, 0.13], [x, 0.01, 0], '#54595c'));
  });
}

/** The black water tank on almost every roof in the city. */
export function tank(b, [x, y, z]) {
  b.box('concrete', [0.3, 0.05, 0.3], [x, y + 0.025, z], '#9d9b95');
  b.cyl('satin', 0.12, 0.22, [x, y + 0.16, z], '#1d2023', { n: 26 });
  [0.09, 0.14, 0.19, 0.24].forEach((up) => b.ring('satin', 0.12, 0.005, [x, y + up, z], '#2a2e32', { turn: [Math.PI / 2, 0, 0], n: 26 }));
  b.cyl('satin', 0.12, 0.04, [x, y + 0.29, z], '#1d2023', { top: 0.045, n: 26 });
  b.cyl('satin', 0.045, 0.016, [x, y + 0.318, z], '#2c3034', { n: 16 });
  b.tube('frame', [[x + 0.12, y + 0.08, z], [x + 0.18, y + 0.08, z], [x + 0.18, y + 0.01, z + 0.1]], 0.008, '#b9bdbd', { n: 10 });
}

export const drain = (b, x, z, height) => {
  b.cyl('satin', 0.014, height, [x, height / 2, z], '#c9cbc7', { n: 10 });
  for (let y = 0.15; y < height; y += 0.35) b.box('frame', [0.036, 0.01, 0.036], [x, y, z], '#84888a');
};

export function shelves(b, { w, h, d = 0.1, levels = 4, goods, size = [0.035, 0.075], frame = '#e7e5df', full = 0.94, back = true }) {
  const gap = h / levels;
  if (back) b.box('inside', [w, h, 0.008], [0, h / 2, -d / 2], frame);
  for (let level = 0; level < levels; level += 1) {
    const y = level * gap + 0.02;
    b.box('inside', [w, 0.007, d], [0, y, 0], frame);
    let [left, width, height, color] = [0];
    for (let x = -w / 2 + 0.004; x < w / 2 - size[0] * 0.5;) {
      // A few of the same thing stand side by side, as on a real shelf.
      if (!left) [left, width, height, color] = [3 + Math.floor(b.random() * 4), size[0] * (0.75 + b.random() * 0.6), Math.min(gap * 0.82, size[1] * (0.65 + b.random() * 0.6)), pick(b, goods)];
      left -= 1;
      if (b.random() < full && x + width < w / 2) b.box('inside', [width * 0.8, height, d * 0.72], [x + width / 2, y + height / 2 + 0.004, 0.006], color);
      x += width;
    }
  }
}

export const lights = (b, xs, y, zs, [w, d] = [0.32, 0.03]) => xs.forEach((x) => zs.forEach((z) => b.box('lamp', [w, 0.008, d], [x, y, z], '#fffaf0')));

export const planter = (b, at, [w, h, d], { pot = '#5c5f61', plant = 0.13, turn = 0 } = {}) => b.group(at, turn, () => {
  b.box('concrete', [w, h, d], [0, h / 2, 0], pot, { r: 0.008 });
  b.box('hedge', [w * 0.94, plant, d * 0.92], [0, h + plant / 2 - 0.01, 0], '#ffffff', { r: 0.035 });
});

export const bollard = (b, x, z) => {
  b.cyl('metal', 0.016, 0.2, [x, 0.1, z], '#c9ced1', { n: 14 });
  b.cyl('frame', 0.017, 0.02, [x, 0.165, z], '#d9a514', { n: 14 });
};

/* ---------- Shopping: a two-storey stone and glass mall ---------- */

function mall(b) {
  const [w, d, z] = [2.24, 1.32, -0.13];
  shell(b, { w, h: 0.8, d, z, wall: 'stone', color: '#efe8da', floor: '#d9d5cc' });
  shell(b, { w, h: 0.88, d, z, y: 0.86, wall: 'stone', color: '#efe8da', floor: '#b8946a' });
  b.box('concrete', [w, 0.06, d], [0, 0.83, z], '#d7d2c7');
  roof(b, { w, d, y: 1.74, z, wall: 'stone', color: '#efe8da', rise: 0.1 });

  // The stone portal around the glass.
  [-1, 1].forEach((side) => b.box('stone', [0.17, 2, 0.24], [side * 1.07, 1, 0.52], '#f6f1e6', { r: 0.006 }));
  b.box('stone', [2.31, 0.36, 0.26], [0, 1.86, 0.53], '#f6f1e6', { r: 0.006 });
  b.box('frame', [1.97, 0.1, 0.05], [0, 0.82, 0.53], STEEL);
  glazing(b, { x0: -0.985, x1: 0.985, y0: 0, y1: 0.77, z: 0.5, cols: 5, door: [2] });
  glazing(b, { x0: -0.985, x1: 0.985, y0: 0.87, y1: 1.68, z: 0.5, cols: 5 });
  b.box('frame', [0.82, 0.026, 0.36], [0, 0.6, 0.68], '#2e3337');
  b.box('wood', [0.79, 0.008, 0.33], [0, 0.583, 0.68], '#c78a4e');
  lights(b, [-0.24, 0, 0.24], 0.578, [0.7], [0.05, 0.05]);

  // Ground floor: phones and laptops on oak tables, a wall of screens.
  lights(b, [-0.72, -0.24, 0.24, 0.72], 0.78, [-0.45, -0.1, 0.25]);
  [[-0.68, 0.16], [0.68, 0.16], [-0.68, -0.3], [0.68, -0.3], [0, -0.34]].forEach(([x, tz]) => {
    b.box('inside', [0.42, 0.022, 0.2], [x, 0.215, tz], '#c99a63');
    [-0.18, 0.18].forEach((leg) => b.box('inside', [0.022, 0.2, 0.17], [x + leg, 0.1, tz], '#b58550'));
    [-0.14, 0, 0.14].forEach((dx) => {
      b.box('inside', [0.075, 0.005, 0.052], [x + dx, 0.229, tz + 0.03], '#a9adb1');
      b.box('lamp', [0.075, 0.05, 0.004], [x + dx, 0.256, tz + 0.002], pick(b, ['#5f8fc2', '#7a6ab0', '#3f8f8a', '#c98a5a']));
    });
  });
  for (let i = 0; i < 6; i += 1) {
    const x = -0.82 + i * 0.328;
    b.box('inside', [0.3, 0.2, 0.012], [x, 0.5, -0.725], '#14171a');
    b.box('lamp', [0.28, 0.18, 0.006], [x, 0.5, -0.716], ['#2f6fa8', '#b3523a', '#3a8c6b', '#d19a3a', '#5a4a94', '#2a8aa0'][i]);
  }
  b.group([0, 0, -0.68], 0, () => shelves(b, { w: 1.9, h: 0.34, levels: 3, goods: ['#e9e7e2', '#33383d', '#c9ced3', '#8a9097'], size: [0.06, 0.06] }));

  // First floor: clothes rails and dressed figures at the window.
  lights(b, [-0.72, -0.24, 0.24, 0.72], 1.72, [-0.45, -0.1, 0.25]);
  [-0.66, 0, 0.66].forEach((x) => [-0.42, -0.05].forEach((rz) => {
    b.cyl('inside', 0.006, 0.46, [x, 1.2, rz], '#c4c8ca', { turn: [0, 0, Math.PI / 2], n: 8 });
    [-0.22, 0.22].forEach((leg) => b.cyl('inside', 0.006, 0.33, [x + leg, 1.04, rz], '#c4c8ca', { n: 8 }));
    for (let i = 0; i < 13; i += 1) b.box('inside', [0.014, 0.17 + b.random() * 0.07, 0.11], [x - 0.19 + i * 0.032, 1.09, rz], pick(b, GOODS.clothes));
  }));
  [[-0.8, '#8d3b34', '#22303c'], [-0.4, '#d7c7a7', '#54708a'], [0.4, '#30485e', '#c9b79c'], [0.8, '#7b7f5a', '#2a2d30']].forEach(([x, top, legs]) => {
    b.cyl('inside', 0.052, 0.012, [x, 0.88, 0.33], '#f1efea', { n: 20 });
    [-0.018, 0.018].forEach((dx) => b.cyl('inside', 0.012, 0.21, [x + dx, 0.99, 0.33], legs, { top: 0.017, n: 10 }));
    b.cyl('inside', 0.034, 0.17, [x, 1.17, 0.33], top, { top: 0.042, n: 14 });
    [-1, 1].forEach((side) => b.cyl('inside', 0.01, 0.17, [x + side * 0.05, 1.16, 0.33], top, { n: 8, turn: [0, 0, side * 0.12] }));
    b.ball('inside', 0.024, [x, 1.3, 0.33], '#e8e2d8', { scale: [0.85, 1.15, 0.95] });
  });

  chiller(b, [-0.7, 1.79, -0.42]);
  chiller(b, [-0.35, 1.79, -0.42]);
  chiller(b, [0.02, 1.79, -0.42]);
  b.box('frame', [0.62, 0.03, 0.4], [0.62, 1.84, -0.3], '#7b8185');
  b.box('window', [0.56, 0.02, 0.34], [0.62, 1.857, -0.3], '#7fa3b5');
  drain(b, -1.14, -0.5, 1.74);
  [-0.86, 0.86].forEach((x) => planter(b, [x, 0, 0.8], [0.36, 0.13, 0.14], { pot: '#d8d3c8' }));
  [-0.42, 0.42].forEach((x) => bollard(b, x, 1.02));
}

/* ---------- Food: a brick restaurant with a terrace ---------- */

export function parasol(b, x, z, color) {
  b.cyl('frame', 0.008, 0.62, [x, 0.31, z], '#e8e4da', { n: 10 });
  b.cyl('concrete', 0.055, 0.025, [x, 0.012, z], '#77797a', { n: 20 });
  b.cyl('fabric', 0.32, 0.12, [x, 0.6, z], color, { top: 0.008, n: 8, open: true });
  b.cyl('fabric', 0.32, 0.035, [x, 0.523, z], color, { n: 8, open: true });
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2;
    b.tube('frame', [[x, 0.656, z], [x + Math.sin(angle) * 0.318, 0.542, z + Math.cos(angle) * 0.318]], 0.003, '#b8b2a4', { n: 2, sides: 4 });
  }
}

export function terraceTable(b, x, z, turn = 0) {
  b.group([x, 0, z], turn, () => {
    b.cyl('wood', 0.115, 0.014, [0, 0.185, 0], '#b57b45', { n: 26 });
    b.cyl('frame', 0.009, 0.18, [0, 0.09, 0], STEEL, { n: 10 });
    b.cyl('frame', 0.06, 0.008, [0, 0.006, 0], STEEL, { n: 18 });
    b.cyl('satin', 0.032, 0.005, [-0.04, 0.195, 0.03], '#f5f3ee', { n: 18 });
    b.cyl('satin', 0.014, 0.034, [0.05, 0.209, -0.02], '#c8402b', { top: 0.012, n: 12 });
    [-1, 1].forEach((side) => b.group([side * 0.18, 0, 0], side * (Math.PI / 2), () => {
      b.box('wood', [0.1, 0.01, 0.1], [0, 0.115, 0], '#b57b45', { r: 0.004 });
      [-0.043, 0.043].forEach((lx) => {
        b.cyl('frame', 0.0045, 0.115, [lx, 0.057, -0.043], STEEL, { n: 6 });
        b.cyl('frame', 0.0045, 0.25, [lx, 0.125, 0.048], STEEL, { n: 6 });
      });
      [0.185, 0.225].forEach((y) => b.box('wood', [0.1, 0.02, 0.007], [0, y, 0.048], '#b57b45'));
    }));
  });
}

function restaurant(b) {
  const [w, d, z, h] = [2.05, 1.2, -0.16, 0.98];
  shell(b, { w, h, d, z, wall: 'brick', color: '#ffffff', floor: '#8a5f3a', lining: '#d9c7ab' });
  roof(b, { w, d, y: h, z, wall: 'brick', color: '#ffffff', rise: 0.16, cap: '#d5cdbf' });
  [-1, 1].forEach((side) => b.box('brick', [0.2, h, 0.08], [side * 0.925, h / 2, 0.43], '#ffffff'));
  b.box('brick', [w, 0.4, 0.08], [0, 0.96, 0.43], '#ffffff');
  b.box('brick', [1.12, 0.17, 0.07], [0.27, 0.085, 0.43], '#ffffff');
  glazing(b, { x0: -0.29, x1: 0.825, y0: 0.17, y1: 0.76, z: 0.43, cols: 6, rows: 3, frame: '#1b1e20', t: 0.013 });
  glazing(b, { x0: -0.825, x1: -0.3, y0: 0, y1: 0.76, z: 0.43, cols: 1, door: [0], frame: '#1b1e20' });

  // Name board with swan-neck lamps over it.
  b.box('wood', [1.72, 0.2, 0.03], [0, 1.0, 0.485], '#5a3a22', { r: 0.004 });
  [-0.6, 0, 0.6].forEach((x) => {
    b.tube('frame', [[x, 1.13, 0.47], [x, 1.2, 0.52], [x, 1.21, 0.6], [x, 1.16, 0.63]], 0.006, '#1b1e20', { n: 14 });
    b.cyl('frame', 0.038, 0.034, [x, 1.15, 0.632], '#1b1e20', { top: 0.012, n: 18, open: true });
    b.ball('lamp', 0.013, [x, 1.14, 0.632], '#ffe9bd', { n: 10 });
  });

  // Canvas awning over the window.
  const stripes = 12;
  for (let i = 0; i < stripes; i += 1) {
    const x = -0.31 + (i + 0.5) * (1.16 / stripes);
    const color = i % 2 ? '#f3ecdf' : '#a3271c';
    b.box('fabric', [1.16 / stripes, 0.006, 0.34], [x, 0.775, 0.6], color, { turn: [0.5, 0, 0] });
    b.box('fabric', [1.16 / stripes, 0.05, 0.005], [x, 0.668, 0.749], color);
  }

  // Inside: pendant lamps, an open kitchen counter, a wall of bottles.
  [-0.55, -0.15, 0.25, 0.65].forEach((x) => {
    b.cyl('frame', 0.002, 0.3, [x, 0.82, 0.05], '#1b1e20', { n: 5 });
    b.cyl('frame', 0.05, 0.04, [x, 0.66, 0.05], '#1b1e20', { top: 0.015, n: 18, open: true });
    b.ball('lamp', 0.02, [x, 0.645, 0.05], '#ffdf9e', { n: 10 });
  });
  b.box('inside', [1.5, 0.24, 0.16], [0.1, 0.12, -0.34], '#6b4426');
  b.box('inside', [1.56, 0.018, 0.2], [0.1, 0.249, -0.33], '#ece7dc');
  b.group([0.1, 0.34, -0.66], 0, () => shelves(b, { w: 1.5, h: 0.42, levels: 3, goods: GOODS.bottles, size: [0.026, 0.1], frame: '#7a5030', d: 0.08 }));
  [-0.5, -0.2, 0.1, 0.4, 0.7].forEach((x) => {
    b.cyl('inside', 0.036, 0.012, [x, 0.17, -0.19], '#2a2e31', { n: 16 });
    b.cyl('inside', 0.006, 0.17, [x, 0.085, -0.19], '#2a2e31', { n: 8 });
  });
  [[0.05, 0.15], [0.5, 0.15]].forEach(([x, tz]) => {
    b.box('inside', [0.24, 0.012, 0.15], [x, 0.18, tz], '#a8743f');
    b.cyl('inside', 0.008, 0.18, [x, 0.09, tz], '#2a2e31', { n: 8 });
    [-0.17, 0.17].forEach((dx) => b.box('inside', [0.08, 0.11, 0.12], [x + dx, 0.055, tz], '#8a3a2a'));
  });

  // Roof: kitchen exhaust, cooling, water.
  b.cyl('metal', 0.075, 0.42, [-0.62, 1.24, -0.4], '#b9bec1', { n: 20 });
  b.cyl('metal', 0.1, 0.05, [-0.62, 1.49, -0.4], '#b9bec1', { top: 0.02, n: 20 });
  b.box('metal', [0.42, 0.1, 0.12], [-0.38, 1.1, -0.4], '#b9bec1');
  chiller(b, [0.16, 1.03, -0.42]);
  tank(b, [0.68, 1.03, -0.42]);

  // Terrace.
  b.box('wood', [1.9, 0.03, 0.52], [0.02, 0.015, 0.76], '#a9774a');
  b.group([0, 0.03, 0], 0, () => {
    terraceTable(b, 0.06, 0.86, 0.12);
    terraceTable(b, 0.66, 0.86, -0.08);
    parasol(b, 0.36, 0.86, '#efe6d2');
  });
  planter(b, [-0.93, 0, 0.84], [0.12, 0.15, 0.36], { pot: '#2b2f32', plant: 0.16 });
  planter(b, [1.0, 0, 0.84], [0.12, 0.15, 0.36], { pot: '#2b2f32', plant: 0.16 });
  // Menu board on the pavement.
  [-1, 1].forEach((side) => b.box('wood', [0.17, 0.26, 0.012], [-0.55, 0.15, 0.98 + side * 0.028], '#6b4426', { turn: [side * -0.2, 0, 0] }));
}

/* ---------- Grocery: a neighbourhood supermarket ---------- */

export function fruitStand(b, x, z, kinds) {
  kinds.forEach(([color, radius], i) => {
    const [row, column] = [Math.floor(i / 4), i % 4];
    const at = [x + (column - 1.5) * 0.205, 0.2 - row * 0.1, z + row * 0.17];
    b.group(at, 0, () => {
      const wood = '#b8895a';
      b.box('wood', [0.195, 0.012, 0.16], [0, 0, 0], wood, { turn: [0.24, 0, 0] });
      b.box('wood', [0.195, 0.055, 0.009], [0, 0.0, 0.08], wood);
      b.box('wood', [0.195, 0.06, 0.009], [0, 0.045, -0.08], wood);
      [-0.097, 0.097].forEach((side) => b.box('wood', [0.009, 0.06, 0.16], [side, 0.018, 0], wood, { turn: [0.24, 0, 0] }));
      const step = radius * 1.95;
      for (let fx = -0.083 + radius; fx < 0.086 - radius * 0.6; fx += step) {
        for (let fz = -0.066 + radius; fz < 0.07 - radius * 0.6; fz += step) {
          b.fruit(radius, [fx + (b.random() - 0.5) * 0.004, 0.01 + radius - fz * 0.24 + b.random() * radius * 0.7, fz], color);
        }
      }
    });
    if (row === 1) b.box('wood', [0.2, 0.09, 0.15], [at[0], 0.045, at[2]], '#8f6338');
    else b.box('wood', [0.2, 0.19, 0.15], [at[0], 0.095, at[2]], '#8f6338');
  });
}

export function trolley(b, x, z) {
  b.group([x, 0, z], Math.PI / 2, () => {
    const wire = '#cfd4d6';
    for (let i = 0; i <= 5; i += 1) {
      const y = 0.11 + i * 0.022;
      const grow = i * 0.004;
      b.box('metal', [0.15 + grow, 0.003, 0.003], [0, y, 0.05 + grow / 2], wire);
      b.box('metal', [0.15 + grow, 0.003, 0.003], [0, y, -0.05 - grow / 2], wire);
      b.box('metal', [0.003, 0.003, 0.1 + grow], [0.075 + grow / 2, y, 0], wire);
      b.box('metal', [0.003, 0.003, 0.1 + grow], [-0.075 - grow / 2, y, 0], wire);
    }
    for (let i = -3; i <= 3; i += 1) [-1, 1].forEach((side) => b.box('metal', [0.003, 0.115, 0.003], [i * 0.023, 0.165, side * 0.058], wire));
    b.box('metal', [0.15, 0.003, 0.1], [0, 0.11, 0], wire);
    b.box('metal', [0.17, 0.006, 0.09], [0, 0.035, 0], wire);
    b.tube('metal', [[-0.08, 0.035, 0.05], [-0.09, 0.14, 0.055], [-0.115, 0.245, 0.055]], 0.004, wire, { n: 8 });
    b.tube('metal', [[-0.08, 0.035, -0.05], [-0.09, 0.14, -0.055], [-0.115, 0.245, -0.055]], 0.004, wire, { n: 8 });
    b.cyl('satin', 0.008, 0.125, [-0.115, 0.245, 0], '#1e6b3a', { turn: [Math.PI / 2, 0, 0], n: 10 });
    [[-0.07, 0.042], [-0.07, -0.042], [0.07, 0.042], [0.07, -0.042]].forEach(([wx, wz]) => b.cyl('rubber', 0.014, 0.01, [wx, 0.014, wz], '#222528', { turn: [Math.PI / 2, 0, 0], n: 12 }));
  });
}

function supermarket(b) {
  const [w, d, z, h] = [2.3, 1.25, -0.16, 0.9];
  const green = '#1e6b3a';
  shell(b, { w, h, d, z, wall: 'plaster', color: '#f3f1ea', floor: '#dcdad4', lining: '#f4f2ec' });
  roof(b, { w, d, y: h, z, wall: 'plaster', color: '#f3f1ea', rise: 0.12 });
  [-1, 1].forEach((side) => b.box('plaster', [0.12, h, 0.09], [side * 1.09, h / 2, 0.45], '#f3f1ea'));
  b.box('satin', [2.34, 0.33, 0.13], [0, 0.955, 0.47], green, { r: 0.01 });
  b.box('satin', [2.35, 0.022, 0.14], [0, 0.783, 0.472], '#f2c230');
  glazing(b, { x0: -1.03, x1: 1.03, y0: 0, y1: 0.77, z: 0.44, cols: 6, door: [2], frame: '#d5d9da' });
  b.box('fabric', [2.2, 0.008, 0.38], [0, 0.72, 0.64], green, { turn: [0.32, 0, 0] });
  b.box('fabric', [2.2, 0.05, 0.006], [0, 0.638, 0.82], green);
  [-1.05, 1.05].forEach((x) => b.tube('frame', [[x, 0.62, 0.46], [x, 0.655, 0.815]], 0.006, '#d5d9da', { n: 2 }));

  lights(b, [-0.75, -0.25, 0.25, 0.75], 0.88, [-0.5, -0.2, 0.1, 0.32], [0.4, 0.025]);
  [-0.72, -0.28, 0.16, 0.6].forEach((x) => {
    [-1, 1].forEach((side) => b.group([x + side * 0.052, 0, -0.18], side * (Math.PI / 2), () => shelves(b, { w: 0.62, h: 0.42, levels: 4, goods: GOODS.grocery, d: 0.09, size: [0.04, 0.08] })));
    b.group([x, 0, 0.18], 0, () => shelves(b, { w: 0.19, h: 0.4, levels: 4, goods: GOODS.grocery, d: 0.09, size: [0.04, 0.08] }));
  });
  b.group([0, 0, -0.67], 0, () => {
    shelves(b, { w: 2.1, h: 0.62, levels: 5, goods: ['#f4f6f7', '#dfe9f0', '#4f93c4', '#e9b13b', '#d9604a', '#7fb36a'], d: 0.12, size: [0.035, 0.085], frame: '#dfe7ea' });
    for (let i = 0; i < 6; i += 1) b.box('lamp', [0.34, 0.03, 0.02], [-0.87 + i * 0.348, 0.65, 0.06], '#f2fbff');
  });
  b.box('inside', [0.32, 0.2, 0.13], [0.86, 0.1, 0.26], '#e9e6de');
  b.box('inside', [0.3, 0.012, 0.1], [0.86, 0.205, 0.26], '#2d3135');
  b.box('lamp', [0.07, 0.05, 0.006], [0.94, 0.26, 0.26], '#7fb6d8');

  fruitStand(b, -0.6, 0.66, [['#e07a1f', 0.021], ['#c92a20', 0.022], ['#efb92d', 0.021], ['#6f9f35', 0.022], ['#c4392b', 0.019], ['#5f2f63', 0.013], ['#8a5a34', 0.02], ['#d6432f', 0.013]]);
  fruitStand(b, 0.55, 0.66, [['#4f8a2f', 0.03], ['#e3cf58', 0.018], ['#d9571f', 0.019], ['#7a2331', 0.02], ['#b9cf4a', 0.02], ['#e88f2a', 0.019], ['#3f7a35', 0.016], ['#efe2c0', 0.017]]);
  [0.0, 0.055, 0.11].forEach((shift) => trolley(b, 1.12, 0.62 + shift * 1.1));
  chiller(b, [-0.75, 0.95, -0.45]);
  chiller(b, [-0.4, 0.95, -0.45]);
  chiller(b, [-0.05, 0.95, -0.45]);
  tank(b, [0.78, 0.95, -0.42]);
  drain(b, -1.17, -0.4, 0.9);
}

/* ---------- Health: a pharmacy with a clinic above ---------- */

export function cross(b, at, size, turn = 0) {
  b.group(at, turn, () => {
    [[size, size * 0.34], [size * 0.34, size]].forEach(([w, h]) => {
      b.box('frame', [w + 0.018, h + 0.018, 0.05], [0, 0, 0], '#e9eeec');
      b.box('lamp', [w, h, 0.058], [0, 0, 0], '#12a150');
    });
  });
}

function pharmacy(b) {
  const [w, d, z] = [1.86, 1.2, -0.14];
  const green = '#0f7a43';
  shell(b, { w, h: 0.84, d, z, wall: 'tiles', color: '#fbfcfb', floor: '#e6e9e8', lining: '#f6f8f7' });
  b.box('plaster', [w, 0.76, d], [0, 1.22, z], '#f4f6f5');
  b.box('concrete', [w + 0.06, 0.05, d + 0.06], [0, 0.86, z], '#dfe3e2');
  roof(b, { w, d, y: 1.6, z, color: '#f4f6f5', rise: 0.11 });
  [-1, 1].forEach((side) => b.box('tiles', [0.13, 0.84, 0.09], [side * 0.865, 0.42, 0.44], '#fbfcfb'));
  glazing(b, { x0: -0.8, x1: 0.8, y0: 0, y1: 0.62, z: 0.44, cols: 4, door: [1], frame: '#e8ecea' });
  b.box('satin', [1.9, 0.24, 0.1], [0, 0.74, 0.485], '#fdfefd', { r: 0.008 });
  b.box('satin', [1.905, 0.026, 0.105], [0, 0.632, 0.485], green);

  // Clinic windows with blinds.
  [-0.58, 0, 0.58].forEach((x) => {
    b.box('window', [0.44, 0.36, 0.02], [x, 1.26, 0.462], '#5d7683');
    for (let i = 0; i < 9; i += 1) b.box('satin', [0.41, 0.011, 0.004], [x, 1.415 - i * 0.02, 0.474], '#edf1ef');
    b.box('frame', [0.47, 0.018, 0.034], [x, 1.45, 0.47], '#e8ecea');
    b.box('frame', [0.47, 0.018, 0.034], [x, 1.075, 0.47], '#e8ecea');
    [-0.227, 0, 0.227].forEach((dx) => b.box('frame', [0.016, 0.38, 0.03], [x + dx, 1.262, 0.47], '#e8ecea'));
    b.box('concrete', [0.52, 0.02, 0.07], [x, 1.056, 0.485], '#d3d8d6');
  });

  lights(b, [-0.55, 0, 0.55], 0.82, [-0.4, 0, 0.3]);
  b.group([0, 0, -0.64], 0, () => shelves(b, { w: 1.72, h: 0.66, levels: 6, goods: GOODS.medicine, size: [0.034, 0.06], d: 0.1, frame: '#f4f7f6' }));
  [-1, 1].forEach((side) => b.group([side * 0.81, 0, -0.18], side * (-Math.PI / 2), () => shelves(b, { w: 0.74, h: 0.6, levels: 5, goods: GOODS.medicine, size: [0.038, 0.065], d: 0.09, frame: '#f4f7f6' })));
  b.box('inside', [0.95, 0.23, 0.14], [0.08, 0.115, -0.32], '#f2f5f4');
  b.box('inside', [0.99, 0.014, 0.17], [0.08, 0.236, -0.31], '#cfd8d5');
  b.box('lamp', [0.1, 0.034, 0.006], [0.08, 0.13, -0.247], '#19a65a');
  b.box('lamp', [0.034, 0.1, 0.006], [0.08, 0.13, -0.247], '#19a65a');
  b.box('lamp', [0.075, 0.055, 0.006], [0.36, 0.29, -0.3], '#8fc0dc');
  b.group([0.38, 0, 0.12], 0, () => shelves(b, { w: 0.42, h: 0.26, levels: 3, goods: GOODS.medicine, d: 0.12, size: [0.04, 0.055], back: false }));

  cross(b, [0.8, 0.752, 0.52], 0.15);
  // The lit cross that sticks out over the pavement.
  b.box('frame', [0.02, 0.02, 0.2], [0.8, 1.3, 0.56], '#cfd6d3');
  cross(b, [0.8, 1.3, 0.76], 0.25, Math.PI / 2);

  // Step-free ramp.
  b.box('concrete', [0.46, 0.03, 0.4], [-0.2, 0.008, 0.68], '#c9ccca', { turn: [0.05, 0, 0] });
  [-0.44, 0.04].forEach((x) => {
    b.tube('metal', [[x, 0.02, 0.86], [x, 0.21, 0.86], [x, 0.225, 0.8], [x, 0.24, 0.55], [x, 0.23, 0.5], [x, 0.02, 0.5]], 0.007, '#d8dddd', { n: 40 });
  });
  chiller(b, [-0.55, 1.65, -0.4]);
  chiller(b, [-0.18, 1.65, -0.4]);
  tank(b, [0.55, 1.65, -0.38]);
  drain(b, 0.95, -0.3, 1.6);
  planter(b, [0.62, 0, 0.62], [0.36, 0.12, 0.13], { pot: '#e1e5e3' });
}

/* ---------- Stays: a five-storey hotel ---------- */

export function palm(b, [x, y, z], height = 0.8) {
  const lean = 0.05;
  b.tube('bark', [[x, y, z], [x + lean * 0.3, y + height * 0.5, z], [x + lean, y + height, z]], 0.022, '#8c7355', { n: 10, sides: 8 });
  for (let i = 0; i < 13; i += 1) {
    const angle = i * 2.4;
    const rise = 0.55 - (i / 13) * 1.05;
    let [px, py, pz] = [x + lean, y + height, z];
    for (let s = 0; s < 5; s += 1) {
      const dip = rise - s * 0.36;
      const length = 0.085;
      const [nx, ny, nz] = [px + Math.cos(angle) * Math.cos(dip) * length, py + Math.sin(dip) * length, pz + Math.sin(angle) * Math.cos(dip) * length];
      b.add('palm', once(`palm:${s}`, () => {
        const strip = new PlaneGeometry(0.088, 0.17 * Math.sin(((s + 1.1) / 6) * Math.PI) + 0.03);
        const { uv } = strip.attributes;
        for (let v = 0; v < uv.count; v += 1) uv.setX(v, (s + uv.getX(v)) / 5);
        return strip.rotateX(-Math.PI / 2);
      }), [(px + nx) / 2, (py + ny) / 2, (pz + nz) / 2], i % 3 ? '#6f9440' : '#57802f', [0, -angle, dip]);
      [px, py, pz] = [nx, ny, nz];
    }
  }
}

function hotel(b) {
  const [w, d, z] = [1.96, 1.16, -0.2];
  const cream = '#f1e7d5';
  shell(b, { w, h: 0.7, d, z, wall: 'stone', color: '#e6dac3', floor: '#e8dfd0', lining: '#d8c19a' });
  const floors = 4;
  const storey = 0.5;
  b.box('plaster', [w, floors * storey, d - 0.06], [0, 0.72 + (floors * storey) / 2, z - 0.03], cream);
  for (let floor = 0; floor < floors; floor += 1) {
    const y = 0.72 + floor * storey;
    b.box('concrete', [w + 0.04, 0.035, d + 0.02], [0, y, z + 0.01], '#f7f2e8');
    [-0.735, -0.245, 0.245, 0.735].forEach((x) => {
      const awake = b.random() > 0.45;
      b.box('window', [0.38, 0.39, 0.02], [x, y + 0.225, 0.352], awake ? '#b98d52' : '#33434d');
      b.box('frame', [0.012, 0.39, 0.03], [x, y + 0.225, 0.36], '#5b4a35');
      b.box('frame', [0.4, 0.014, 0.03], [x, y + 0.42, 0.36], '#5b4a35');
      [-0.195, 0.195].forEach((dx) => b.box('frame', [0.014, 0.4, 0.03], [x + dx, y + 0.225, 0.36], '#5b4a35'));
      [-0.15, 0.15].forEach((dx) => {
        for (let fold = 0; fold < 3; fold += 1) b.cyl('satin', 0.013, 0.37, [x + dx + (fold - 1) * 0.021, y + 0.215, 0.366], '#efe6d6', { n: 8 });
      });
      // Balcony with a glass front.
      b.box('concrete', [0.445, 0.028, 0.18], [x, y + 0.012, 0.46], '#f7f2e8');
      b.box('glass', [0.43, 0.15, 0.006], [x, y + 0.1, 0.545]);
      b.box('metal', [0.445, 0.012, 0.014], [x, y + 0.182, 0.545], '#d9d4c8');
      [-1, 1].forEach((side) => {
        b.box('glass', [0.006, 0.15, 0.15], [x + side * 0.218, y + 0.1, 0.47]);
        b.box('metal', [0.01, 0.012, 0.17], [x + side * 0.218, y + 0.182, 0.462], '#d9d4c8');
      });
      if (b.random() > 0.5) {
        b.box('wood', [0.07, 0.01, 0.07], [x + 0.06, y + 0.08, 0.48], '#a9774a');
        b.cyl('hedge', 0.025, 0.06, [x - 0.15, y + 0.08, 0.5], '#ffffff', { n: 10 });
        b.cyl('satin', 0.02, 0.04, [x - 0.15, y + 0.045, 0.5], '#b8603c', { n: 10 });
      }
    });
    [-1, 1].forEach((side) => [-0.5, -0.05].forEach((wz) => {
      b.box('window', [0.02, 0.28, 0.22], [side * 0.976, y + 0.25, wz], b.random() > 0.5 ? '#b98d52' : '#33434d');
      b.box('concrete', [0.05, 0.018, 0.26], [side * 0.99, y + 0.1, wz], '#f7f2e8');
    }));
  }
  const top = 0.72 + floors * storey;
  roof(b, { w, d, y: top, z, color: cream, rise: 0.12, cap: '#c9b48d' });
  tank(b, [-0.66, top + 0.05, -0.42]);
  chiller(b, [-0.2, top + 0.05, -0.48]);
  chiller(b, [0.14, top + 0.05, -0.48]);
  b.box('plaster', [0.42, 0.3, 0.36], [0.66, top + 0.2, -0.44], cream);

  // Lobby, seen through the glass.
  [-1, 1].forEach((side) => b.box('stone', [0.16, 0.7, 0.1], [side * 0.9, 0.35, 0.34], '#e6dac3'));
  glazing(b, { x0: -0.82, x1: 0.82, y0: 0, y1: 0.68, z: 0.34, cols: 5, door: [2], frame: '#8a7350' });
  lights(b, [-0.5, 0.5], 0.685, [-0.1], [0.05, 0.05]);
  [[0, -0.05]].forEach(([x, cz]) => {
    b.ring('lamp', 0.11, 0.008, [x, 0.6, cz], '#ffdf9e', { turn: [Math.PI / 2, 0, 0] });
    b.ring('lamp', 0.065, 0.007, [x, 0.565, cz], '#ffdf9e', { turn: [Math.PI / 2, 0, 0] });
  });
  b.box('inside', [0.8, 0.25, 0.13], [0, 0.125, -0.5], '#7a4f2e');
  b.box('inside', [0.84, 0.014, 0.16], [0, 0.257, -0.5], '#f3ede2');
  b.box('inside', [1.1, 0.42, 0.02], [0, 0.42, -0.71], '#5a3a22');
  [-0.56, 0.56].forEach((x) => {
    b.box('inside', [0.3, 0.07, 0.13], [x, 0.06, 0.02], '#3d5a5e');
    b.box('inside', [0.3, 0.1, 0.04], [x, 0.12, -0.04], '#3d5a5e');
    b.cyl('inside', 0.055, 0.01, [x, 0.08, 0.17], '#c9a76a', { n: 18 });
    b.cyl('inside', 0.03, 0.08, [x + 0.22 * Math.sign(x), 0.04, -0.05], '#f3ede2', { n: 14 });
    b.ball('hedge', 0.06, [x + 0.22 * Math.sign(x), 0.14, -0.05], '#ffffff');
  });
  b.box('inside', [0.34, 0.006, 0.6], [0, 0.015, 0.03], '#8c2f33');

  // Drive-up canopy on two columns.
  b.box('plaster', [1.02, 0.07, 0.56], [0, 0.7, 0.66], '#fbf6ec', { r: 0.008 });
  b.box('metal', [1.03, 0.02, 0.57], [0, 0.735, 0.66], '#c9b48d');
  b.box('wood', [0.96, 0.008, 0.5], [0, 0.662, 0.66], '#b57b45');
  lights(b, [-0.3, 0, 0.3], 0.656, [0.55, 0.78], [0.045, 0.045]);
  [-0.42, 0.42].forEach((x) => {
    b.cyl('stone', 0.036, 0.66, [x, 0.33, 0.86], '#efe5d2', { n: 24 });
    b.box('stone', [0.1, 0.03, 0.1], [x, 0.015, 0.86], '#d9cdb6');
  });
  b.box('fabric', [0.3, 0.004, 0.62], [0, 0.003, 0.68], '#8c2f33');
  // Luggage trolley.
  b.group([0.62, 0, 0.66], 0.3, () => {
    b.box('satin', [0.2, 0.014, 0.12], [0, 0.04, 0], '#7d2a2d', { r: 0.004 });
    b.tube('metal', [[-0.095, 0.04, 0], [-0.095, 0.24, 0], [0, 0.31, 0], [0.095, 0.24, 0], [0.095, 0.04, 0]], 0.006, '#e3bd63', { n: 40 });
    b.box('satin', [0.08, 0.1, 0.06], [-0.035, 0.097, 0], '#4a5d49', { r: 0.008 });
    b.box('satin', [0.07, 0.07, 0.06], [0.05, 0.082, 0.01], '#a86b38', { r: 0.008 });
  });
  palm(b, [-0.92, 0, 0.78], 0.86);
  palm(b, [0.98, 0, 0.84], 0.72);
  planter(b, [-0.72, 0, 0.56], [0.3, 0.1, 0.16], { pot: '#e6dac3' });
}

/* ---------- Rides: a cab station with charging bays ---------- */

function cabStation(b) {
  const yellow = '#f2b705';
  b.box('asphalt', [2.42, 0.016, 1.62], [0, 0.008, 0.12], '#ffffff');
  [-1.02, -0.34, 0.34, 1.02].forEach((x) => b.box('matte', [0.022, 0.003, 0.72], [x, 0.018, 0.3], '#f4f4f0'));
  b.box('matte', [2.06, 0.003, 0.022], [0, 0.018, -0.06], '#f4f4f0');

  // Steel canopy.
  b.box('satin', [2.46, 0.11, 1.12], [0, 1.0, -0.12], '#f7f8f8', { r: 0.012 });
  b.box('satin', [2.475, 0.05, 1.135], [0, 1.0, -0.12], yellow, { r: 0.006 });
  b.box('ribs', [2.38, 0.008, 1.04], [0, 0.942, -0.12], '#eef0f0');
  lights(b, [-0.75, 0, 0.75], 0.936, [-0.36, 0.12], [0.46, 0.05]);
  [-0.82, 0.82].forEach((x) => {
    b.cyl('metal', 0.035, 0.95, [x, 0.475, -0.42], '#cfd4d6', { n: 20 });
    b.box('concrete', [0.18, 0.06, 0.18], [x, 0.03, -0.42], '#b5b3ad');
    b.cyl('satin', 0.0365, 0.2, [x, 0.2, -0.42], yellow, { n: 20 });
  });

  // Dispatch office.
  b.group([0, 0, -0.56], 0, () => {
    b.box('satin', [0.86, 0.06, 0.36], [0, 0.03, 0], '#33393e');
    b.box('satin', [0.86, 0.2, 0.36], [0, 0.16, 0], '#eceeed');
    b.box('satin', [0.86, 0.12, 0.36], [0, 0.74, 0], '#33393e');
    b.box('glass', [0.84, 0.42, 0.34], [0, 0.47, 0]);
    [-0.42, -0.14, 0.14, 0.42].forEach((x) => [-0.17, 0.17].forEach((fz) => b.box('frame', [0.016, 0.42, 0.016], [x, 0.47, fz], STEEL)));
    b.box('inside', [0.6, 0.02, 0.12], [0, 0.3, 0.04], '#a9774a');
    [-0.18, 0.16].forEach((x) => b.box('lamp', [0.12, 0.08, 0.006], [x, 0.36, 0], '#6fb0dc'));
    b.box('inside', [0.8, 0.42, 0.01], [0, 0.47, -0.16], '#d9d5ca');
    b.box('lamp', [0.5, 0.01, 0.03], [0, 0.67, 0], '#fffaf0');
  });

  // Chargers.
  [-0.68, 0.68].forEach((x) => b.group([x, 0, -0.16], 0, () => {
    b.box('concrete', [0.16, 0.03, 0.12], [0, 0.015, 0], '#b5b3ad');
    b.box('satin', [0.11, 0.38, 0.075], [0, 0.22, 0], '#f7f8f8', { r: 0.014 });
    b.box('satin', [0.113, 0.06, 0.078], [0, 0.36, 0], '#1f2529', { r: 0.008 });
    b.box('lamp', [0.075, 0.04, 0.004], [0, 0.362, 0.04], '#5fd08a');
    b.tube('rubber', [[0.056, 0.24, 0], [0.12, 0.2, 0.02], [0.13, 0.08, 0.05], [0.09, 0.05, 0.09], [0.07, 0.16, 0.05]], 0.007, '#1b1e21', { n: 30 });
    b.box('satin', [0.02, 0.05, 0.03], [0.068, 0.18, 0.045], '#1f2529', { r: 0.004 });
  }));
  // Bench, bin and stop sign.
  b.group([-0.72, 0, -0.62], 0, () => {
    [0, 0.045, 0.09].forEach((bz) => b.box('wood', [0.5, 0.014, 0.036], [0, 0.12, -0.045 + bz], '#b57b45'));
    [0.18, 0.225].forEach((y) => b.box('wood', [0.5, 0.032, 0.012], [0, y, -0.075], '#b57b45'));
    [-0.2, 0.2].forEach((x) => b.box('frame', [0.014, 0.12, 0.13], [x, 0.06, 0], STEEL));
  });
  b.cyl('metal', 0.014, 1.3, [1.12, 0.65, 0.72], '#cfd4d6', { n: 12 });
  b.box('satin', [0.36, 0.3, 0.03], [1.12, 1.3, 0.72], yellow, { r: 0.012 });
  bollard(b, -1.12, 0.9);
  bollard(b, -0.8, 0.9);
}

/* ---------- Home help: a workshop with its shutter half up ---------- */

function workshop(b) {
  const [w, d, z, h] = [2.05, 1.2, -0.18, 0.92];
  const navy = '#22384f';
  shell(b, { w, h, d, z, wall: 'brick', color: '#e9ded6', floor: '#a9a7a1', lining: '#dcd8cf' });
  b.box('ribs', [w + 0.02, 0.62, d + 0.02], [0, h + 0.31, z], navy);
  roof(b, { w: w + 0.02, d: d + 0.02, y: h + 0.62, z, wall: 'ribs', color: navy, rise: 0.05 });
  [-0.62, 0, 0.62].forEach((x) => {
    b.box('window', [0.4, 0.24, 0.02], [x, h + 0.33, 0.44], '#62808f');
    b.box('frame', [0.43, 0.016, 0.03], [x, h + 0.455, 0.446], '#dfe3e4');
    b.box('frame', [0.43, 0.016, 0.03], [x, h + 0.205, 0.446], '#dfe3e4');
    [-0.207, 0, 0.207].forEach((dx) => b.box('frame', [0.014, 0.25, 0.028], [x + dx, h + 0.33, 0.446], '#dfe3e4'));
  });
  // Piers, shutter and side door.
  [[-0.965, 0.12], [0.3, 0.1], [0.965, 0.12]].forEach(([x, width]) => b.box('brick', [width, h, 0.09], [x, h / 2, 0.41], '#e9ded6'));
  b.box('satin', [w + 0.03, 0.2, 0.11], [0, 0.85, 0.425], '#e2701b', { r: 0.006 });
  b.box('ribs', [1.15, 0.2, 0.02], [-0.33, 0.67, 0.39], '#c9cfd2');
  b.box('frame', [1.15, 0.022, 0.03], [-0.33, 0.56, 0.392], '#7d8487');
  [-0.905, 0.25].forEach((x) => b.box('frame', [0.024, 0.76, 0.04], [x, 0.38, 0.395], '#7d8487'));
  glazing(b, { x0: 0.35, x1: 0.905, y0: 0, y1: 0.75, z: 0.4, cols: 1, door: [0], frame: '#dfe3e4' });

  // Bench, tools on the wall, parts on shelves.
  lights(b, [-0.55, 0.05, 0.6], 0.9, [-0.35, 0.1], [0.4, 0.03]);
  b.box('inside', [1.05, 0.34, 0.01], [-0.42, 0.52, -0.715], '#c9b186');
  for (let i = 0; i < 15; i += 1) {
    const [x, y] = [-0.88 + (i % 8) * 0.13, 0.6 - Math.floor(i / 8) * 0.15];
    b.box('inside', [0.014, 0.1, 0.012], [x, y, -0.7], pick(b, GOODS.tools));
    b.box('inside', [0.05 * (0.6 + b.random() * 0.6), 0.024, 0.014], [x, y + 0.045, -0.698], i % 2 ? '#8b9398' : '#4a4f54');
  }
  b.box('inside', [1.1, 0.03, 0.22], [-0.42, 0.26, -0.58], '#a8743f');
  [-0.9, -0.42, 0.06].forEach((x) => b.box('inside', [0.04, 0.25, 0.18], [x, 0.125, -0.58], '#7a5230'));
  [['#c8402b', -0.7], ['#2b63a8', -0.42], ['#d8a02a', -0.16]].forEach(([color, x]) => {
    b.box('inside', [0.15, 0.07, 0.08], [x, 0.31, -0.56], color);
    b.box('inside', [0.07, 0.014, 0.014], [x, 0.36, -0.56], '#23282c');
  });
  b.group([0.62, 0, -0.66], 0, () => shelves(b, { w: 0.62, h: 0.66, levels: 5, goods: GOODS.tools, size: [0.07, 0.08], d: 0.12, frame: '#8b9398' }));
  b.group([-0.93, 0, -0.2], Math.PI / 2, () => shelves(b, { w: 0.5, h: 0.6, levels: 4, goods: ['#8b9398', '#b8603c', '#4a4f54', '#d8a02a'], size: [0.06, 0.08], d: 0.1, frame: '#6d7478' }));
  b.cyl('inside', 0.05, 0.2, [0.16, 0.1, -0.55], '#c8402b', { n: 18 });

  // Outside: a ladder, paint tins, cooling unit.
  b.group([1.06, 0, 0.1], 0, () => {
    [-0.05, 0.05].forEach((lz) => b.box('metal', [0.012, 0.92, 0.018], [0.02, 0.45, lz], '#d3d7d8', { turn: [0, 0, 0.09] }));
    for (let i = 0; i < 8; i += 1) b.cyl('metal', 0.005, 0.1, [0.057 - i * 0.0098, 0.07 + i * 0.108, 0], '#d3d7d8', { turn: [Math.PI / 2, 0, 0], n: 8 });
  });
  [['#e2701b', 0.42, 0], ['#f3f3ef', 0.5, 0], ['#2b63a8', 0.455, 0.068]].forEach(([color, x, y]) => {
    b.cyl('metal', 0.034, 0.066, [x, y + 0.033, 0.55], '#c4c9cb', { n: 18 });
    b.cyl('satin', 0.0345, 0.04, [x, y + 0.033, 0.55], color, { n: 18 });
  });
  chiller(b, [-0.6, h + 0.67, -0.4]);
  tank(b, [0.6, h + 0.67, -0.4]);
  drain(b, -1.05, -0.2, 1.54);
}

/* ---------- Signs and anything that is not part of the building itself ---------- */

const OUTLETS = {
  Shopping: {
    make: mall,
    signs: [
      { id: 'mall', w: 1.8, h: 0.3, at: [0, 1.865, 0.664], parts: [{ text: 'HARBOUR MALL', size: 0.66, ink: '#fff6e0', font: 'serif', spacing: 0.14 }], board: '#2b2f33' },
      { id: 'mall-sale', w: 0.34, h: 0.5, at: [-0.79, 1.27, 0.512], board: '#b3322a', parts: [{ text: 'New', y: 0.34, size: 0.24, font: 'round' }, { text: 'season', y: 0.58, size: 0.2, font: 'round' }] },
    ],
  },
  Food: {
    make: restaurant,
    signs: [
      { id: 'food', w: 1.66, h: 0.18, at: [0, 1.0, 0.502], parts: [{ text: 'Dockyard Kitchen', size: 0.78, ink: '#ffdf9a', font: 'serif', spacing: 0.03 }] },
      { id: 'menu', w: 0.145, h: 0.225, at: [-0.55, 0.155, 1.017], tilt: -0.2, board: '#23282a', glow: false, parts: [{ text: 'Today', y: 0.16, size: 0.15, font: 'serif', ink: '#ffdf9a' }, { text: 'Biryani', y: 0.38, size: 0.11 }, { text: 'Masala dosa', y: 0.54, size: 0.11 }, { text: 'Penne', y: 0.7, size: 0.11 }, { text: 'Cold coffee', y: 0.86, size: 0.11 }] },
    ],
  },
  Grocery: {
    make: supermarket,
    signs: [
      { id: 'grocery', w: 1.5, h: 0.27, at: [-0.22, 0.965, 0.537], parts: [{ text: 'Fresh Lane', size: 0.88, font: 'round' }] },
      { id: 'grocery-sub', w: 0.62, h: 0.14, at: [0.74, 0.945, 0.537], parts: [{ text: 'Supermarket', size: 0.72, ink: '#f2c230' }] },
      { id: 'offer', w: 0.24, h: 0.27, at: [0.86, 0.42, 0.468], board: '#f2c230', glow: false, parts: [{ text: 'Mangoes', y: 0.28, size: 0.19, ink: '#1e4d2c' }, { text: '₹120', y: 0.62, size: 0.34, ink: '#b3261a', font: 'round' }] },
    ],
  },
  Pharmacy: {
    make: pharmacy,
    signs: [
      { id: 'pharmacy', w: 1.5, h: 0.19, at: [-0.12, 0.752, 0.537], parts: [{ text: 'Seaface Pharmacy', size: 0.86, ink: '#0f7a43' }] },
      { id: 'clinic', w: 0.9, h: 0.1, at: [0, 0.965, 0.464], parts: [{ text: 'Doctor on the first floor', size: 0.78, ink: '#3e5560', weight: 600 }], glow: false },
    ],
  },
  Stay: {
    make: hotel,
    signs: [
      { id: 'hotel', w: 1.7, h: 0.24, at: [0, 2.79, 0.386], parts: [{ text: 'HOTEL BAYLINE', size: 0.8, ink: '#8a6a34', font: 'serif', spacing: 0.12 }] },
      { id: 'hotel-canopy', w: 0.72, h: 0.062, at: [0, 0.7, 0.942], parts: [{ text: 'HOTEL BAYLINE', size: 0.82, ink: '#7a5c2a', font: 'serif', spacing: 0.1 }] },
    ],
  },
  Villa: { make: villa },
  Cabin: { make: cabin },
  Houseboat: { make: houseboat },
  Ride: {
    make: cabStation,
    extras: () => <><Car kind="Taxi" position={[-0.68, 0.02, 0.36]} rotation={[0, -Math.PI / 2, 0]} scale={0.8} /><Car kind="Electric" position={[0, 0.02, 0.36]} rotation={[0, -Math.PI / 2, 0]} scale={0.8} /></>,
    signs: [
      { id: 'cabs', w: 1.3, h: 0.105, at: [0, 1.0, 0.452], board: '#f2b705', parts: [{ text: 'TOWN CABS', size: 0.96, ink: '#1c1f22', spacing: 0.12 }] },
      { id: 'cab-stop', w: 0.34, h: 0.28, at: [1.12, 1.3, 0.737], board: '#f2b705', parts: [{ text: 'CAB', y: 0.36, size: 0.4, ink: '#1c1f22' }, { text: 'STAND', y: 0.72, size: 0.3, ink: '#1c1f22' }] },
    ],
  },
  HomeService: {
    make: workshop,
    extras: () => <Van position={[-0.34, 0, 0.92]} scale={0.8} />,
    signs: [{ id: 'fix', w: 1.8, h: 0.17, at: [0, 0.852, 0.482], parts: [{ text: 'Nut & Bolt Home Services', size: 0.86, font: 'round' }] }],
  },
};

/** Who is there: [look, x, y, z, turn, sitting]. Only shown close up. */
const PEOPLE = {
  Shopping: [[0, -0.55, 0.012, 0.3, 2.6], [2, 0.62, 0.012, 0.18, -0.7], [6, 0.1, 0.872, 0.1, 0.4], [4, 0.86, 0, 0.86, -2.7]],
  Food: [[3, -0.12, 0.13, 0.86, Math.PI / 2, true], [6, 0.24, 0.13, 0.86, -Math.PI / 2, true], [7, -0.3, 0, -0.2, 0.2], [0, 0.84, 0.13, 0.86, -Math.PI / 2, true]],
  Grocery: [[4, -0.24, 0, 0.9, 2.9], [6, 0.1, 0, 0.1, 0]],
  Pharmacy: [[6, 0.35, 0, -0.1, 0], [1, -0.5, 0, 0.9, 2.7]],
  Stay: [[7, -0.25, 0, 0.86, 0.2], [0, 0.62, 0, 1.0, -1.9]],
  Ride: [[3, 0.42, 0.02, 0.62, -0.5], [2, -1.02, 0.02, 0.6, 0.9]],
  HomeService: [[5, 0.34, 0, 0.92, -0.9], [0, 0.72, 0, 0.98, -1.4]],
  Villa: [[4, 0.2, 0.05, 0.62, -0.6]],
  Cabin: [[0, 0.42, 0.1, 0.42, -0.4]],
  Houseboat: [[1, 1.0, 0.134, 0.02, Math.PI / 2]],
};

/** The people of one outlet: staff, guests and customers. */
export const Crowd = ({ id }) => PEOPLE[id].map(([look, x, y, z, turn, sit]) => <Person key={`${x},${z}`} look={look} sit={sit} position={[x, sit ? y - 0.11 : y, z]} rotation={[0, turn, 0]} />);

export const Outlet = ({ id, people }) => {
  const { make, signs = [], extras } = OUTLETS[id];
  return (
    <>
      <Model id={id} make={make} />
      {signs.map((sign) => <Sign key={sign.id} {...sign} />)}
      {extras?.()}
      {people && <Crowd id={id} />}
    </>
  );
};
