import { Model, Sign } from './Model';
import { DARK, GOODS, WHITE, hotel, mall, pharmacy, rim, shift, strip } from './grand';
import { chiller, fruitStand, glazing, lights, parasol, planter, shelves, shell, terraceTable, trolley } from './outlets';
import { rounded, slab, wall } from './shapes';
import { Person } from './people';
import { Van, Vehicle } from './vehicles';

/*
 * The seven landmarks of the city. The three biggest are in grand.js. Fronts face +z, one unit is four
 * metres, and the names on them are made up for this project.
 */

/* ---------- Food: a pavilion by the water with a terrace of lights ---------- */

function restaurant(b) {
  slab(b, 'travertine', rounded(7.8, 7.2, 0.3), 0, 0.05, '#ffffff', { at: [0, 0, 1.2] });
  // A long glass room under one floating roof, with a stone wall and a wood oven at its end.
  wall(b, 'clear', rounded(5.6, 3, 0.12, 3), { from: 0.05, to: 1.32 });
  slab(b, 'inside', rounded(5.5, 2.9, 0.1, 3), 0.05, 0.012, '#a87845');
  b.box('travertine', [0.4, 2.3, 3.2], [-3, 1.15, 0], '#ffffff');
  b.box('brick', [1.5, 1.24, 0.2], [-1.9, 0.67, -1.35], '#ffffff');
  b.box('lamp', [0.42, 0.22, 0.02], [-1.9, 0.5, -1.24], '#ff8a3a', { r: 0.008 });
  b.box('inside', [3.4, 0.3, 0.3], [0.3, 0.2, -0.75], '#3b2a20');
  b.box('inside', [3.5, 0.03, 0.36], [0.3, 0.365, -0.74], '#efe9dc');
  b.group([0.7, 0.42, -1.4], 0, () => shelves(b, { w: 3.2, h: 0.7, levels: 4, goods: ['#2f4a2c', '#5b2d1c', '#a9702d', '#d8c79a', '#1f2f3a'], size: [0.04, 0.13], d: 0.12, frame: '#7a5030' }));
  for (let i = 0; i < 8; i += 1) {
    const x = -2.1 + i * 0.6;
    b.cyl('frame', 0.004, 0.34, [x, 1.12, -0.7], DARK, { n: 5 });
    b.ball('lamp', 0.05, [x, 0.93, -0.7], '#ffdf9e', { n: 12 });
  }
  [-1.5, -0.5, 0.5, 1.5, 2.3].forEach((x) => b.group([x, 0.05, 0.6], 0, () => terraceTable(b, 0, 0, 0.3)));
  for (let i = 0; i <= 9; i += 1) b.box('wood', [0.05, 1.27, 0.07], [-2.7 + i * 0.6, 0.68, 1.5], '#8a5a34');
  const roof = (w, d, r) => shift(rounded(w, d, r), 0, 0.45);
  slab(b, 'pearl', roof(7.4, 4.9, 0.35), 1.42, 0.1, WHITE);
  slab(b, 'wood', roof(7.2, 4.7, 0.3), 1.39, 0.03, '#b57b45');
  strip(b, roof(7.42, 4.92, 0.35), 1.47);
  for (let i = 0; i < 7; i += 1) b.box('lamp', [0.09, 0.006, 0.09], [-2.7 + i * 0.9, 1.385, 2.2], '#fff1d0');
  // People eat on the roof as well.
  rim(b, 'metal', roof(6.8, 4.3, 0.3), 1.8, 0.012, '#d6b565');
  wall(b, 'clear', roof(6.8, 4.3, 0.3), { from: 1.52, to: 1.8 });
  slab(b, 'wood', roof(6.6, 4.1, 0.3), 1.52, 0.02, '#c9a06d');
  [[-1.8, 1.2], [0, 1.4], [1.8, 1.2], [-0.9, -0.4], [1.2, -0.3]].forEach(([x, z], i) => b.group([x, 1.54, z], 0, () => {
    terraceTable(b, 0, 0, i);
    if (i !== 1) parasol(b, 0.02, 0, '#f4ead6');
  }));
  // The terrace: a timber deck, round tables, planters, and strings of bulbs over it all.
  slab(b, 'wood', rounded(6.8, 2.3, 0.2), 0.05, 0.05, '#b98a5a', { at: [0, 0, 2.95] });
  [[-2.6, 2.4], [-1.3, 2.4], [0, 2.4], [1.3, 2.4], [2.6, 2.4], [-2, 3.4], [-0.7, 3.4], [0.7, 3.4], [2, 3.4]].forEach(([x, z], i) => b.group([x, 0.1, z], 0, () => {
    terraceTable(b, 0, 0, i * 0.7);
    if (i > 4) parasol(b, 0.02, 0, i % 2 ? '#f4ead6' : '#c8553d');
  }));
  [-3.3, 3.3].forEach((x) => [2, 3.95].forEach((z) => b.cyl('frame', 0.018, 1.2, [x, 0.65, z], DARK, { n: 10 })));
  [[2, 3.95], [3.95, 2], [2, 2], [3.95, 3.95]].forEach(([z0, z1]) => {
    const point = (t) => [-3.3 + 6.6 * t, 1.24 - Math.sin(t * Math.PI) * 0.24, z0 + (z1 - z0) * t];
    b.tube('frame', [0, 0.25, 0.5, 0.75, 1].map(point), 0.004, DARK, { n: 24, sides: 4 });
    for (let i = 1; i < 18; i += 1) b.ball('lamp', 0.022, point(i / 18), '#ffd48a', { n: 8 });
  });
  [-2.9, -1.4, 1.4, 2.9].forEach((x) => planter(b, [x, 0.05, 4.3], [1.1, 0.16, 0.2], { pot: '#4a4f52', plant: 0.17 }));
}

