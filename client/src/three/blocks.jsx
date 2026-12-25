import { useLayoutEffect, useRef } from 'react';
import { Euler, Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import Builder from './Builder';
import { BAY, FLOOR, GRID } from './facades';
import { NO_SHADOW, materialFor, once } from './materials';
import { chiller, planter } from './outlets';

/** One model drawn in many places at once: a whole city costs little more than one of each kind. */
export function Many({ id, make, spots, shadow = true }) {
  const meshes = once(`model:${id}`, () => {
    const builder = new Builder(id.length * 131 + id.charCodeAt(id.length - 1));
    make(builder);
    return builder.finish();
  });
  return meshes.map(([name, geometry]) => <Copies key={name} geometry={geometry} material={materialFor(name)} spots={spots} shadow={shadow && !NO_SHADOW.has(name)} glass={name === 'glass'} />);
}

/** `spots` are [x, z, turn, size, height]. */
export function Copies({ geometry, material, spots, shadow, glass, receive = true }) {
  const mesh = useRef();
  useLayoutEffect(() => {
    const [at, turn, size, matrix] = [new Vector3(), new Quaternion(), new Vector3(), new Matrix4()];
    spots.forEach(([x, z, angle = 0, k = 1, y = 0], i) => mesh.current.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn.setFromEuler(new Euler(0, angle, 0)), size.setScalar(k))));
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [spots]);
  return <instancedMesh ref={mesh} args={[geometry, material, spots.length]} castShadow={shadow} receiveShadow={receive} renderOrder={glass ? 2 : 0} />;
}

/** One side of a building: whole windows only, starting somewhere new in the picture each time. */
function front(b, style, bays, floors, at, turn, color) {
  const [u, v] = [Math.floor(b.random() * GRID), Math.floor(b.random() * GRID)];
  const plane = new PlaneGeometry(bays * BAY, floors * FLOOR);
  const { uv } = plane.attributes;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, (u + uv.getX(i) * bays) / GRID, (v + uv.getY(i) * floors) / GRID);
  b.add(style, plane, at, color, [0, turn, 0]);
}

const SHOP = 0.76;
/** A building with shops at street level. `far` leaves out what nobody can see from a distance. */
export const building = ({ style, bays, deep, floors, paint, trim = '#e9e4d8', sign, balconies, far }) => (b) => {
  const [w, d, h] = [bays * BAY, deep * BAY, floors * FLOOR];
  const wall = { 'front-render': 'plaster', 'front-brickwork': 'brick', 'front-office': 'stone', 'front-tower': 'concrete' }[style];
  const solid = style === 'front-brickwork' ? '#ffffff' : paint;
  const top = SHOP + h;
  b.box(wall, [w - 0.02, top, d - 0.02], [0, top / 2, 0], solid);
  [[bays, [0, SHOP + h / 2, d / 2], 0], [bays, [0, SHOP + h / 2, -d / 2], Math.PI], [deep, [w / 2, SHOP + h / 2, 0], Math.PI / 2], [deep, [-w / 2, SHOP + h / 2, 0], -Math.PI / 2]].forEach(([count, at, turn]) => front(b, style, count, floors, at, turn, paint));
  // Shops: lit rooms behind glass, with a name board over them, on the front and the back.
  [1, -1].forEach((side) => {
    b.box('window', [w - 0.2, SHOP - 0.24, 0.02], [0, (SHOP - 0.24) / 2, side * (d / 2 + 0.002)], ['#c9964f', '#b98a55', '#8fa7ad'][Math.floor(b.random() * 3)]);
    b.box('satin', [w + 0.03, 0.17, 0.07], [0, SHOP - 0.12, side * (d / 2 + 0.03)], sign);
    if (far) return;
    for (let i = 0; i <= bays; i += 1) b.box(wall, [0.09, SHOP - 0.2, 0.05], [-w / 2 + 0.045 + (i * (w - 0.09)) / bays, (SHOP - 0.2) / 2, side * (d / 2 + 0.015)], solid);
    if (b.random() > 0.35) b.box('fabric', [w * 0.62, 0.008, 0.3], [(b.random() - 0.5) * w * 0.3, SHOP - 0.23, side * (d / 2 + 0.17)], ['#a3271c', '#1e6b3a', '#d9a53a', '#e8e0cf', '#22384f'][Math.floor(b.random() * 5)], { turn: [side * 0.32, 0, 0] });
  });
  b.box('concrete', [w + 0.06, 0.04, d + 0.06], [0, SHOP, 0], trim);
  // Ledges, corner piers and balconies break up the flat front.
  if (!far) {
    for (let floor = 1; floor < floors; floor += 1) b.box('concrete', [w + 0.045, 0.028, d + 0.045], [0, SHOP + floor * FLOOR, 0], trim);
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => b.box(wall, [0.09, h, 0.09], [x * (w / 2 - 0.03), SHOP + h / 2, z * (d / 2 - 0.03)], solid)));
    for (let floor = 0; floor < floors; floor += 1) for (let bay = 0; bay < bays; bay += 1) [1, -1].forEach((side) => {
      const [x, y, z] = [-w / 2 + BAY * (bay + 0.5), SHOP + floor * FLOOR, side * (d / 2)];
      if (balconies && (bay + balconies) % 2 === 0) {
        b.box('concrete', [BAY - 0.06, 0.035, 0.24], [x, y + 0.02, z + side * 0.12], trim);
        b.box(balconies === 1 ? 'glass' : 'frame', [BAY - 0.08, 0.15, 0.008], [x, y + 0.11, z + side * 0.235], balconies === 1 ? '#ffffff' : '#30383d');
        b.box('frame', [BAY - 0.06, 0.012, 0.018], [x, y + 0.19, z + side * 0.235], '#d5d3cb');
        if (b.random() > 0.55) b.box('hedge', [0.2, 0.09, 0.07], [x - 0.12, y + 0.085, z + side * 0.18], '#ffffff', { r: 0.02 });
      } else if (style === 'front-render' && b.random() > 0.72) b.box('satin', [0.15, 0.1, 0.09], [x + 0.2, y + 0.07, z + side * 0.05], '#dfe0dc');
    });
  }
  // The roof, which is most of what a bird sees.
  b.box('concrete', [w, 0.05, d], [0, top + 0.02, 0], '#a7a49c');
  [-1, 1].forEach((side) => {
    b.box(wall, [w + 0.04, 0.2, 0.05], [0, top + 0.1, side * (d / 2 - 0.005)], solid);
    b.box(wall, [0.05, 0.2, d + 0.04], [side * (w / 2 - 0.005), top + 0.1, 0], solid);
  });
  const hut = b.random() * 0.3 - 0.15;
  b.box(wall, [0.6, 0.38, 0.5], [w * hut, top + 0.22, -d * 0.12], solid);
  b.box('concrete', [0.66, 0.03, 0.56], [w * hut, top + 0.42, -d * 0.12], trim);
  b.cyl('satin', 0.12, 0.22, [-w * 0.32, top + 0.16, d * 0.2], '#1d2023', { n: 16 });
  if (far) return;
  b.cyl('satin', 0.12, 0.22, [-w * 0.32 + 0.28, top + 0.16, d * 0.2], '#1d2023', { n: 16 });
  [0.22, 0.38].forEach((x) => b.random() > 0.3 && chiller(b, [w * x, top + 0.04, d * 0.24]));
  if (b.random() > 0.5) [0, 0.34].forEach((z) => b.box('window', [0.5, 0.012, 0.28], [w * 0.28, top + 0.16, -d * 0.12 - z + 0.1], '#22344d', { turn: [0.35, 0, 0] }));
  if (b.random() > 0.6) planter(b, [-w * 0.2, top + 0.04, -d * 0.36], [0.7, 0.09, 0.14], { pot: '#8a5a3c', plant: 0.13 });
};

