import { asTexture, once, page, seeded } from './materials';

/*
 * The ground between the towers: blocks with a street on every side. Houses, trees and parks all ask here
 * where the lots are, so nothing stands in the road.
 */
export const BLOCK = [14, 11]; // From the middle of one street to the middle of the next.
const [WIDE, DEEP] = BLOCK;
const ROAD = 0.85; // Half a street.
const KERB = 1.2; // Where the pavement ends and the lots begin.

const blockOf = (x, z) => [Math.floor(x / WIDE), Math.floor(z / DEEP)];
/** Every seventh block or so is a park. */
export const isPark = (i, j) => Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1 < 0.1;
export const middleOf = (i, j) => [(i + 0.5) * WIDE, (j + 0.5) * DEEP];
/** The lot this spot falls in: six to a block, three along each street. */
export const lotAt = (x, z) => {
  const [i, j] = blockOf(x, z);
  const [column, row] = [Math.floor((x / WIDE - i) * 3), Math.floor((z / DEEP - j) * 2)];
  return { key: `${i},${j},${column},${row}`, park: isPark(i, j), x: i * WIDE + KERB + ((column + 0.5) * (WIDE - 2 * KERB)) / 3, z: j * DEEP + KERB + ((row + 0.5) * (DEEP - 2 * KERB)) / 2, back: row === 0 };
};
/** The lake round the foot of the needle, with its path. */
export const inLake = (x, z, room = 0) => Math.hypot((x - 4) / (17 + room), (z + 56) / (8.6 + room)) < 1;
/** The nearest place for a tree at the edge of the pavement. */
export const kerbAt = (x, z) => { const [, j] = blockOf(x, z); const side = z / DEEP - j < 0.5; return [x, side ? j * DEEP + KERB - 0.12 : (j + 1) * DEEP - KERB + 0.12]; };