/* ---------- Grocery: a supermarket with its car park ---------- */

function supermarket(b) {
  const green = '#157a3c';
  const [w, d] = [10.6, 4.8];
  const front = d / 2;
  shell(b, { w, h: 1.6, d, wall: 'pearl', color: WHITE, floor: '#e6e4de', lining: '#f4f2ec' });
  b.box('concrete', [w - 0.1, 0.05, d - 0.1], [0, 1.62, 0], '#d9d9d4');
  // Glass from end to end under a deep green band.
  glazing(b, { x0: -5.2, x1: 5.2, y0: 0, y1: 1.12, z: front, cols: 22, door: [10, 11], frame: '#e3e7e6', t: 0.02 });
  b.box('satin', [w + 0.3, 0.62, 0.5], [0, 1.45, front + 0.08], green, { r: 0.05 });
  b.box('lamp', [w + 0.24, 0.035, 0.52], [0, 1.125, front + 0.08], '#f2c230');
  // The entrance stands taller than the rest.
  b.box('pearl', [3.2, 1.6, 0.9], [0, 1.98, front - 0.1], WHITE, { r: 0.06 });
  b.box('satin', [3, 0.9, 0.02], [0, 2.25, front + 0.36], green, { r: 0.008 });
  b.box('pearl', [3.4, 0.07, 1.1], [0, 1.14, front + 0.6], WHITE, { r: 0.02 });
  [-1.55, 1.55].forEach((x) => b.cyl('metal', 0.03, 1.12, [x, 0.56, front + 1.05], '#d9dddd', { n: 14 }));
  lights(b, [-4.4, -3.1, -1.8, -0.5, 0.8, 2.1, 3.4, 4.6], 1.56, [-1.6, -0.6, 0.4, 1.4], [0.9, 0.05]);
  for (let i = 0; i < 9; i += 1) [-1, 1].forEach((side) => b.group([-4.4 + i * 1.1 + side * 0.07, 0.02, -0.5], side * (Math.PI / 2), () => shelves(b, { w: 2, h: 0.6, levels: 4, goods: GOODS, d: 0.12, size: [0.06, 0.11] })));
  b.group([0, 0.02, -2.2], 0, () => shelves(b, { w: 10, h: 0.85, levels: 5, goods: ['#f4f6f7', '#dfe9f0', '#4f93c4', '#e9b13b', '#d9604a', '#7fb36a'], d: 0.16, size: [0.055, 0.12], frame: '#e6edef' }));
  for (let i = 0; i < 5; i += 1) {
    const x = 2 + i * 0.62;
    b.box('inside', [0.18, 0.22, 0.6], [x, 0.13, 1.5], '#e9e6de');
    b.box('lamp', [0.09, 0.06, 0.01], [x, 0.36, 1.4], '#8fc0dc');
  }
  const fruit = [['#e07a1f', 0.021], ['#c92a20', 0.022], ['#efb92d', 0.021], ['#6f9f35', 0.022], ['#c4392b', 0.019], ['#5f2f63', 0.013], ['#8a5a34', 0.02], ['#d6432f', 0.013]];
  [-4.6, -3.6, -2.6].forEach((x, i) => fruitStand(b, x, front + 0.5, [...fruit.slice(i), ...fruit.slice(0, i)]));
  [2.4, 2.9].forEach((x) => [0, 0.1, 0.2, 0.3, 0.4].forEach((z) => trolley(b, x, front + 0.55 + z)));
  // On the roof: solar panels and cooling.
  for (let i = 0; i < 6; i += 1) for (let n = 0; n < 3; n += 1) b.box('window', [1.15, 0.02, 0.62], [-4.4 + i * 1.3, 1.76, -1.8 + n * 0.85], '#1c2f4a', { turn: [0.22, 0, 0] });
  [3.4, 4.1, 4.8].forEach((x) => chiller(b, [x, 1.65, 0.6]));
}

