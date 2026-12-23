import { skin } from './Builder';
import { chiller, glazing, lights, palm, parasol, planter, roof, shell } from './outlets';

/* Three more places to stay, so the picture matches what people are looking for. */

/** A white villa by the sea, with a room that reaches out over the pool. */
export function villa(b) {
  b.box('stone', [2.9, 0.05, 1.7], [0, 0.025, 0.02], '#e6dfd1', { r: 0.008 });
  b.group([-0.42, 0.05, -0.2], 0, () => {
    shell(b, { w: 1.62, h: 0.62, d: 0.9, wall: 'plaster', color: '#f8f6f1', floor: '#c9b79a' });
    glazing(b, { x0: -0.76, x1: 0.76, y0: 0, y1: 0.6, z: 0.43, cols: 5, door: [2], frame: '#3a4046' });
    lights(b, [-0.45, 0, 0.45], 0.6, [-0.1, 0.2], [0.05, 0.05]);
    // A sofa, a rug, a picture and a long table.
    b.box('inside', [0.52, 0.08, 0.17], [-0.38, 0.07, -0.18], '#8aa0a3');
    b.box('inside', [0.52, 0.11, 0.05], [-0.38, 0.13, -0.26], '#7c9396');
    b.box('inside', [0.62, 0.004, 0.36], [-0.38, 0.016, 0.05], '#d9c6a4');
    b.box('inside', [0.34, 0.22, 0.012], [-0.38, 0.37, -0.385], '#4c7a86');
    b.box('inside', [0.46, 0.018, 0.17], [0.4, 0.17, -0.05], '#9a6b3f');
    [0.22, 0.58].forEach((x) => b.box('inside', [0.02, 0.16, 0.14], [x, 0.085, -0.05], '#7a5230'));
  });
  b.group([0.16, 0.72, -0.12], 0, () => {
    b.box('plaster', [1.72, 0.06, 1.06], [0, -0.02, 0], '#f3f0e9', { r: 0.006 });
    shell(b, { w: 1.6, h: 0.56, d: 0.94, z: -0.04, wall: 'wood', color: '#b5875a', floor: '#b8946a' });
    glazing(b, { x0: -0.74, x1: 0.74, y0: 0.01, y1: 0.55, z: 0.4, cols: 4, frame: '#3a4046' });
    lights(b, [-0.4, 0.4], 0.54, [0], [0.05, 0.05]);
    b.box('inside', [0.5, 0.08, 0.42], [0.3, 0.06, -0.15], '#f3efe6');
    b.box('inside', [0.5, 0.16, 0.03], [0.3, 0.1, -0.38], '#8a6a4a');
    [-0.7, 0.68].forEach((x) => b.box('fabric', [0.1, 0.5, 0.03], [x, 0.27, 0.34], '#f1ece1'));
    b.box('glass', [1.66, 0.15, 0.008], [0, 0.085, 0.5]);
    b.box('metal', [1.68, 0.012, 0.018], [0, 0.166, 0.5], '#cfd4d6');
    roof(b, { w: 1.72, d: 1.06, y: 0.56, wall: 'plaster', color: '#f8f6f1', rise: 0.05 });
    chiller(b, [-0.4, 0.6, -0.25]);
  });
  [0.78, 0.94].forEach((x) => b.cyl('concrete', 0.024, 0.66, [x, 0.38, 0.28], '#efece5', { n: 18 }));
  // The pool, its edge, and somewhere to lie down.
  b.box('concrete', [1.34, 0.022, 0.56], [0.68, 0.056, 0.55], '#f4f1ea', { r: 0.006 });
  b.box('tiles', [1.22, 0.004, 0.44], [0.68, 0.068, 0.55], '#4fa3ae');
  b.box('water', [1.22, 0.003, 0.44], [0.68, 0.073, 0.55], '#8fd3da');
  [-1.02, -0.72].forEach((x) => b.group([x, 0.05, 0.56], 0.12, () => {
    b.box('wood', [0.13, 0.014, 0.36], [0, 0.05, 0], '#b57b45');
    b.box('fabric', [0.12, 0.018, 0.22], [0, 0.066, 0.06], '#f3efe6', { r: 0.006 });
    b.box('fabric', [0.12, 0.018, 0.15], [0, 0.094, -0.1], '#f3efe6', { turn: [0.5, 0, 0], r: 0.006 });
    [-0.05, 0.05].forEach((lx) => [-0.14, 0.14].forEach((lz) => b.box('wood', [0.012, 0.05, 0.012], [lx, 0.025, lz], '#8f6338')));
  }));
  b.group([0, 0.05, 0], 0, () => parasol(b, -0.87, 0.44, '#e9ddc6'));
  planter(b, [-1.32, 0.05, 0.1], [0.12, 0.12, 0.6], { pot: '#d9d3c6', plant: 0.16 });
  palm(b, [1.36, 0.04, 0.1], 1.02);
  palm(b, [-1.34, 0.04, -0.42], 0.86);
}

