import { BufferAttribute, RingGeometry } from 'three';
import { chiller, planter } from './outlets';
import { once } from './materials';

/*
 * The storeys above each shop, seen only in the town. They stand on the shop's own roof and hide it,
 * so a close-up of the shop alone still ends where it always did.
 */

const railing = (b, w, y, z, color) => {
  b.box('frame', [w, 0.014, 0.014], [0, y + 0.17, z], color);
  b.box('frame', [w, 0.01, 0.01], [0, y + 0.03, z], color);
  for (let x = -w / 2 + 0.02; x < w / 2; x += 0.034) b.box('frame', [0.006, 0.15, 0.006], [x, y + 0.1, z], color);
};

/** One tall window: a deep frame, two leaves, curtains, a sill, and the sunshade slab the monsoon asks for. */
function windowBay(b, { w, h, trim, frame, shade = true }) {
  const awake = b.random() > 0.5;
  b.box('window', [w, h, 0.012], [0, h / 2, 0], awake ? '#8f7a55' : ['#33434d', '#3d505b', '#2b3a43'][Math.floor(b.random() * 3)]);
  [-1, 1].forEach((side) => b.box('frame', [0.02, h, 0.05], [side * (w / 2), h / 2, 0.018], frame));
  [0, 1].forEach((end) => b.box('frame', [w + 0.02, 0.02, 0.05], [0, end * h, 0.018], frame));
  b.box('frame', [0.014, h, 0.03], [0, h / 2, 0.014], frame);
  b.box('frame', [w, 0.012, 0.03], [0, h * 0.72, 0.014], frame);
  if (b.random() > 0.35) [-1, 1].forEach((side) => b.box('satin', [w * (0.1 + b.random() * 0.16), h * 0.94, 0.006], [side * w * 0.38, h / 2, 0.01], ['#e9e0cf', '#d8c3a5', '#c9d3d4', '#e3cfc4'][Math.floor(b.random() * 4)]));
  b.box('concrete', [w + 0.09, 0.022, 0.09], [0, -0.012, 0.045], trim);
  if (shade) b.box('concrete', [w + 0.13, 0.026, 0.17], [0, h + 0.05, 0.085], trim);
}

/** Several storeys of flats or offices. `kind` says how the front is divided. */
function storeys(b, { w, d, z = -0.16, y, floors, storey = 0.62, wall, color, trim, frame = '#e8e6df', bays = 4, kind = 'flats', rail = '#2b3135' }) {
  const front = z + d / 2;
  const top = y + floors * storey;
  b.box(wall, [w, floors * storey, d], [0, y + (floors * storey) / 2, z], color);
  const bay = w / bays;
  // Piers from the shop to the roof give the front its shadows.
  for (let i = 0; i <= bays; i += 1) b.box(wall, [0.085, floors * storey, 0.075], [-w / 2 + 0.042 + (i * (w - 0.084)) / bays, y + (floors * storey) / 2, front + 0.034], color);
  for (let floor = 0; floor < floors; floor += 1) {
    const at = y + floor * storey;
    b.box('concrete', [w + 0.05, 0.045, d + 0.13], [0, at, z + 0.02], trim);
    for (let i = 0; i < bays; i += 1) {
      const x = -w / 2 + bay * (i + 0.5);
      if (kind === 'glass') {
        b.box('window', [bay - 0.1, storey - 0.15, 0.014], [x, at + storey / 2 + 0.03, front + 0.01], ['#4d7486', '#456a7c', '#587f90', '#8f8a68'][Math.floor(b.random() * 4)]);
        [-0.5, 0, 0.5].forEach((part) => b.box('frame', [0.012, storey - 0.12, 0.05], [x + part * (bay - 0.1), at + storey / 2 + 0.03, front + 0.03], frame));
        b.box('frame', [bay - 0.1, 0.012, 0.03], [x, at + storey * 0.36, front + 0.022], frame);
        continue;
      }
      const balcony = kind === 'balconies' && i % 2 === floor % 2;
      const h = balcony ? 0.46 : 0.36;
      b.group([x, at + (balcony ? 0.03 : 0.12), front + 0.008], 0, () => windowBay(b, { w: bay - 0.2, h, trim, frame, shade: !balcony }));
      if (balcony) {
        b.group([x, at, front], 0, () => {
          b.box('concrete', [bay - 0.02, 0.035, 0.25], [0, 0.005, 0.125], trim, { r: 0.006 });
          railing(b, bay - 0.05, 0.02, 0.24, rail);
          [-1, 1].forEach((side) => b.box('frame', [0.008, 0.012, 0.23], [side * (bay / 2 - 0.03), 0.19, 0.125], rail));
          if (b.random() > 0.4) planter(b, [bay * 0.24, 0.022, 0.18], [0.13, 0.05, 0.06], { pot: '#a65b3c', plant: 0.09 });
          else ['#b8533f', '#e7dfcc', '#54708a'].forEach((cloth, n) => b.box('fabric', [0.05, 0.11, 0.004], [-bay * 0.22 + n * 0.07, 0.15, 0.255], cloth));
        });
      } else if (b.random() > 0.62) {
        b.box('satin', [0.15, 0.1, 0.09], [x + bay * 0.17, at + 0.052, front + 0.1], '#dfe0dc', { r: 0.006 });
        b.cyl('frame', 0.036, 0.005, [x + bay * 0.17 - 0.02, at + 0.052, front + 0.147], '#30363a', { turn: [Math.PI / 2, 0, 0], n: 18 });
      }
    }
    // The sides can be seen from the bend in the street.
    [-1, 1].forEach((side) => [-0.28, 0.2].forEach((dz) => b.group([side * (w / 2 + 0.006), at + 0.14, z + dz], side * (Math.PI / 2), () => windowBay(b, { w: 0.24, h: 0.34, trim, frame }))));
  }
  // Rainwater leaves its marks under every slab end.
  [-1, 1].forEach((side) => b.cyl('satin', 0.016, floors * storey, [side * (w / 2 - 0.13), y + (floors * storey) / 2, front + 0.085], '#b9b7af', { n: 10 }));
  // Cornice, parapet, and what stands on every roof in the city.
  b.box('concrete', [w + 0.14, 0.05, d + 0.17], [0, top, z + 0.02], trim, { r: 0.008 });
  [[w, 0.04, 0, front - 0.02], [w, 0.04, 0, z - d / 2 + 0.02]].forEach(([wide, deep, x, pz]) => b.box(wall, [wide, 0.17, deep], [x, top + 0.09, pz], color));
  [-1, 1].forEach((side) => b.box(wall, [0.04, 0.17, d], [side * (w / 2 - 0.02), top + 0.09, z], color));
  b.box('frame', [w + 0.02, 0.016, 0.06], [0, top + 0.18, front - 0.02], trim);
  b.box(wall, [0.56, 0.36, 0.42], [w * 0.22, top + 0.18, z - 0.24], color);
  b.box('concrete', [0.62, 0.03, 0.48], [w * 0.22, top + 0.37, z - 0.24], trim);
  [0, 0.27].forEach((dx) => {
    b.cyl('satin', 0.11, 0.21, [-w * 0.32 + dx, top + 0.18, z - 0.2], '#1d2023', { n: 24 });
    b.cyl('satin', 0.11, 0.035, [-w * 0.32 + dx, top + 0.302, z - 0.2], '#24282b', { top: 0.04, n: 24 });
  });
  chiller(b, [0, top + 0.03, z - 0.3]);
  b.cyl('metal', 0.006, 0.6, [w * 0.36, top + 0.66, z - 0.3], '#b9bfc2', { n: 6 });
  [0.5, 0.6, 0.7].forEach((up) => b.box('metal', [0.16 - up * 0.08, 0.005, 0.005], [w * 0.36, top + up + 0.2, z - 0.3], '#b9bfc2'));
}

