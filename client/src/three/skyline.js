import { oval, rounded, slab, wall, wings } from './shapes';
import { strip } from './grand';
import { onRoad } from './highway';
import { once, seeded } from './materials';
import { inLake, lots } from './streets';

/*
 * The city behind the marina. One needle rises over everything, a few dozen towers of different shapes
 * stand round it, hundreds of plain ones fade into the haze, and low houses line the streets between.
 */
// Floors are drawn smaller than life, which is what makes the towers look as tall as they should.
const TILES = { 'tower-blue': [3.3, 4.6], 'tower-band': [3.4, 3.9], 'tower-warm': [9.5, 10.5], 'tower-pale': [9.5, 10.5] };

/** A tower of any plan. It may twist, grow thinner, and wear fins, bands and a lit crown. */
const tower = ({ plan, tall, skin, twist = 0, thin = 0, tint = '#ffffff', bands, fins, spire, crown = 'lit' }) => (b) => {
  const bend = (t) => ({ k: 1 - thin * t ** 1.6, turn: twist * t });
  const steps = twist || thin ? 26 : 1;
  const grown = (points, k) => points.map(([x, z]) => [x * k, z * k]);
  const at = (t) => { const { k, turn } = bend(t); const [c, s] = [Math.cos(turn) * k, Math.sin(turn) * k]; return plan.map(([x, z]) => [x * c - z * s, x * s + z * c]); };
  // A podium of shops, set wider than the tower.
  wall(b, 'tower-band', grown(plan, 1.34), { from: 0, to: 1.05, tile: [3.4, 3.9] });
  slab(b, 'travertine', grown(plan, 1.38), 1.05, 0.14, '#ffffff');
  wall(b, skin, plan, { from: 1.1, to: tall, steps, tile: TILES[skin], bend, color: tint, lid: ['concrete', '#8f9296'] });
  if (bands) for (let y = 1.1 + bands; y < tall - 0.5; y += bands) slab(b, 'pearl', grown(at((y - 1.1) / (tall - 1.1)), 1.03), y, 0.05, '#dfe2e3');
  if (fins) for (let i = 0; i < plan.length; i += fins) {
    b.tube('metal', Array.from({ length: 14 }, (_, n) => { const [x, z] = at(n / 13)[i]; return [x * 1.015, 1.1 + ((tall - 1.1) * n) / 13, z * 1.015]; }), 0.028, '#dfe4e6', { n: 30, sides: 4 });
  }
  const top = at(1);
  if (crown === 'lit') {
    wall(b, 'metal', grown(top, 1.01), { from: tall, to: tall + 0.42, color: '#c9ced1' });
    strip(b, grown(top, 1.02), tall + 0.4, '#fff0d2');
  }
  if (crown === 'blade') [-1, 1].forEach((side, n) => wall(b, 'metal', grown(top, 0.94).map(([x, z]) => [x, z * 0.3 + side * 0.4]), { from: tall, to: tall + 1.7 - n * 0.7, color: '#c9ced1' }));
  b.box('concrete', [1, 0.4, 0.8], [0, tall + 0.2, 0], '#8f9296');
  if (spire) {
    b.cyl('metal', 0.1, spire, [0, tall + spire / 2, 0], '#dfe4e6', { top: 0.012, n: 10 });
    b.ball('lamp', 0.06, [0, tall + spire, 0], '#ff4a3a', { n: 8 });
  }
};

/**
 * The needle. Three wings lean on a round core, and going up one wing after another falls back a
 * step, so the tower winds its way to a point. Steel ribs run up it, and lamps mark each terrace.
 */
function needle(b) {
  const reach = [4.3, 4.3, 4.3];
  const tiers = 27;
  let y = 0;
  wall(b, 'tower-band', oval(12.5, 12.5, 60), { from: 0, to: 0.7, tile: [3.4, 3.9] });
  slab(b, 'travertine', oval(12.8, 12.8, 60), 0.7, 0.12, '#ffffff');
  for (let i = 0; i < tiers; i += 1) {
    const slim = 1 - (i / tiers) * 0.42;
    const plan = wings(reach, 1.2 * slim, 0.78 * slim);
    const tall = 2.15 - i * 0.022;
    wall(b, 'tower-blue', plan, { from: y, to: y + tall, tile: [2.2, 3], color: '#f4f8fb', lid: ['metal', '#c9d0d4'] });
    // Fine steel ribs, closest together at the tips of the wings, catch the last light.
    plan.forEach(([x, z], n) => { if (n % 3 === 0) b.box('metal', [0.028, tall, 0.028], [x * 1.008, y + tall / 2, z * 1.008], '#e8edef'); });
    if (i % 7 === 6) wall(b, 'metal', plan.map(([x, z]) => [x * 1.012, z * 1.012]), { from: y + tall - 0.34, to: y + tall - 0.08, color: '#aab3b8' });
    const wing = i % 3;
    const a = (wing * Math.PI * 2) / 3;
    [-0.14, 0, 0.14].forEach((off) => b.box('lamp', [0.05, 0.07, 0.05], [Math.cos(a + off) * reach[wing] * 0.97, y + tall + 0.03, Math.sin(a + off) * reach[wing] * 0.97], '#fff6e4'));
    reach[wing] = Math.max(1.05 * slim, reach[wing] - 0.42);
    y += tall;
  }
  [[0.62, 2.6], [0.4, 2.8], [0.22, 3.2], [0.1, 5.2]].forEach(([r, tall]) => {
    b.cyl('metal', r, tall, [0, y + tall / 2, 0], '#e4e9eb', { top: r * 0.72, n: 20 });
    b.ring('lamp', r * 0.8, 0.018, [0, y + tall, 0], '#fff6e4', { turn: [Math.PI / 2, 0, 0], n: 20 });
    y += tall;
  });
  b.ball('lamp', 0.1, [0, y, 0], '#ff4a3a', { n: 8 });
}