/** Pines, for the hills. */
function pine(b, [x, z], height) {
  b.cyl('bark', 0.022, height * 0.3, [x, height * 0.15, z], '#5d4836', { top: 0.016, n: 8 });
  for (let i = 0; i < 5; i += 1) {
    const r = height * (0.25 - i * 0.044);
    b.cyl('hedge', r, height * 0.27, [x, height * (0.3 + i * 0.145), z], i % 2 ? '#6f8f6a' : '#5f805c', { top: r * 0.16, n: 14, turn: [0, i * 0.7, 0] });
  }
}

/** A log cabin with a stone chimney and a covered porch. */
export function cabin(b) {
  const [w, d, z, h] = [1.56, 1.06, -0.22, 0.58];
  const face = z + d / 2;
  b.box('stone', [w + 0.12, 0.08, d + 0.5], [0, 0.04, z + 0.2], '#b3aa9b');
  shell(b, { w: w - 0.06, h, d: d - 0.06, z, y: 0.08, wall: 'wood', color: '#a87646', floor: '#a2744a', lining: '#c79b6b' });
  const rows = 9;
  const r = h / rows / 2;
  for (let i = 0; i < rows; i += 1) {
    const y = 0.08 + r + i * r * 2;
    const tone = i % 2 ? '#a87646' : '#9c6c3f';
    const glazed = i > 1 && i < 7;
    b.cyl('wood', r, w + 0.1, [0, y, z - d / 2], tone, { turn: [0, 0, Math.PI / 2], n: 12 });
    [-1, 1].forEach((side) => {
      b.cyl('wood', r, d + 0.1, [side * (w / 2), y, z], tone, { turn: [Math.PI / 2, 0, 0], n: 12 });
      // Front logs stop at the door and at the windows.
      const [from, to] = side < 0 ? [-w / 2 - 0.05, glazed ? -0.62 : -0.17] : [glazed ? 0.64 : 0.14, w / 2 + 0.05];
      b.cyl('wood', r, to - from, [(from + to) / 2, y, face], tone, { turn: [0, 0, Math.PI / 2], n: 12 });
    });
  }
  [[-0.395, 0.45], [0.39, 0.5]].forEach(([x, width]) => {
    b.box('glass', [width, 0.32, 0.006], [x, 0.365, face - 0.01]);
    [-width / 2, 0, width / 2].forEach((dx) => b.box('wood', [0.018, 0.34, 0.03], [x + dx, 0.365, face + 0.01], '#5d3d22'));
    [0.205, 0.365, 0.525].forEach((y) => b.box('wood', [width + 0.018, 0.018, 0.03], [x, y, face + 0.01], '#5d3d22'));
  });
  b.box('wood', [0.27, 0.5, 0.03], [-0.015, 0.33, face], '#6b4526');
  b.ball('metal', 0.011, [0.08, 0.33, face + 0.024], '#d9b25a', { n: 10 });
  // A fire is lit, and there is a rug in front of it.
  b.box('inside', [0.34, 0.3, 0.06], [0.42, 0.23, z - 0.4], '#8d867b');
  b.box('lamp', [0.17, 0.1, 0.02], [0.42, 0.15, z - 0.36], '#ff9d3c');
  b.box('inside', [0.5, 0.005, 0.32], [0.3, 0.096, z - 0.05], '#9c4636');
  b.box('inside', [0.4, 0.1, 0.18], [-0.42, 0.14, z - 0.2], '#4a6a3b');

  // Two slopes of shingles, gables of boards.
  const [slope, over] = [0.72, 0.16];
  const length = (d / 2 + 0.3) / Math.cos(slope);
  const top = 0.08 + h + Math.tan(slope) * (d / 2);
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 9; i += 1) {
      const along = ((i + 0.5) / 9) * length;
      b.box('wood', [w + over * 2, 0.022, length / 9 + 0.03], [0, top - Math.sin(slope) * along + 0.02, z + side * Math.cos(slope) * along], i % 2 ? '#5b4c42' : '#52443b', { turn: [side * (slope + 0.07), 0, 0] });
    }
  });
  b.box('wood', [w + over * 2 + 0.02, 0.03, 0.09], [0, top + 0.03, z], '#46392f', { r: 0.006 });
  for (let i = 0; i < 11; i += 1) {
    const at = -d / 2 + ((i + 0.5) / 11) * d;
    const tall = Math.max(0.02, (d / 2 - Math.abs(at)) * Math.tan(slope));
    [-1, 1].forEach((side) => b.box('wood', [0.03, tall, d / 11 - 0.004], [side * (w / 2 - 0.005), 0.08 + h + tall / 2, z + at], i % 2 ? '#b5875a' : '#ab7d51'));
  }
  // Porch.
  const front = face + 0.36;
  b.box('wood', [w + 0.1, 0.022, 0.42], [0, 0.09, face + 0.2], '#8f6338');
  [-0.8, -0.22, 0.2, 0.8].forEach((x) => b.cyl('wood', 0.02, 0.34, [x, 0.26, front - 0.06], '#7a5230', { n: 10 }));
  [[-0.8, -0.22], [0.2, 0.8]].forEach(([x0, x1]) => {
    [0.17, 0.25].forEach((y) => b.cyl('wood', 0.009, x1 - x0, [(x0 + x1) / 2, y, front - 0.06], '#8f6338', { turn: [0, 0, Math.PI / 2], n: 8 }));
  });
  [0, 1].forEach((i) => b.box('stone', [0.42, 0.05 - i * 0.02, 0.12], [0, 0.05 - i * 0.025, front + 0.09 + i * 0.11], '#b3aa9b'));
  b.ball('lamp', 0.022, [-0.19, 0.5, face + 0.05], '#ffd9a0', { n: 12 });
  // Chimney and firewood.
  b.box('stone', [0.24, 1.36, 0.24], [w / 2 + 0.1, 0.68, z - 0.16], '#a39a8c', { r: 0.008 });
  b.box('concrete', [0.29, 0.04, 0.29], [w / 2 + 0.1, 1.37, z - 0.16], '#8d867b');
  for (let i = 0; i < 15; i += 1) {
    const row = Math.floor(i / 5);
    b.cyl('wood', 0.022, 0.2, [-1.06 + (i % 5) * 0.045 + (row % 2) * 0.022, 0.022 + row * 0.039, 0.36], i % 3 ? '#b5875a' : '#8f6338', { turn: [Math.PI / 2, 0, 0], n: 9 });
  }
  [[-1.3, -0.5, 1.25], [1.42, -0.62, 1.4], [-1.02, -0.98, 1.6], [0.72, -1.02, 1.5], [1.36, 0.42, 0.78], [-1.44, 0.3, 0.72]].forEach(([x, pz, tall]) => pine(b, [x, pz], tall));
}