/* ---------- Rides: a taxi station under a wing ---------- */

const YELLOW = '#f2b705';
const wave = (x) => 1.75 + Math.sin((x / 8) * Math.PI) * 0.34 + (x / 8) * 0.12;

function cabStation(b) {
  // The roof: a white wing on branching columns, lit from below.
  const parts = 30;
  for (let i = 0; i < parts; i += 1) {
    const [x0, x1] = [-4 + (i * 8) / parts, -4 + ((i + 1) * 8) / parts];
    const [rise, x, y] = [wave(x1) - wave(x0), (x0 + x1) / 2, (wave(x0) + wave(x1)) / 2];
    const long = Math.hypot(x1 - x0, rise) + 0.01;
    const turn = [0, 0, Math.atan2(rise, x1 - x0)];
    b.box('pearl', [long, 0.1, 4], [x, y, 0], WHITE, { turn });
    b.box('wood', [long, 0.012, 3.8], [x, y - 0.058, 0], '#c08a55', { turn });
    [-2.005, 2.005].forEach((z) => b.box('lamp', [long, 0.025, 0.02], [x, y - 0.02, z], '#ffd25a', { turn }));
    if (i % 3 === 1) [-1.2, 0, 1.2].forEach((z) => b.box('lamp', [0.12, 0.008, 0.5], [x, y - 0.068, z], '#fff6e0', { turn }));
  }
  [-2.7, 0, 2.7].forEach((x) => {
    b.cyl('pearl', 0.09, 0.95, [x, 0.47, -0.55], WHITE, { top: 0.075, n: 20 });
    [[-0.9, -1.2], [0.9, -1.2], [-0.9, 1.4], [0.9, 1.4]].forEach(([dx, z]) => b.tube('pearl', [[x, 0.9, -0.55], [x + dx * 0.35, 1.25, -0.55 + (z + 0.55) * 0.4], [x + dx, wave(x + dx) - 0.05, z]], 0.045, WHITE, { n: 14, sides: 10 }));
    b.cyl('satin', 0.094, 0.18, [x, 0.22, -0.55], YELLOW, { n: 20 });
  });
  // The waiting room, and the board of journeys over it.
  b.group([0, 0, -1.4], 0, () => {
    wall(b, 'clear', rounded(5.4, 0.8, 0.3), { from: 0, to: 1.05 });
    slab(b, 'pearl', rounded(5.5, 0.9, 0.32), 1.05, 0.08, WHITE);
    slab(b, 'inside', rounded(5.3, 0.7, 0.28), 0, 0.02, '#e9e4da');
    lights(b, [-2, -1, 0, 1, 2], 1.04, [0], [0.6, 0.05]);
    [-1.9, -0.9, 0.9, 1.9].forEach((x) => {
      b.box('inside', [0.7, 0.04, 0.2], [x, 0.17, 0], '#2f3a40');
      b.box('inside', [0.7, 0.18, 0.03], [x, 0.28, -0.1], '#2f3a40');
    });
  });
  // The platform between the ranks, with its chargers.
  b.box('granite', [7.4, 0.07, 0.5], [0, 0.035, -0.55], '#ffffff', { r: 0.01 });
  [0.12, 1.12, 2.12].forEach((z) => b.box('matte', [7.4, 0.004, 0.03], [0, 0.006, z], YELLOW));
  [-3.4, -1.4, 1.4, 3.4].forEach((x) => b.group([x, 0.07, -0.45], 0, () => {
    b.box('pearl', [0.15, 0.5, 0.1], [0, 0.25, 0], WHITE, { r: 0.02 });
    b.box('lamp', [0.1, 0.09, 0.004], [0, 0.4, 0.051], '#5fd08a');
    b.tube('rubber', [[0.07, 0.3, 0.02], [0.17, 0.16, 0.08], [0.1, 0.06, 0.12], [0.05, 0.22, 0.06]], 0.009, '#1b1e21', { n: 20 });
  }));
  // A tall sign, to be found from anywhere.
  b.box('satin', [0.62, 3.5, 0.18], [4.5, 1.75, 1.5], '#1d2225', { r: 0.03 });
  b.box('lamp', [0.64, 0.05, 0.2], [4.5, 3.42, 1.5], '#ffd25a');
}

