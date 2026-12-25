import { oval, rounded, slab, wall, wings } from './shapes';
import { WHITE, strip } from './grand';

/* The towers behind the marina. They are few, tall and all different, and stand where they frame the landmarks. */
const TILES = { 'tower-blue': [6.4, 9], 'tower-band': [6.3, 7.2], 'tower-warm': [17, 19], 'tower-pale': [17, 19] };

/** A tower of any plan. It may twist, grow thinner, and wear fins, bands and a lit crown. */
const tower = ({ plan, tall, skin, twist = 0, thin = 0, tint = '#ffffff', bands, fins, spire, crown = true }) => (b) => {
  const bend = (t) => ({ k: 1 - thin * t ** 1.6, turn: twist * t });
  const steps = twist || thin ? 26 : 1;
  const base = plan.map(([x, z]) => [x * 1.35, z * 1.35]);
  wall(b, 'clear', base, { from: 0.05, to: 1.1 });
  wall(b, 'inside', base.map(([x, z]) => [x * 0.8, z * 0.8]), { from: 0.05, to: 1.1, color: '#efdcb8' });
  slab(b, 'travertine', base.map(([x, z]) => [x * 1.02, z * 1.02]), 1.1, 0.22, '#ffffff');
  wall(b, skin, plan, { from: 1.3, to: tall, steps, tile: TILES[skin], bend, color: tint, lid: ['concrete', '#c9c9c4'] });
  if (bands) for (let y = 1.3 + bands; y < tall - 0.5; y += bands) {
    const { k, turn } = bend((y - 1.3) / (tall - 1.3));
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    slab(b, 'pearl', plan.map(([x, z]) => [(x * c - z * s) * k * 1.035, (x * s + z * c) * k * 1.035]), y, 0.07, WHITE);
  }
  if (fins) for (let i = 0; i < plan.length; i += fins) {
    const points = Array.from({ length: 14 }, (_, n) => {
      const t = n / 13;
      const { k, turn } = bend(t);
      const [x, z] = plan[i];
      return [(x * Math.cos(turn) - z * Math.sin(turn)) * k * 1.02, 1.3 + (tall - 1.3) * t, (x * Math.sin(turn) + z * Math.cos(turn)) * k * 1.02];
    });
    b.tube('pearl', points, 0.05, WHITE, { n: 30, sides: 5 });
  }
  const { k, turn } = bend(1);
  const top = plan.map(([x, z]) => [(x * Math.cos(turn) - z * Math.sin(turn)) * k, (x * Math.sin(turn) + z * Math.cos(turn)) * k]);
  if (crown) {
    wall(b, 'pearl', top.map(([x, z]) => [x * 1.02, z * 1.02]), { from: tall - 0.1, to: tall + 0.5, color: WHITE });
    strip(b, top.map(([x, z]) => [x * 1.03, z * 1.03]), tall + 0.42, '#ffe3b3');
  }
  if (spire) {
    b.cyl('pearl', 0.16, spire, [0, tall + spire / 2, 0], WHITE, { top: 0.02, n: 14 });
    b.ball('lamp', 0.07, [0, tall + spire, 0], '#ff4a3a', { n: 8 });
  }
};

/** The tallest: three wings round a core, stepping back one by one up to a needle. */
function needle(b) {
  const tiers = 11;
  let y = 0.05;
  for (let i = 0; i < tiers; i += 1) {
    const size = 4.6 * (1 - i / (tiers + 1.4));
    const tall = 5.4 - i * 0.12;
    const turned = wings(size).map(([x, z]) => { const a = (i % 3) * 0.05; return [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]; });
    wall(b, 'tower-blue', turned, { from: y, to: y + tall, tile: [6.4, 9], color: '#e9f3ff', lid: ['concrete', '#c9d0d4'] });
    slab(b, 'pearl', turned.map(([x, z]) => [x * 1.03, z * 1.03]), y + tall - 0.1, 0.16, '#dfe6ea');
    for (let n = 0; n < turned.length; n += 5) b.box('metal', [0.05, tall, 0.05], [turned[n][0] * 1.01, y + tall / 2, turned[n][1] * 1.01], '#dbe2e6');
    y += tall;
  }
  b.cyl('metal', 0.34, 6, [0, y + 3, 0], '#dfe6ea', { top: 0.16, n: 20 });
  b.cyl('metal', 0.13, 6, [0, y + 9, 0], '#dfe6ea', { top: 0.015, n: 12 });
  b.ball('lamp', 0.09, [0, y + 12, 0], '#ff4a3a', { n: 8 });
}

const KINDS = {
  twist: tower({ plan: rounded(3.6, 3.6, 0.5, 5), tall: 25, skin: 'tower-band', twist: Math.PI / 2 }),
  sailor: tower({ plan: oval(4.4, 2.8, 40), tall: 21, skin: 'tower-blue', thin: 0.35, fins: 4, spire: 5 }),
  drum: tower({ plan: oval(3.6, 3.6, 36), tall: 17, skin: 'tower-blue', bands: 1.8 }),
  ledge: tower({ plan: rounded(4.2, 3, 0.9, 6), tall: 19, skin: 'tower-band' }),
  blade: tower({ plan: rounded(5, 1.8, 0.8, 6), tall: 28, skin: 'tower-blue', tint: '#dff0f0', thin: 0.12, spire: 3 }),
  warm: tower({ plan: rounded(3.8, 3.4, 0.3, 3), tall: 15, skin: 'tower-warm', bands: 4.8 }),
  pale: tower({ plan: rounded(3.4, 3.4, 0.3, 3), tall: 20, skin: 'tower-pale', spire: 2.5 }),
};
export const TOWERS = { ...KINDS, needle };

/** [kind, x, z, turn, size]. The far ones melt into the haze. */
export const PLACES = [
  ['needle', 11, -52, 0.3, 1.15],
  ['twist', -29, -27, 0.2], ['ledge', -36, -14, 1.2], ['sailor', -21, -31, 0.4], ['drum', -40, -29, 0], ['pale', -30, -40, 0.3],
  ['blade', -11, -33, -0.2], ['warm', -4, -36, 0.1], ['drum', 1, -43, 0], ['pale', 6, -31, 0.5],
  ['sailor', 20, -34, -0.5], ['twist', 27, -29, 0.9, 0.92], ['ledge', 34, -20, -0.9], ['blade', 38, -34, 0.9], ['warm', 31, -42, 0.2], ['drum', 41, -10, 0, 0.8],
  ['pale', -17, -48, 0, 1.2], ['ledge', -44, -45, 0.6, 1.3], ['blade', 22, -55, 0.3, 1.25], ['warm', 46, -50, 0, 1.4], ['sailor', -5, -58, 0, 1.3], ['pale', -58, -34, 0.4, 1.3], ['ledge', 57, -32, 0.2, 1.3],
];