/** A kettuvallam, the thatched houseboat of the Kerala backwaters. */
export function houseboat(b) {
  const half = 1.42;
  const beam = (t) => 0.31 * (1 - Math.abs(t) ** 3);
  const rim = (t) => 0.13 + 0.3 * Math.abs(t) ** 3.4;
  const hull = Array.from({ length: 31 }, (_, i) => {
    const t = -1 + i / 15;
    const keel = -0.06 + 0.3 * Math.abs(t) ** 4;
    return Array.from({ length: 13 }, (__, k) => {
      const a = (k / 12) * Math.PI;
      return [t * half, keel + (rim(t) - keel) * (1 - Math.sin(a) ** 0.7), Math.cos(a) * (beam(t) + 0.012)];
    });
  });
  b.add('fabric', skin(hull), undefined, '#33261d');
  [-1, 1].forEach((side) => b.tube('wood', Array.from({ length: 15 }, (_, i) => {
    const t = -1 + i / 7;
    return [t * half, rim(t) + 0.004, side * (beam(t) + 0.012)];
  }), 0.011, '#6b4526', { n: 60, sides: 8 }));
  b.box('wood', [1.7, 0.018, 0.46], [0, 0.125, 0], '#a87646');
  [-1, 1].forEach((end) => b.box('wood', [0.32, 0.018, 0.27], [end * 1.0, 0.125, 0], '#a87646'));
  // Woven walls with openings, and rooms behind them.
  [-1, 1].forEach((side) => {
    b.box('fabric', [1.42, 0.12, 0.016], [-0.1, 0.19, side * 0.235], '#c4a06a');
    b.box('fabric', [1.42, 0.05, 0.016], [-0.1, 0.4, side * 0.235], '#c4a06a');
    for (let i = 0; i <= 5; i += 1) b.box('wood', [0.03, 0.3, 0.024], [-0.8 + i * 0.28, 0.28, side * 0.237], '#7a5230');
    for (let i = 0; i < 5; i += 1) b.box(i % 2 ? 'window' : 'inside', [0.24, 0.16, 0.01], [-0.66 + i * 0.28, 0.315, side * 0.226], i % 2 ? '#3b4a50' : '#f2d9a8');
  });
  // The roof is a long barrel of thatch, tied down with rope.
  const arch = (x, grow = 0) => Array.from({ length: 15 }, (_, k) => {
    const a = (k / 14) * Math.PI;
    return [x, 0.4 + Math.sin(a) ** 0.8 * (0.25 + grow), Math.cos(a) * (0.3 + grow)];
  });
  b.add('fabric', skin(Array.from({ length: 21 }, (_, i) => arch(-0.92 + i * 0.082, i % 2 ? 0.008 : 0))), undefined, '#b8965e');
  for (let i = 0; i <= 6; i += 1) b.tube('wood', arch(-0.9 + i * 0.267, 0.012), 0.007, '#7a5c36', { n: 26, sides: 5 });
  b.tube('wood', [[-0.92, 0.662, 0], [0.72, 0.662, 0]], 0.014, '#7a5c36', { n: 2 });
  // The open front deck: a lighter canopy, chairs and a lamp.
  b.add('fabric', skin([0.74, 0.92, 1.1].map((x, i) => arch(x, -0.03 - i * 0.012))), undefined, '#c9ab75');
  [[0.78, 0.21], [1.08, 0.14]].forEach(([x, at]) => [-1, 1].forEach((side) => b.cyl('wood', 0.01, 0.42, [x, 0.33, side * at], '#6b4526', { n: 8 })));
  [0.1, -0.1].forEach((cz) => {
    b.box('wood', [0.1, 0.012, 0.1], [0.84, 0.2, cz], '#a87646');
    b.box('wood', [0.012, 0.12, 0.1], [0.79, 0.26, cz], '#8f6338');
    [-0.04, 0.04].forEach((dx) => [-0.04, 0.04].forEach((dz) => b.box('wood', [0.01, 0.07, 0.01], [0.84 + dx, 0.165, cz + dz], '#6b4526')));
  });
  b.ball('lamp', 0.018, [0.94, 0.52, 0], '#ffd9a0', { n: 12 });
  b.box('fabric', [0.11, 0.04, 0.09], [-1.08, 0.155, 0], '#984a3d', { r: 0.008 });
}