/* ---------- Home help: a workshop with its vans out front ---------- */

function workshop(b) {
  const navy = '#1f3850';
  const [w, d, h] = [8.6, 4.2, 1.45];
  const front = d / 2;
  shell(b, { w, h, d, wall: 'ribs', color: navy, floor: '#b7b4ad', lining: '#e3e1da' });
  // A saw-tooth roof that lets the north light in.
  for (let n = 0; n < 4; n += 1) {
    const x = -w / 2 + (n + 0.5) * (w / 4);
    b.box('ribs', [2.26, 0.05, d + 0.12], [x, h + 0.33, 0], '#dfe3e4', { turn: [0, 0, 0.3] });
    b.box('window', [0.02, 0.58, d - 0.2], [x + w / 8 - 0.03, h + 0.33, 0], '#8fb4c4');
    for (let i = 0; i < 6; i += 1) b.box('frame', [0.03, 0.6, 0.03], [x + w / 8 - 0.02, h + 0.33, -front + 0.15 + i * 0.78], '#eef0f0');
    [-1, 1].forEach((side) => [[0.55, 0.12], [0, 0.26], [-0.55, 0.06]].forEach(([dx, tall]) => b.box('ribs', [0.72, tall * 1.6, 0.03], [x + dx, h + tall * 0.8, side * (front - 0.02)], navy)));
  }
  b.box('satin', [w + 0.12, 0.42, 0.12], [0, h - 0.17, front + 0.06], '#ee7420', { r: 0.02 });
  // Three wide doors: open, half open, shut. Beside them the office.
  const tall = 1.06;
  [[-3.1, 1.02], [-1.05, 0.62], [1, 0.06]].forEach(([x, open]) => {
    [-0.94, 0.94].forEach((dx) => b.box('satin', [0.1, tall, 0.1], [x + dx, tall / 2, front + 0.02], '#e7eaea'));
    b.box('ribs', [1.8, tall - open + 0.02, 0.04], [x, (open + tall) / 2, front], '#cfd5d8');
    b.box('frame', [1.8, 0.03, 0.05], [x, open, front], '#7d8487');
    b.box('matte', [1.7, 0.004, 0.05], [x, 0.004, front + 0.3], '#f0c419');
  });
  [2.15, 4.2].forEach((x) => b.box('satin', [0.1, 1.24, 0.1], [x, 0.62, front + 0.02], '#e7eaea'));
  glazing(b, { x0: 2.2, x1: 4.15, y0: 0, y1: 1.1, z: front, cols: 4, door: [1], frame: '#eef0f0' });
  // Inside: racks, benches, and light over all of it.
  lights(b, [-3.4, -2.2, -1, 0.2, 1.4, 2.8, 3.7], h - 0.03, [-1.2, 0, 1.2], [0.8, 0.05]);
  b.group([-1, 0, -1.95], 0, () => shelves(b, { w: 6, h: 1.05, levels: 5, goods: ['#c8402b', '#2b4d78', '#d8a02a', '#4a4f54', '#2f6b4c'], size: [0.12, 0.14], d: 0.2, frame: '#8b9398' }));
  [-3.1, -1.1].forEach((x) => {
    b.box('inside', [1.3, 0.04, 0.36], [x, 0.34, -1.1], '#a8743f');
    [-0.6, 0.6].forEach((dx) => b.box('inside', [0.05, 0.33, 0.3], [x + dx, 0.17, -1.1], '#4a4f54'));
    [['#c8402b', -0.4], ['#2b63a8', 0], ['#d8a02a', 0.35]].forEach(([color, dx]) => b.box('inside', [0.22, 0.12, 0.12], [x + dx, 0.42, -1.1], color));
  });
  b.box('inside', [1.2, 0.26, 0.2], [3.1, 0.15, -0.2], '#e9e6de');
  yard(b, w);
}

