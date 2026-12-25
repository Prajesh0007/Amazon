import { BufferGeometry, Float32BufferAttribute } from 'three';

/* Ground plans, as points going round, and the walls that rise from them. */

export const oval = (w, d, n = 56) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * (w / 2), Math.sin((i / n) * Math.PI * 2) * (d / 2)]);
export const rounded = (w, d, r, n = 7) => [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].flatMap(([sx, sz, q]) => Array.from({ length: n }, (_, i) => {
  const a = ((q + i / (n - 1)) * Math.PI) / 2;
  return [sx * (w / 2 - r) + Math.cos(a) * r, sz * (d / 2 - r) + Math.sin(a) * r];
}));
/** Three wings round a core, like the tallest tower in the world. Each wing has a reach of its own. */
export const wings = (reach, core, half, n = 108) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  const far = reach.reduce((most, long, w) => {
    const off = a - (w * Math.PI * 2) / 3;
    const [ahead, aside] = [Math.cos(off), Math.abs(Math.sin(off))];
    return ahead > 0 ? Math.max(most, Math.min(long, half / Math.max(aside, 1e-3))) : most;
  }, core);
  return [Math.cos(a) * far, Math.sin(a) * far];
});
/** A slab bent like a sail: the front swells towards the sea. */
export const sail = (w, d, swell, n = 22) => [
  ...Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [w / 2 - w * t, d / 2 + Math.sin(t * Math.PI) * swell]; }),
  ...Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [-w / 2 + w * t, -d / 2 + Math.sin(t * Math.PI) * swell * 0.45]; }),
];

const still = () => ({});
/**
 * The skin of a building. `tile` is how much of it one picture covers. `bend(t)` can make it narrower (`k`), turn it
 * or move it (`x`, `z`) on the way up, with t from 0 at the foot to 1 at the top.
 */
export function wall(b, material, plan, { from = 0, to, tile = [1, 1], steps = 1, bend = still, color = '#ffffff', at = [0, 0, 0], lid }) {
  const count = plan.length;
  const ways = plan.map(([x, z], i) => {
    const [x1, z1] = plan[(i + 1) % count];
    const length = Math.hypot(x1 - x, z1 - z) || 1e-6;
    return { length, n: [(z1 - z) / length, -(x1 - x) / length] };
  });
  // Outwards, whichever way round the plan was drawn.
  const area = plan.reduce((sum, [x, z], i) => sum + x * plan[(i + 1) % count][1] - plan[(i + 1) % count][0] * z, 0);
  if (area < 0) ways.forEach((way) => { way.n = way.n.map((v) => -v); });
  // Gentle corners are shaded as a curve, sharp ones stay sharp.
  const normal = (i, side) => {
    const [a, c] = [ways[i].n, ways[(i + (side ? 1 : count - 1)) % count].n];
    if (a[0] * c[0] + a[1] * c[1] < 0.72) return a;
    const [x, z] = [a[0] + c[0], a[1] + c[1]];
    const length = Math.hypot(x, z);
    return [x / length, z / length];
  };
  const place = ([x, z], t) => {
    const { k = 1, turn = 0, x: dx = 0, z: dz = 0 } = bend(t);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return [(x * c - z * s) * k + dx, from + (to - from) * t, (x * s + z * c) * k + dz];
  };
  const [positions, normals, uvs] = [[], [], []];
  let along = 0;
  for (let i = 0; i < count; i += 1) {
    const [p, q] = [plan[i], plan[(i + 1) % count]];
    const [np, nq] = [normal(i, 0), normal(i, 1)];
    const [u0, u1] = [along / tile[0], (along + ways[i].length) / tile[0]];
    along += ways[i].length;
    if (ways[i].length < 1e-4) continue;
    for (let s = 0; s < steps; s += 1) {
      const [t0, t1] = [s / steps, (s + 1) / steps];
      const corner = (point, n, u, t) => {
        const { turn = 0 } = bend(t);
        positions.push(...place(point, t));
        normals.push(n[0] * Math.cos(turn) - n[1] * Math.sin(turn), 0, n[0] * Math.sin(turn) + n[1] * Math.cos(turn));
        uvs.push(u, ((to - from) * t) / tile[1]);
      };
      const face = [[p, np, u0, t0], [q, nq, u1, t0], [q, nq, u1, t1], [p, np, u0, t0], [q, nq, u1, t1], [p, np, u0, t1]];
      (area > 0 ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5]).forEach((n) => corner(...face[n]));
    }
  }
  const add = (name, tint) => {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    b.add(name, geometry, at, tint);
  };
  add(material, color);
  if (lid) cap(b, lid, plan.map((point) => place(point, 1)), at, area);
}

function cap(b, [material, color], ring, at, area) {
  const mid = [0, 2].map((axis) => ring.reduce((sum, point) => sum + point[axis], 0) / ring.length);
  const positions = ring.flatMap((point, i) => {
    const next = ring[(i + 1) % ring.length];
    return area > 0 ? [mid[0], point[1], mid[1], ...next, ...point] : [mid[0], point[1], mid[1], ...point, ...next];
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(Array.from({ length: positions.length }, (_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array((positions.length / 3) * 2), 2));
  b.add(material, geometry, at, color);
}

/** A flat slab with the plan's outline: floors, ledges and roofs. */
export const slab = (b, material, plan, y, thick, color, options = {}) => wall(b, material, plan, { from: y, to: y + thick, color, lid: [material, color], ...options });