const KINDS = {
  twist: tower({ plan: rounded(3.2, 3.2, 0.5, 5), tall: 17, skin: 'tower-band', twist: Math.PI / 2 }),
  sailor: tower({ plan: oval(3.8, 2.5, 40), tall: 17, skin: 'tower-blue', thin: 0.45, fins: 4, spire: 4.5, crown: 'none' }),
  drum: tower({ plan: oval(3.1, 3.1, 36), tall: 12, skin: 'tower-blue', bands: 1.5 }),
  ledge: tower({ plan: rounded(3.6, 2.6, 0.8, 6), tall: 14, skin: 'tower-band' }),
  blade: tower({ plan: rounded(4.2, 1.7, 0.3, 4), tall: 18, skin: 'tower-blue', tint: '#e8f1f1', crown: 'blade' }),
  warm: tower({ plan: rounded(3.2, 3, 0.15, 3), tall: 11.5, skin: 'tower-warm', bands: 3.6 }),
  pale: tower({ plan: rounded(3, 3, 0.15, 3), tall: 15, skin: 'tower-pale', spire: 2 }),
};

/** What the haze lets through: a plain shape with real windows. */
const plain = (w, d, tall, skin, tint) => (b) => {
  wall(b, skin, rounded(w, d, 0.08, 2), { from: 0, to: tall, tile: TILES[skin].map((v) => v * 0.8), color: tint, lid: ['concrete', '#85888c'] });
  b.box('concrete', [w * 0.5, 0.5, d * 0.5], [0, tall + 0.25, 0], '#85888c');
  b.box('lamp', [w * 1.01, 0.03, d * 1.01], [0, tall - 0.06, 0], '#ffe9c4');
};
/** Ordinary blocks of flats, offices and shops for the streets further out. */
const MID = { m1: plain(3, 2.5, 2.7, 'tower-pale', '#f1efe9'), m2: plain(2.7, 2.6, 4.1, 'tower-warm', '#ffffff'), m3: plain(3.3, 2.3, 1.7, 'tower-band', '#ffffff'), m4: plain(2.9, 2.5, 3.4, 'tower-pale', '#d5c3b2') };
const FAR = { a: plain(2.6, 2.4, 9, 'tower-blue', '#ffffff'), c: plain(2.2, 2.2, 13, 'tower-pale', '#ffffff'), d: plain(3.4, 2, 7, 'tower-band', '#ffffff'), e: plain(2, 2, 17, 'tower-blue', '#dfe9ee'), f: plain(3, 2.6, 6, 'tower-warm', '#fff4e4') };

/** Old-town blocks: pale flats stepping up and down round their courtyards, with wind towers over the roofs. */
const block = (parts) => (b) => parts.forEach(([x, z, w, d, h, tint], i) => {
  const at = [x, 0, z];
  wall(b, 'tower-pale', rounded(w, d, 0.05, 2), { from: 0, to: h, tile: [6.4, 7], color: tint, at, lid: ['plaster', '#a9a9a5'] });
  slab(b, 'plaster', rounded(w + 0.07, d + 0.07, 0.05, 2), h, 0.07, '#d3d2cc', { at });
  b.box('plaster', [w * 0.34, 0.3, d * 0.34], [x + w * 0.2, h + 0.15, z - d * 0.15], '#bcbbb6');
  if (i % 2 === 0) {
    b.box('plaster', [0.26, 0.62, 0.26], [x - w * 0.3, h + 0.31, z + d * 0.25], '#cbc9c3');
    b.box('window', [0.17, 0.24, 0.27], [x - w * 0.3, h + 0.42, z + d * 0.25], '#3a332b');
  } else [0, 0.24].forEach((dx) => b.box('satin', [0.17, 0.12, 0.13], [x - w * 0.2 + dx, h + 0.13, z + d * 0.2], '#d4d5d1'));
});
const [STONE, WHITE, CLAY] = ['#dcd9d2', '#f4f3ef', '#c2a995'];
const HOUSES = {
  h1: block([[0, 0, 1.9, 1.3, 1.9, STONE], [1.25, 0.9, 1.1, 1.5, 1.35, WHITE], [-1.2, 0.9, 1, 1.6, 2.4, CLAY], [0.1, 1.9, 1.7, 0.9, 1.1, WHITE]]),
  h2: block([[0, 0, 2.6, 1.1, 1.5, WHITE], [-0.8, 1.2, 1, 1.4, 2.2, STONE], [0.9, 1.3, 1.1, 1.2, 1.8, CLAY]]),
  h3: block([[0, 0, 1.4, 1.4, 2.9, STONE], [1.2, 0.2, 1.1, 1.7, 1.7, CLAY], [-1.1, -0.1, 1, 1.5, 2.1, WHITE], [0.2, 1.4, 2, 1, 1.3, STONE]]),
};