/** How high each building ends, for the name that floats over it. */
export const TOPS = { Shopping: 4.05, Food: 3.2, Grocery: 3.75, Pharmacy: 3.85, Stay: 3.75, Ride: 1.4, HomeService: 3.45 };

const UPPERS = {
  Shopping: (b) => storeys(b, { w: 2.24, d: 1.32, z: -0.13, y: 1.98, floors: 3, storey: 0.6, wall: 'stone', color: '#efe8da', trim: '#f6f1e6', frame: '#2b3034', bays: 5, kind: 'glass' }),
  Food: (b) => storeys(b, { w: 2.05, d: 1.2, y: 1.2, floors: 3, storey: 0.58, wall: 'brick', color: '#ffffff', trim: '#e4dccb', frame: '#f1ece0', bays: 4, kind: 'balconies', rail: '#1e2326' }),
  Grocery: (b) => storeys(b, { w: 2.3, d: 1.25, y: 1.13, floors: 4, storey: 0.58, wall: 'plaster', color: '#ecdcbc', trim: '#fbf5e8', frame: '#5b4a3a', bays: 5, kind: 'balconies', rail: '#7c5a3c' }),
  Pharmacy: (b) => storeys(b, { w: 1.86, d: 1.2, z: -0.14, y: 1.76, floors: 3, storey: 0.6, wall: 'plaster', color: '#dfe8ea', trim: '#ffffff', frame: '#f4f6f5', bays: 4 }),
  HomeService: (b) => storeys(b, { w: 2.07, d: 1.22, z: -0.18, y: 1.62, floors: 2, storey: 0.72, wall: 'brick', color: '#e9ded6', trim: '#d7d2c8', frame: '#23282c', bays: 3, kind: 'glass' }),
  Stay: (b) => {
    // The restaurant on the hotel's roof, set back behind its terrace.
    b.box('window', [1.3, 0.42, 0.62], [0, 3.05, -0.42], '#a98a5a');
    for (let i = 0; i <= 6; i += 1) b.box('frame', [0.02, 0.44, 0.03], [-0.65 + (i * 1.3) / 6, 3.05, -0.1], '#e9e0cd');
    b.box('concrete', [1.55, 0.05, 0.95], [0, 3.3, -0.38], '#f7f2e8', { r: 0.01 });
    [-0.8, -0.4, 0.4, 0.8].forEach((x) => planter(b, [x, 2.86, 0.26], [0.26, 0.09, 0.09], { pot: '#d9cdb6', plant: 0.12 }));
  },
  // An office tower behind the cab station, so the street has no gap in it.
  Ride: (b) => b.group([0, 0, -1.55], 0, () => storeys(b, { w: 2.5, d: 1.2, z: 0, y: 0.05, floors: 6, storey: 0.66, wall: 'stone', color: '#cfd6d8', trim: '#eef1f1', frame: '#dfe5e7', bays: 5, kind: 'glass' })),
};
export const upperOf = (id) => UPPERS[id];

/** A bent strip of ground, `from` and `to` in radians either side of straight ahead. */
export const bend = (inner, outer, from, to) => once(`bend:${inner},${outer},${from},${to}`, () => {
  const shape = new RingGeometry(inner, outer, 96, 1, Math.PI / 2 - to, to - from).rotateX(-Math.PI / 2);
  shape.setAttribute('uv', new BufferAttribute(new Float32Array(shape.attributes.position.count * 2), 2));
  return shape;
});
