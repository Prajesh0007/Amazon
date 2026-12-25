import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BoxGeometry, Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import Builder from './Builder';
import { standing } from './vehicles';
import { materialFor, once, softSpot } from './materials';

/*
 * Every vehicle in the city, moving or parked, is drawn together: one draw for the paint of all of them, one for
 * the glass, and so on. Those close by are hatchbacks, saloons, SUVs and taxis. Further
 * away they share two much lighter shapes.
 */
const PAINT = { white: ['#f4f5f4', '#f4f5f4'], black: ['#0c0e10', '#0c0e10'], silver: ['#a9b0b4', '#a9b0b4'], gold: ['#a88b55', '#a88b55'], blue: ['#12305c', '#12305c'], red: ['#8f1218', '#8f1218'], grey: ['#3c4246', '#3c4246'] };
// Kali-peeli: black below, yellow on top.
PAINT.taxi = ['#15181a', '#f2b400'];
const TINTS = Object.fromEntries(Object.entries(PAINT).map(([name, pair]) => [name, pair.map((color) => new Color(color))]));
/** Car paint. Its glow is in its own colour: at night that stands for the light of the street lamps, which are only painted on the road. */
const body = () => Object.assign(new MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, emissive: '#ffe2bd', emissiveIntensity: 0 }), {
  onBeforeCompile: (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= diffuseColor.rgb;'); },
});
const LOOK = {
  paint: body,
  roof: body,
  glass: () => new MeshPhysicalMaterial({ color: '#0d1316', roughness: 0.03, metalness: 0.5, clearcoat: 1 }),
  trim: () => new MeshStandardMaterial({ color: '#14171a', roughness: 0.55, metalness: 0.3 }),
  rim: () => new MeshStandardMaterial({ color: '#b9bfc3', roughness: 0.28, metalness: 0.95 }),
  tyre: () => new MeshStandardMaterial({ color: '#17191b', roughness: 0.9 }),
  head: () => new MeshStandardMaterial({ color: '#f4f8ff', emissive: '#f4f8ff', emissiveIntensity: 0.5, roughness: 0.2 }),
  tail: () => new MeshStandardMaterial({ color: '#a3100c', emissive: '#ff2418', emissiveIntensity: 0.25, roughness: 0.3 }),
};
const beam = (color, strength) => once(`beam:${color}`, () => new MeshBasicMaterial({ color, map: softSpot(), transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false }));