/** One block seen from above. It repeats, and its edges run down the middle of the streets. */
export const streetsMap = () => once('streets-map', () => asTexture(page(1024, 1024, (pen, w, h) => {
  const random = seeded(404);
  const [kx, kz] = [w / WIDE, h / DEEP];
  const fill = (color, x, z, wide, deep) => { pen.fillStyle = color; pen.fillRect(x * kx, z * kz, wide * kx, deep * kz); };
  const speckle = (count, x, z, wide, deep, shade) => { for (let n = 0; n < count; n += 1) { pen.fillStyle = shade(random()); pen.fillRect((x + random() * wide) * kx, (z + random() * deep) * kz, 1 + random() * 3, 1 + random() * 3); } };
  fill('#4b4e52', 0, 0, WIDE, DEEP);
  speckle(9000, 0, 0, WIDE, DEEP, (r) => `rgb(${50 + r * 50} ${52 + r * 50} ${56 + r * 50} / 0.35)`);
  // Lane lines in the middle, which is the edge of the picture, and crossings at every corner.
  for (let x = 1.6; x < WIDE - 1.5; x += 0.9) [0, DEEP - 0.03].forEach((z) => fill('#e6e4da', x, z, 0.45, 0.03));
  for (let z = 1.6; z < DEEP - 1.5; z += 0.9) [0, WIDE - 0.03].forEach((x) => fill('#e6e4da', x, z, 0.03, 0.45));
  for (let n = 0; n < 7; n += 1) {
    [KERB + 0.05, WIDE - KERB - 0.35].forEach((x) => { fill('#d9d8d0', x, n * 0.115, 0.3, 0.06); fill('#d9d8d0', x, DEEP - 0.06 - n * 0.115, 0.3, 0.06); });
    [KERB + 0.05, DEEP - KERB - 0.35].forEach((z) => { fill('#d9d8d0', n * 0.115, z, 0.06, 0.3); fill('#d9d8d0', WIDE - 0.06 - n * 0.115, z, 0.06, 0.3); });
  }
  // Kerb, pavement and its joints.
  fill('#c9c8c3', ROAD, ROAD, WIDE - 2 * ROAD, DEEP - 2 * ROAD);
  fill('#a9a9a6', ROAD + 0.05, ROAD + 0.05, WIDE - 2 * ROAD - 0.1, DEEP - 2 * ROAD - 0.1);
  for (let x = ROAD; x < WIDE - ROAD; x += 0.22) fill('rgb(70 70 70 / 0.22)', x, ROAD, 0.014, DEEP - 2 * ROAD);
  // Six lots, each with its own ground: paved yard, garden, or parking.
  const [lw, ld] = [(WIDE - 2 * KERB) / 3, (DEEP - 2 * KERB) / 2];
  for (let n = 0; n < 6; n += 1) {
    const [x, z] = [KERB + (n % 3) * lw, KERB + Math.floor(n / 3) * ld];
    const green = n === 1 || n === 3;
    fill(green ? '#5e7443' : ['#8f908e', '#9a9994', '#85878a'][n % 3], x, z, lw, ld);
    speckle(1500, x, z, lw, ld, (r) => (green ? `rgb(${60 + r * 50} ${84 + r * 50} ${40 + r * 30} / 0.5)` : `rgb(${110 + r * 70} ${110 + r * 70} ${108 + r * 68} / 0.3)`));
    if (green) fill('#a5a39c', x + lw * 0.42, z, 0.4, ld);
    else for (let c = 0; c < 6; c += 1) {
      fill('#dedcd4', x + 0.25 + c * 0.52, z + 0.12, 0.025, 0.95);
      if (random() < 0.6) { pen.fillStyle = ['#e9e9e7', '#2c3036', '#8b1f1f', '#aab0b5', '#27476b'][Math.floor(random() * 5)]; pen.beginPath(); pen.roundRect((x + 0.34 + c * 0.52) * kx, (z + 0.18) * kz, 0.34 * kx, 0.8 * kz, 6); pen.fill(); fill('rgb(20 26 32 / 0.75)', x + 0.38 + c * 0.52, z + 0.38, 0.26, 0.14); }
    }
    pen.strokeStyle = 'rgb(60 60 58 / 0.5)'; pen.lineWidth = 2; pen.strokeRect(x * kx, z * kz, lw * kx, ld * kz);
  }
  // Trees from above, with their shadows, along the pavement and in the gardens.
  const tree = (x, z, r) => {
    pen.fillStyle = 'rgb(20 26 22 / 0.35)'; pen.beginPath(); pen.ellipse((x + r * 0.5) * kx, (z + r * 0.35) * kz, r * kx, r * kz, 0, 0, 7); pen.fill();
    for (let n = 0; n < 46; n += 1) { const [a, d] = [random() * 7, Math.sqrt(random()) * r]; pen.fillStyle = `rgb(${40 + random() * 48} ${72 + random() * 52} ${30 + random() * 28})`; pen.beginPath(); pen.arc((x + Math.cos(a) * d) * kx, (z + Math.sin(a) * d) * kz, r * 0.3 * kx, 0, 7); pen.fill(); }
  };
  for (let x = 2; x < WIDE - 1.5; x += 1.9) [1.03, DEEP - 1.03].forEach((z) => random() < 0.75 && tree(x, z, 0.3 + random() * 0.14));
  for (let z = 2.6; z < DEEP - 2; z += 1.9) [1.03, WIDE - 1.03].forEach((x) => random() < 0.7 && tree(x, z, 0.3 + random() * 0.14));
})));

/** Pools of light under the street lamps, and headlights in the distance. */
export const streetsGlow = () => once('streets-glow', () => asTexture(page(512, 512, (pen, w, h) => {
  pen.fillStyle = '#000';
  pen.fillRect(0, 0, w, h);
  const spot = (x, z, r, color) => { const [px, pz] = [(x / WIDE) * w, (z / DEEP) * h]; const light = pen.createRadialGradient(px, pz, 0, px, pz, r); light.addColorStop(0, color); light.addColorStop(1, 'rgb(0 0 0 / 0)'); pen.fillStyle = light; pen.fillRect(px - r, pz - r, r * 2, r * 2); };
  for (let x = 0; x <= WIDE; x += WIDE / 4) [0, DEEP].forEach((z) => spot(x, z, 44, 'rgb(255 176 96 / 0.55)'));
  for (let z = 0; z <= DEEP; z += DEEP / 3) [0, WIDE].forEach((x) => spot(x, z, 44, 'rgb(255 176 96 / 0.55)'));
})));