/** Pallets, paint, cable drums and a ladder. */
function yard(b, w) {
  b.group([-4.95, 0, 2.2], 0.1, () => {
    [0, 0.09, 0.18].forEach((y) => {
      [-0.2, 0, 0.2].forEach((z) => b.box('wood', [0.6, 0.02, 0.12], [0, y + 0.075, z], '#b8895a'));
      [-0.25, 0.25].forEach((x) => b.box('wood', [0.06, 0.05, 0.5], [x, y + 0.035, 0], '#8f6338'));
    });
    [['#e2701b', -0.15, 0], ['#f3f3ef', 0.02, 0.1], ['#2b63a8', 0.18, -0.05]].forEach(([color, x, z]) => {
      b.cyl('metal', 0.06, 0.12, [x, 0.33, z], '#c4c9cb', { n: 18 });
      b.cyl('satin', 0.0605, 0.07, [x, 0.33, z], color, { n: 18 });
    });
  });
  [[-5.1, 3.1], [-4.6, 3.3]].forEach(([x, z]) => {
    [-0.1, 0.1].forEach((dz) => b.cyl('wood', 0.2, 0.03, [x, 0.2, z + dz], '#b8895a', { turn: [Math.PI / 2, 0, 0], n: 26 }));
    b.cyl('rubber', 0.13, 0.18, [x, 0.2, z], '#e2701b', { turn: [Math.PI / 2, 0, 0], n: 22 });
  });
  [-0.13, 0.13].forEach((dz) => b.box('metal', [0.03, 1.5, 0.03], [w / 2 + 0.17, 0.74, dz + 0.6], '#d3d7d8', { turn: [0, 0, 0.13] }));
  for (let i = 0; i < 9; i += 1) b.cyl('metal', 0.011, 0.26, [w / 2 + 0.26 - i * 0.021, 0.12 + i * 0.16, 0.6], '#d3d7d8', { turn: [Math.PI / 2, 0, 0], n: 8 });
}