/** Wheels, lights and mirrors shared by the two big ones. */
function running(b, long, wide, axles) {
  axles.forEach((x) => [-1, 1].forEach((side) => {
    b.cyl('rubber', 0.13, 0.09, [x, 0.13, side * (wide / 2 - 0.05)], '#17191b', { turn: [Math.PI / 2, 0, 0], n: 18 });
    b.cyl('metal', 0.07, 0.095, [x, 0.13, side * (wide / 2 - 0.05)], '#b9bfc3', { turn: [Math.PI / 2, 0, 0], n: 12 });
  }));
  [-1, 1].forEach((side) => {
    b.box('lamp', [0.02, 0.07, 0.13], [long / 2 + 0.005, 0.27, side * (wide / 2 - 0.12)], '#fbf8ea', { r: 0.008 });
    b.box('lamp', [0.02, 0.09, 0.07], [-long / 2 - 0.005, 0.3, side * (wide / 2 - 0.08)], '#e0261a', { r: 0.008 });
    b.box('satin', [0.05, 0.13, 0.05], [long / 2 - 0.05, 0.62, side * (wide / 2 + 0.05)], '#1b1f22', { r: 0.01 });
  });
}
function truck(b) {
  b.box('satin', [2.05, 0.95, 0.62], [-0.38, 0.78, 0], '#f1f2f0', { r: 0.02 });
  b.box('satin', [1.7, 0.16, 0.625], [-0.38, 0.66, 0], '#1f6b46');
  for (let i = 0; i < 9; i += 1) [-1, 1].forEach((side) => b.box('satin', [0.012, 0.9, 0.012], [-1.3 + i * 0.23, 0.78, side * 0.313], '#d5d8d6'));
  b.box('satin', [2.7, 0.08, 0.5], [0, 0.25, 0], '#2a2f33');
  b.box('paintwork', [0.62, 0.82, 0.6], [1.08, 0.66, 0], '#f7f8f7', { r: 0.07 });
  b.box('carglass', [0.03, 0.3, 0.5], [1.39, 0.8, 0], '#10161a', { r: 0.01, turn: [0, 0, 0.1] });
  [-1, 1].forEach((side) => b.box('carglass', [0.28, 0.24, 0.012], [1.14, 0.82, side * 0.3], '#10161a', { r: 0.005 }));
  b.box('satin', [0.03, 0.2, 0.48], [1.395, 0.43, 0], '#2a2f33');
  running(b, 2.78, 0.62, [1.02, -0.72, -1.05]);
}
function bus(b) {
  b.box('paintwork', [2.95, 0.72, 0.64], [0, 0.62, 0], '#d8262c', { r: 0.06 });
  b.box('paintwork', [2.8, 0.05, 0.56], [0, 1, 0], '#f4f5f4', { r: 0.02 });
  b.box('satin', [2.96, 0.09, 0.645], [0, 0.34, 0], '#f4f5f4');
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 8; i += 1) b.box('carglass', [0.31, 0.3, 0.012], [-1.24 + i * 0.345, 0.74, side * 0.32], '#10161a', { r: 0.005 });
    b.box('satin', [0.26, 0.56, 0.014], [1.3, 0.56, side * 0.32], '#22282c');
  });
  b.box('carglass', [0.02, 0.42, 0.55], [1.475, 0.72, 0], '#10161a', { r: 0.008 });
  b.box('carglass', [0.02, 0.24, 0.5], [-1.475, 0.78, 0], '#10161a', { r: 0.008 });
  b.box('lamp', [0.012, 0.08, 0.36], [1.485, 0.99, 0], '#ffb43a');
  [-0.8, 0.4].forEach((x) => b.box('satin', [0.5, 0.09, 0.42], [x, 1.06, 0], '#e3e5e3', { r: 0.02 }));
  running(b, 2.95, 0.64, [0.95, -0.95]);
}
const BIG = { truck, bus };
const bigParts = (kind) => once(`model:${kind}`, () => { const b = new Builder(kind.length * 31); BIG[kind](b); return b.finish(); });

/** Which model a car gets, up to what distance, and how many can have it at once. */
const TIERS = [['far', 40, 60], ['tiny', 66, 130], ['speck', 150, 900]];
const CLOSE = 30;
const BODIES = ['Mini', 'Sedan', 'SUV', 'Electric'];
const OWN = ['Taxi', 'Auto', 'Bike']; // These keep their own colours.
/** The street lamps are only painted on the road, so at night this paint glows a little in its own colour. */
const streetPaint = () => Object.assign(body(), { vertexColors: true });
const whole = (kind) => once(`standing:${kind}`, () => { const b = new Builder(kind.length * 57); standing(kind, OWN.includes(kind) ? undefined : '#ffffff')(b); return b.finish(); });
const FAR = 150;
const PARKED_FAR = 85; // From here on a parked car is a dot.
const matrix = new Matrix4();
const turned = new Quaternion();
const angle = new Euler(0, 0, 0, 'YXZ');
const one = new Vector3(1, 1, 1);
const place = new Vector3();

