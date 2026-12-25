import { BufferGeometry, CanvasTexture, DoubleSide, Float32BufferAttribute, MeshStandardMaterial, SRGBColorSpace } from 'three';
import { page } from './materials';

/** One frond lying flat, tip to the right: a pale stem with some sixty narrow leaflets, each its own green. */
const frond = () => {
  const texture = new CanvasTexture(page(1024, 256, (pen) => {
    pen.lineCap = 'round';
    for (let i = 0; i < 62; i += 1) {
      const t = i / 61;
      const x = 40 + t * 900;
      const reach = 122 * Math.sin(Math.min(1, (t + 0.06) * 3.2) * (Math.PI / 2)) * (1 - 0.72 * t ** 2.4);
      for (const side of [-1, 1]) {
        const tone = 0.72 + (((i * 7 + side) % 9) / 9) * 0.4;
        pen.strokeStyle = `rgb(${150 * tone} ${172 * tone} ${96 * tone})`;
        pen.lineWidth = 5.4 - t * 1.6;
        pen.beginPath();
        pen.moveTo(x, 128);
        pen.quadraticCurveTo(x + 26, 128 + side * reach * 0.55, x + 62 + t * 20, 128 + side * reach);
        pen.stroke();
      }
    }
    pen.lineWidth = 6;
    pen.strokeStyle = '#c9c79a';
    pen.beginPath();
    pen.moveTo(0, 128);
    pen.lineTo(985, 128);
    pen.stroke();
  }));
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
};
export const frondMaterial = () => new MeshStandardMaterial({ vertexColors: true, map: frond(), roughness: 0.58, alphaTest: 0.3, alphaToCoverage: true, side: DoubleSide });

const SEGMENTS = 8;
/** The crown of a date palm: young fronds upright in the middle, old ones hanging against the trunk. */
export function palmCrown(b, [cx, cy, cz], size) {
  const [positions, normals, uvs] = [[], [], []];
  const fronds = 46;
  for (let i = 0; i < fronds; i += 1) {
    const age = i / (fronds - 1);
    const around = i * 2.39996;
    const long = size * (0.78 + 0.3 * Math.sin(age * Math.PI) + b.random() * 0.08);
    const [c, s] = [Math.cos(around), Math.sin(around)];
    let pitch = 1.32 - age * 1.75;
    let [out, up] = [0.02, 0.05 - age * 0.14];
    const stem = [[out, up, pitch]];
    for (let n = 0; n < SEGMENTS; n += 1) {
      pitch -= (0.1 + age * 0.05) * (1 + n * 0.16);
      out += (Math.cos(pitch) * long) / SEGMENTS;
      up += (Math.sin(pitch) * long) / SEGMENTS;
      stem.push([out, up, pitch]);
    }
    const wide = size * 0.2;
    for (let n = 0; n < SEGMENTS; n += 1) for (const side of [-1, 1]) {
      // Each half of the leaf hangs down a little from the stem, like a shallow roof.
      const corner = ([o, u, p], across, t) => {
        const w = across * wide * (0.65 + 0.35 * Math.sin(Math.min(1, t * 1.6) * Math.PI));
        const drop = Math.abs(across) * wide * 0.42;
        positions.push(cx + c * o - s * w, cy + u - drop, cz + s * o + c * w);
        normals.push(-c * Math.sin(p) * 0.6 - s * across * 0.35, 0.85, -s * Math.sin(p) * 0.6 + c * across * 0.35);
        uvs.push(t, 0.5 + across * 0.5);
      };
      const [a, z, t0, t1] = [stem[n], stem[n + 1], n / SEGMENTS, (n + 1) / SEGMENTS];
      const half = [[a, 0, t0], [z, 0, t1], [z, side, t1], [a, 0, t0], [z, side, t1], [a, side, t0]];
      // Both halves face the sky, so the sun reaches them alike.
      (side > 0 ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]).forEach((at) => corner(...half[at]));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  b.add('frond', geometry, undefined, '#b9c98c');
}