const SERIF = { font: 'serif', spacing: 0.14 };
const SHOPS = ['LUMA', 'Norden', 'KAIA', 'Atelier 9', 'VESTA', 'Orla', 'MERIDIAN', 'Solé'];
const poster = (id, x, board, title, text) => ({ id, w: 3, h: 1.55, at: [x, 2.45, 3.86], board, parts: [{ text: title, y: 0.36, size: 0.24, ink: '#ffe3b0', font: 'serif' }, { text, y: 0.68, size: 0.15 }] });

/** Who is there, seen from close by: [look, x, z, height of the floor, which way they face]. */
const CROWD = {
  Shopping: [[0, -0.6, 3.4, 0.06, 2.6], [2, 0.5, 3.2, 0.06, -0.7], [6, 1.4, 2.6, 0.06, 0.4], [3, -1.6, 2.4, 0.06, 1.2], [4, 1.8, 3, 1.42, 0.2], [1, -1.9, 2.3, 1.42, 0.4], [2, -0.8, 6.2, 0.05, 2.9], [0, 1.1, 6.4, 0.05, 0.3]],
  Stay: [[7, -0.5, 3.4, 0.05, 0.2], [0, 0.8, 3.7, 0.05, -1.9], [4, 1.95, 3.9, 0.08, 1.4]],
  Pharmacy: [[6, 0, -1.15, 0.06, 0], [1, -0.4, -0.3, 0.06, 3], [2, 0.6, 0.6, 0.06, -0.6], [3, -0.7, 3, 0.05, 2.8]],
  Food: [[7, -0.4, -1.05, 0.06, 0], [3, 1.2, -1.05, 0.06, 0.2], [7, -2.6, 2.95, 0.1, 0.8], [2, 0.4, 2.9, 0.1, -1.2], [4, -1, 0.6, 1.54, 0.5]],
  Grocery: [[4, -1.2, 1.3, 0.02, 0.4], [0, 2.3, 0.9, 0.02, -0.8], [6, 0.5, 3.1, 0, 2.7], [2, -3.6, 3.7, 0, 3.1]],
  Ride: [[3, -1.3, -0.5, 0.07, 0.4], [2, 0.5, -0.6, 0.07, -0.3], [6, 1.9, -0.55, 0.07, 0.2], [1, 2.9, 0.4, 0, -0.6]],
  HomeService: [[5, -3.4, 0.4, 0.02, 0.3], [5, -1.3, -0.6, 0.02, 2.8], [5, 0.4, 2.9, 0, -0.5], [0, 3, 2.7, 0, 3]],
};
export const Crowd = ({ id }) => CROWD[id].map(([look, x, z, y, turn]) => <Person key={`${x},${z}`} look={look} position={[x, y, z]} rotation={[0, turn, 0]} />);

/** One of each kind a customer can book: bikes, autos, small cars, saloons, electric cars, SUVs and taxis. */
const RANK = [
  ['Taxi', -3, 0.62], ['Mini', -1.65, 0.62], ['Sedan', -0.3, 0.62], ['SUV', 1.1, 0.62], ['Electric', 2.5, 0.62],
  ['Auto', -3.1, 1.62], ['Auto', -2.2, 1.62], ['Bike', -1.45, 1.6, 1.1], ['Bike', -1.12, 1.6, 1.1], ['Bike', -0.79, 1.6, 1.1], ['Taxi', 0.2, 1.62], ['SUV', 1.6, 1.62], ['Auto', 2.7, 1.62],
];