const shared = (count, size) => new InstancedBufferAttribute(new Float32Array(count * size), size).setUsage(DynamicDrawUsage);
/** Meshes that all stand in the same places. The places are filled in afresh for every picture. */
function together(list, count, coloured) {
  const [spots, tints] = [shared(count, 16), coloured ? [shared(count, 3), shared(count, 3)] : null];
  const meshes = list.map(([name, geometry, material]) => {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.instanceMatrix = spots;
    if (coloured && name === 'paint') [mesh.instanceColor] = tints;
    if (coloured && name === 'roof') [, mesh.instanceColor] = tints;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.layers.set(1); // Too small to be missed in the sea's reflection.
    return mesh;
  });
  return { meshes, spots, tints, used: 0 };
}
const put = (set, paint) => {
  if (set.used >= set.spots.count) return false;
  matrix.toArray(set.spots.array, set.used * 16);
  if (set.tints) set.tints.forEach((tint, i) => TINTS[paint][i].toArray(tint.array, set.used * 3));
  set.used += 1;
  return true;
};

/** `moving` are { kind, paint, at(seconds) => [x, y, z, turn, climb] }, `parked` are [paint, x, z, turn, kind]. */
export function Cars({ car, moving, parked, night }) {
  const root = useRef();
  const sets = useMemo(() => {
    /** The glare of a pair of lamps, seen from in front or behind. */
    const glare = (size, x, side) => mergeGeometries([-0.16, 0.16].map((z) => new PlaneGeometry(size, size).rotateY((side * Math.PI) / 2).translate(x, 0.17, z)));
    const total = moving.length + parked.length;
    const driven = moving.length;
    const dressed = (list) => list.map(([name, geometry]) => [name, geometry, once(`car:${name}`, LOOK[name])]);
    const big = (kind) => bigParts(kind).map(([name, geometry]) => [name, geometry, materialFor(name)]);
    const lying = (w, d, x, y) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, 0);
    const shade = once('car-shade', () => new MeshBasicMaterial({ color: '#000000', map: softSpot(), transparent: true, opacity: 0.72, depthWrite: false }));
    return {
      ...Object.fromEntries([...BODIES, ...OWN].map((kind) => [kind, together(whole(kind).map(([name, geometry]) => (name === 'paintwork' ? ['paint', geometry, once('car:street', streetPaint)] : [name, geometry, materialFor(name)])), 22, !OWN.includes(kind))])),
      ...Object.fromEntries(TIERS.slice(0, 2).map(([tier, , most]) => [tier, together(dressed(car[tier]), Math.min(most, total), true)])),
      speck: together(dressed([['paint', new BoxGeometry(1.06, 0.13, 0.45).translate(0, 0.14, 0)], ['roof', new BoxGeometry(0.4, 0.02, 0.34).translate(-0.05, 0.29, 0)], ['glass', new BoxGeometry(0.56, 0.09, 0.37).translate(-0.05, 0.24, 0)], ['tyre', new BoxGeometry(0.84, 0.08, 0.44).translate(0, 0.04, 0)]]), Math.min(total, 900), true),
      truck: together(big('truck'), driven),
      bus: together(big('bus'), driven),
      shade: together([['shade', lying(1.5, 0.95, 0, 0.02), shade]], Math.min(total, 500)),
      longShade: together([['shade', lying(3.7, 1.15, 0, 0.02), shade]], driven),
      beams: together([['ahead', lying(2.8, 1.05, 1.85, 0.03), beam('#ffe9c4', 0.34)], ['behind', lying(0.9, 0.7, -0.8, 0.03), beam('#ff2a18', 0.3)], ['lamps', glare(0.34, 0.57, 1), beam('#fff3dc', 0.95)], ['brakes', glare(0.24, -0.57, -1), beam('#ff3a20', 0.9)]], driven),
    };
  }, [car, moving, parked]);
  useLayoutEffect(() => {
    const { current } = root;
    const all = Object.values(sets).flatMap(({ meshes }) => meshes);
    current.add(...all);
    current.userData.sets = sets;
    return () => { current.remove(...all); };
  }, [sets]);
  useLayoutEffect(() => {
    ['paint', 'roof'].forEach((name) => { once(`car:${name}`, LOOK[name]).emissiveIntensity = night ? 0.2 : 0; });
    once('car:street', streetPaint).emissiveIntensity = night ? 0.2 : 0;
    once('car:head', LOOK.head).emissiveIntensity = night ? 5 : 0.5;
    once('car:tail', LOOK.tail).emissiveIntensity = night ? 3.4 : 0.25;
  }, [night]);
  useFrame(({ clock, camera }) => {
    const { sets: all } = root.current.userData;
    Object.values(all).forEach((set) => { set.used = 0; });
    const draw = (kind, paint, [x, y, z, turn, climb = 0], driving) => {
      const away = camera.position.distanceTo(place.set(x, y, z));
      if (away > FAR) return;
      matrix.compose(place, turned.setFromEuler(angle.set(0, turn, climb)), one);
      if (all[kind] && away < CLOSE && put(all[kind], paint)) put(all.shade);
      else if (!BIG[kind]) {
        TIERS.some(([tier, reach]) => away < reach && put(all[tier], paint));
        if (away < 62) put(all.shade);
      } else {
        put(all[kind]);
        if (away < 62) put(all.longShade);
      }
      if (night && driving) put(all.beams);
    };
    moving.forEach(({ kind, paint, at }, i) => draw(BIG[kind] ? kind : paint === 'taxi' ? 'Taxi' : BODIES[i % 4], paint, at(clock.elapsedTime), true));
    const { x: cx, z: cz } = camera.position;
    parked.forEach(([paint, x, z, turn, kind]) => { if (Math.abs(x - cx) < PARKED_FAR && Math.abs(z - cz) < PARKED_FAR) draw(kind, paint, [x, 0, z, turn], false); });
    Object.values(all).forEach((set) => {
      set.meshes.forEach((mesh) => { mesh.count = set.used; mesh.visible = set.used > 0; });
      // Only what is in use goes to the graphics card.
      [set.spots, ...(set.tints || [])].forEach((list) => { list.clearUpdateRanges(); list.addUpdateRange(0, set.used * list.itemSize); list.needsUpdate = set.used > 0; });
    });
  });
  return <group ref={root} />;
}

