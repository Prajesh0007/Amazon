import { BoxGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, Color, CylinderGeometry, Euler, Float32BufferAttribute, IcosahedronGeometry, Matrix4, Quaternion, SphereGeometry, TorusGeometry, TubeGeometry, Vector3 } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { KEEPS_UV, TILE, once, seeded } from './materials';

const UNIT = new Vector3(1, 1, 1);
const place = ([x, y, z], [rx, ry, rz] = [0, 0, 0]) => new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(rx, ry, rz)), UNIT);

/**
 * Puts a building or vehicle together from many parts, then joins everything made of the same
 * material into one mesh. A furnished shop of several hundred parts is drawn in about ten calls.
 */
export default class Builder {
  constructor(seed = 7) {
    this.parts = new Map();
    this.origin = [new Matrix4()];
    this.random = seeded(seed);
  }

  /** Everything added inside `draw` is placed relative to `at` and turned with it. */
  group(at, turn, draw) {
    this.origin.push(this.origin.at(-1).clone().multiply(place(at, [0, turn, 0])));
    draw();
    this.origin.pop();
  }

  add(material, source, at = [0, 0, 0], color = '#ffffff', turn) {
    const part = source.index ? source.toNonIndexed() : source.clone();
    Object.keys(part.attributes).forEach((name) => !['position', 'normal', 'uv'].includes(name) && part.deleteAttribute(name));
    part.applyMatrix4(place(at, turn).premultiply(this.origin.at(-1)));
    const count = part.attributes.position.count;
    const { r, g, b } = once(`color:${color}`, () => new Color(color));
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) colors.set([r, g, b], i * 3);
    part.setAttribute('color', new BufferAttribute(colors, 3));
    if (!this.parts.has(material)) this.parts.set(material, []);
    this.parts.get(material).push(part);
  }

  /** `r` rounds the edges a little, as real edges are, so they catch the light. */
  box(material, [w, h, d], at, color, { r = 0, turn } = {}) {
    const shape = r
      ? once(`rounded:${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)))
      : once(`box:${w},${h},${d}`, () => new BoxGeometry(w, h, d));
    this.add(material, shape, at, color, turn);
  }

  cyl(material, radius, height, at, color, { top = radius, n = 20, turn, open = false } = {}) {
    this.add(material, once(`cyl:${radius},${top},${height},${n},${open}`, () => new CylinderGeometry(top, radius, height, n, 1, open)), at, color, turn);
  }

  ball(material, radius, at, color, { scale = [1, 1, 1], n = 16 } = {}) {
    this.add(material, once(`ball:${radius},${scale},${n}`, () => new SphereGeometry(radius, n, Math.ceil(n * 0.7)).scale(...scale)), at, color);
  }

  /** A cheap round thing, for piles of fruit. */
  fruit(radius, at, color) {
    this.add('satin', once(`fruit:${radius}`, () => new IcosahedronGeometry(radius, 1)), at, color, [this.random() * 6, this.random() * 6, 0]);
  }

  ring(material, radius, thickness, at, color, { turn, arc = Math.PI * 2, n = 32 } = {}) {
    this.add(material, once(`ring:${radius},${thickness},${arc},${n}`, () => new TorusGeometry(radius, thickness, 8, n, arc)), at, color, turn);
  }

  /** A pipe, cable or rail through the given points. */
  tube(material, points, thickness, color, { n = 24, sides = 6 } = {}) {
    this.add(material, new TubeGeometry(new CatmullRomCurve3(points.map((point) => new Vector3(...point))), n, thickness, sides), undefined, color);
  }

  /** Joined, ready to draw: [[material name, geometry], …]. */
  finish() {
    return [...this.parts].map(([material, parts]) => {
      const geometry = mergeGeometries(parts);
      parts.forEach((part) => part.dispose());
      if (TILE[material] && !KEEPS_UV.has(material)) wrap(geometry, TILE[material]);
      geometry.computeBoundingSphere();
      return [material, geometry];
    });
  }
}

/** A model by name, built the first time it is asked for. `letter` of the name picks its random numbers. */
export const built = (id, make, letter = 1) => once(`model:${id}`, () => {
  const builder = new Builder(id.length * 131 + id.charCodeAt(letter));
  make(builder);
  return builder.finish();
});

/** Lays the pattern over the finished shape at real size, so bricks are the same size on every wall. */
function wrap(geometry, [width, height]) {
  const { position, normal, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i += 1) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))];
    if (ny > nx && ny > nz) uv.setXY(i, x / width, z / height);
    else if (nx > nz) uv.setXY(i, z / width, y / height);
    else uv.setXY(i, x / width, y / height);
  }
}

/** A smooth skin stretched over cross-sections. `sections` is a list of equally long lists of points. */
export function skin(sections) {
  const [rows, columns] = [sections.length, sections[0].length];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(sections.flat(2), 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(new Float32Array(rows * columns * 2), 2));
  const index = [];
  for (let row = 0; row < rows - 1; row += 1) {
    for (let column = 0; column < columns - 1; column += 1) {
      const a = row * columns + column;
      index.push(a, a + 1, a + columns, a + 1, a + columns + 1, a + columns);
    }
  }
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}
