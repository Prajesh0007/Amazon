import { PlaneGeometry } from 'three';
import { Model } from './Model';
import { once } from './materials';
import { Person } from './people';
import { cabin, houseboat, villa } from './stays';

/*
 * The seven outlets. One unit is about four metres, the ground is y = 0 and every front faces +z.
 * Names on the signs are made up for this project.
 */

const STEEL = '#25292d';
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

/* ---------- Grocery ---------- */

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

/* ---------- Health ---------- */

export function cross(b, at, size, turn = 0) {
  b.group(at, turn, () => {
    [[size, size * 0.34], [size * 0.34, size]].forEach(([w, h]) => {
      b.box('frame', [w + 0.018, h + 0.018, 0.05], [0, 0, 0], '#e9eeec');
      b.box('lamp', [w, h, 0.058], [0, 0, 0], '#12a150');
    });
  });
}

/* ---------- Stays ---------- */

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

/** Places to stay that do not stand in the city. The seven shops are in landmarks.jsx. */
const OUTLETS = { Villa: villa, Cabin: cabin, Houseboat: houseboat };
/** Who is there: [look, x, y, z, turn]. */
const PEOPLE = { Villa: [4, 0.2, 0.05, 0.62, -0.6], Cabin: [0, 0.42, 0.1, 0.42, -0.4], Houseboat: [1, 1.0, 0.134, 0.02, Math.PI / 2] };

export const Outlet = ({ id }) => {
  const [look, x, y, z, turn] = PEOPLE[id];
  return <><Model id={id} make={OUTLETS[id]} /><Person look={look} position={[x, y, z]} rotation={[0, turn, 0]} /></>;
};