/** Round and round a block with it on the left, slowing the turn into a smooth curve. */
export function lap([x0, x1, z0, z1], speed, start, bend = 1.1) {
  const [w, d] = [x1 - x0 - 2 * bend, z1 - z0 - 2 * bend];
  const arc = (Math.PI / 2) * bend;
  // From the near left corner: along the front, up the right side, back, and down the left.
  const legs = [
    [w, (s) => [x0 + bend + s, z1, 0]], [arc, (s) => { const a = s / bend; return [x1 - bend + Math.sin(a) * bend, z1 - bend + Math.cos(a) * bend, a]; }],
    [d, (s) => [x1, z1 - bend - s, Math.PI / 2]], [arc, (s) => { const a = s / bend; return [x1 - bend + Math.cos(a) * bend, z0 + bend - Math.sin(a) * bend, Math.PI / 2 + a]; }],
    [w, (s) => [x1 - bend - s, z0, Math.PI]], [arc, (s) => { const a = s / bend; return [x0 + bend - Math.sin(a) * bend, z0 + bend - Math.cos(a) * bend, Math.PI + a]; }],
    [d, (s) => [x0, z0 + bend + s, -Math.PI / 2]], [arc, (s) => { const a = s / bend; return [x0 + bend - Math.cos(a) * bend, z1 - bend + Math.sin(a) * bend, -Math.PI / 2 + a]; }],
  ];
  const total = 2 * (w + d) + 4 * arc;
  return (time) => {
    let s = (start * total + time * speed) % total;
    const leg = legs.find(([length]) => { if (s <= length) return true; s -= length; return false; }) || legs[0];
    const [x, z, turn] = leg[1](s);
    return [x, -0.05, z, turn];
  };
}