const PAINTS = ['#f2e6cf', '#e6d3c0', '#d8e1e0', '#f0d9b5', '#dfe3d2', '#ead0c2'];
const SIGNS = ['#22384f', '#8c2f33', '#1e6b3a', '#b5762a', '#3a3f45', '#5a4a84'];
/** The kinds of building the city is made of. Near ones are detailed, far ones are plain, towers stand at the back. */
export const KINDS = {
  near: [
    { style: 'front-render', bays: 3, deep: 3, floors: 4, balconies: 2 }, { style: 'front-brickwork', bays: 3, deep: 3, floors: 5 }, { style: 'front-render', bays: 4, deep: 3, floors: 5, balconies: 1 },
    { style: 'front-office', bays: 4, deep: 3, floors: 6 }, { style: 'front-render', bays: 3, deep: 3, floors: 6 }, { style: 'front-brickwork', bays: 4, deep: 3, floors: 4, balconies: 2 }, { style: 'front-tower', bays: 3, deep: 3, floors: 7, balconies: 1 },
  ],
  far: [
    { style: 'front-render', bays: 3, deep: 3, floors: 5 }, { style: 'front-brickwork', bays: 4, deep: 3, floors: 6 }, { style: 'front-office', bays: 3, deep: 3, floors: 8 },
    { style: 'front-tower', bays: 4, deep: 3, floors: 9 }, { style: 'front-render', bays: 4, deep: 3, floors: 7 },
  ],
  towers: [{ style: 'front-office', bays: 4, deep: 4, floors: 17 }, { style: 'front-tower', bays: 4, deep: 4, floors: 14 }, { style: 'front-office', bays: 3, deep: 3, floors: 20 }],
};
Object.entries(KINDS).forEach(([group, list]) => list.forEach((kind, i) => Object.assign(kind, { id: `${group}-${i}`, paint: kind.style === 'front-render' ? PAINTS[(i * 2 + group.length) % PAINTS.length] : '#ffffff', sign: SIGNS[(i + group.length) % SIGNS.length], far: group !== 'near' })));
export const sizeOfKind = ({ bays, deep, floors }) => [bays * BAY, deep * BAY, SHOP + floors * FLOOR];