export const TOWERS = { ...KINDS, needle };
export const FILLERS = { ...FAR, ...MID, ...HOUSES };

/** [kind, x, z, turn, size]. Those near the water frame the landmarks, and the needle has the sky to itself. */
export const PLACES = [
  ['needle', 5, -66, 0.5, 0.76],
  ['blade', -36, -11, 0.5, 0.85], ['twist', -43, -17, 0.2, 0.95], ['ledge', -32, -20.5, 0.9, 0.7], ['sailor', 41, -8, -0.4, 0.9], ['drum', 35.5, -14, 0, 0.75],
  ['sailor', -23, -42, 0.4], ['pale', -30, -47, 0.3], ['drum', -15, -41, 0], ['blade', -36, -56, 0.9], ['ledge', -20, -55, 0.5], ['warm', -10, -49, 0.1],
  ['twist', 20, -43, 0.9], ['pale', 25, -52, 0.5], ['ledge', 15.5, -40, -0.2, 0.8], ['drum', 22, -62, 0], ['blade', 46, -56, -0.3], ['sailor', 52, -47, 0.3, 1.1], ['warm', 41, -68, 0.2], ['pale', 62, -52, 0, 0.9],
  ['twist', -56, -62, 0.4, 1.1], ['sailor', -66, -46, 0.1, 1.05], ['ledge', -74, -58, 0.7], ['blade', 72, -64, 0.2, 1.05],
];

// The tip of the needle: 27 tiers and four lengths of spire, as `needle` stacks them.
const [, needleX, needleZ, , needleSize] = PLACES[0];
export const NEEDLE = { x: needleX, z: needleZ, top: (27 * 2.15 - 0.022 * 351 + 13.8) * needleSize };

/**
 * What stands on every lot: { kind: [[x, z, turn, size]] }, and the cars in the bays before it. Detailed houses near the
 * marina, plainer blocks further out, and towers in quarters of their own. A few lots stay open as car parks.
 */
export const filled = () => once('filled', () => {
  const random = seeded(77);
  const out = Object.fromEntries(Object.keys(FILLERS).map((kind) => [kind, []]));
  const cars = [];
  const clear = (x, z, room) => !onRoad(x, z, room) && !inLake(x, z, 2.4) && !PLACES.some(([, px, pz, , k = 1]) => Math.hypot(px - x, pz - z) < (px === 5 ? 9 : 4 * k) + room);
  const any = (kinds) => { const names = Object.keys(kinds); return names[Math.floor(random() * names.length)]; };
  lots(-210, 210, -198, 5).forEach(({ x, z, far, bays }) => {
    if ((z > -23 && Math.abs(x) < 29) || (z > -11.5 && Math.abs(x) < 43)) return; // The marina itself, and the lawns beside it.
    const free = clear(x, z, 1.5); // Too close to a flyover or a landmark to build on, but not to park.
    const away = far ? 1 : -1; // From the street.
    const quarter = Math.sin(x * 0.045 + 1) + Math.sin(z * 0.06);
    if (free && random() > 0.05) {
      if (z < -72 && random() * 3.4 - 0.6 < quarter) out[any(FAR)].push([x, z + away * 0.55, 0, 0.62 + random() ** 2 * 0.65]);
      else if (Math.abs(x) < 84 && z > -90) out[any(HOUSES)].push([x, z, far ? 0 : Math.PI, 0.8 + random() * 0.2]);
      else out[any(MID)].push([x, z + away * 0.65, 0, 0.86 + random() * 0.24]);
    }
    bays.forEach(([bx, bz]) => { if (random() < 0.5 && (free || clear(bx, bz, 0.3))) cars.push([['white', 'silver', 'grey', 'black', 'white', 'blue', 'red', 'gold'][Math.floor(random() * 8)], bx, bz, (random() < 0.5 ? 1 : -1) * Math.PI / 2, ['Mini', 'Sedan', 'SUV', 'Electric'][Math.floor(random() * 4)]]); });
  });
  return { ...out, cars };
});