/** `tall` is where the name floats, `reach` how much ground a press counts for, and `signs` the letters on the front. */
export const LANDMARKS = {
  Shopping: { make: mall, tall: 6.3, reach: [16.4, 7.6], signs: [
    { id: 'l-mall', w: 4.6, h: 0.42, at: [0, 1.92, 5.6], parts: [{ text: 'RANG BAZAAR', size: 0.92, ink: '#fff6e0', ...SERIF }] },
    poster('l-mall-left', -5, '#0f2b3a', 'New season', 'up to 40% off'),
    poster('l-mall-right', 5, '#6d2435', 'Cinema', 'twelve screens'),
    ...SHOPS.map((text, i) => ({ id: `l-shop-${i}`, w: 0.9, h: 0.15, at: [[-6.2, -5.1, -4, -3][i % 4] * (i > 3 ? -1 : 1), 1.05, 3.55], parts: [{ text, size: 0.86, font: i % 2 ? 'plain' : 'serif', spacing: 0.08 }] })),
  ] },
  Stay: { make: hotel, tall: 17.8, reach: [7, 4], signs: [
    { id: 'l-hotel', w: 3.4, h: 0.26, at: [0, 1.46, 1.965], parts: [{ text: 'ATITHI MAHAL', size: 0.86, ink: '#6d5222', ...SERIF }] },
  ] },
  Pharmacy: { make: pharmacy, tall: 4.7, reach: [7.8, 4.6], signs: [
    { id: 'l-pharmacy', w: 3.7, h: 0.28, at: [-0.7, 1.36, 2.262], parts: [{ text: 'Sehat Kunj', size: 0.9, ink: '#0f7a43' }] },
    { id: 'l-hours', w: 0.8, h: 0.34, at: [3.1, 2.5, 2.245], parts: [{ text: '24 hours', size: 0.6 }] },
  ] },
  Food: { make: restaurant, tall: 2.9, reach: [7.4, 5], signs: [
    { id: 'l-food', w: 3.4, h: 0.4, at: [0, 1.76, 2.95], parts: [{ text: 'Swaad Gali', size: 0.9, ink: '#ffdf9a', font: 'serif' }] },
  ] },
  Grocery: { make: supermarket, tall: 3.4, reach: [10.8, 5], signs: [
    { id: 'l-grocery', w: 2.7, h: 0.6, at: [0, 2.27, 2.775], parts: [{ text: 'Taaza Mandi', size: 0.86, font: 'round' }] },
    { id: 'l-grocery-l', w: 2.6, h: 0.32, at: [-3.5, 1.45, 2.74], parts: [{ text: 'Fruit and vegetables', size: 0.66 }] },
    { id: 'l-grocery-r', w: 2.6, h: 0.32, at: [3.5, 1.45, 2.74], parts: [{ text: 'Open until midnight', size: 0.66 }] },
  ] },
  Ride: { make: cabStation, tall: 3.9, reach: [8, 4], extras: () => RANK.map(([kind, x, z, turn = 0]) => <Vehicle key={`${x},${z}`} kind={kind} position={[x, 0.004, z]} rotation={[0, turn, 0]} />), signs: [
    { id: 'l-cabs', w: 4.4, h: 0.24, at: [0, 0.93, -0.96], board: '#15191c', parts: [{ text: 'Airport 4 min      Marina 2 min      Old town 6 min', size: 0.62, ink: '#ffc93c' }] },
    { id: 'l-totem', w: 0.5, h: 2.6, at: [4.5, 1.9, 1.595], board: YELLOW, parts: [{ text: 'SAWARI', y: 0.13, size: 0.06, ink: '#1c1f22' }, { text: 'ADDA', y: 0.21, size: 0.06, ink: '#1c1f22' }, { text: 'TAXI', y: 0.62, size: 0.075, ink: '#1c1f22' }] },
  ] },
  HomeService: { make: workshop, tall: 2.9, reach: [8.8, 4.4], signs: [
    { id: 'l-fix', w: 4.4, h: 0.32, at: [-1.3, 1.28, 2.225], parts: [{ text: 'Karigar Ghar', size: 0.9, font: 'round' }] },
  ], extras: () => <><Van position={[-3, 0, 3.4]} rotation={[0, -Math.PI / 2, 0]} /><Van position={[-1, 0, 3.5]} rotation={[0, -Math.PI / 2, 0]} /></> },
};

export const Landmark = ({ id }) => {
  const { make, signs, extras } = LANDMARKS[id];
  return <><Model id={`landmark-${id}`} make={make} />{signs.map((sign) => <Sign key={sign.id} {...sign} />)}{extras?.()}</>;
};
