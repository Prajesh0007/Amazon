import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, Color, DynamicDrawUsage, Euler, InstancedBufferAttribute, InstancedMesh, Matrix4, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { once, softSpot } from './materials';

/*
 * Every car in the city, moving or parked, is drawn together: one draw for the paint of all of them,
 * one for the glass, and so on. The car itself comes from kit.js.
 */
const PAINT = { taxi: ['#efe4cf', '#c01f1c'], white: ['#f4f5f4', '#f4f5f4'], black: ['#0c0e10', '#0c0e10'], silver: ['#a9b0b4', '#a9b0b4'], gold: ['#a88b55', '#a88b55'], blue: ['#12305c', '#12305c'], red: ['#8f1218', '#8f1218'], grey: ['#3c4246', '#3c4246'] };
const LOOK = {
  paint: () => new MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.6 }),
  roof: () => new MeshPhysicalMaterial({ roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 2.6 }),
  glass: () => new MeshPhysicalMaterial({ color: '#0d1316', roughness: 0.03, metalness: 0.5, clearcoat: 1, envMapIntensity: 3 }),
  trim: () => new MeshStandardMaterial({ color: '#14171a', roughness: 0.55, metalness: 0.3 }),
  rim: () => new MeshStandardMaterial({ color: '#b9bfc3', roughness: 0.28, metalness: 0.95 }),
  tyre: () => new MeshStandardMaterial({ color: '#17191b', roughness: 0.9 }),
  head: () => new MeshStandardMaterial({ color: '#f4f8ff', emissive: '#f4f8ff', emissiveIntensity: 0.5, roughness: 0.2 }),
  tail: () => new MeshStandardMaterial({ color: '#a3100c', emissive: '#ff2418', emissiveIntensity: 0.25, roughness: 0.3 }),
};
const beam = (color, strength) => once(`beam:${color}`, () => new MeshBasicMaterial({ color, map: softSpot(), transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false }));
const [place, turned, one, matrix] = [new Vector3(), new Quaternion(), new Vector3(1, 1, 1), new Matrix4()];
const angle = new Euler();

/** `moving` are { paint, at: (seconds) => [x, z, turn] }, `parked` are [paint, x, z, turn]. */
export function Cars({ parts, moving, parked, night }) {
  const group = useRef();
  const made = useMemo(() => {
    const count = moving.length + parked.length;
    const shared = new InstancedBufferAttribute(new Float32Array(count * 16), 16);
    shared.setUsage(DynamicDrawUsage);
    const names = [...moving.map(({ paint }) => paint), ...parked.map(([paint]) => paint)];
    const meshes = parts.map(([name, geometry]) => {
      const mesh = new InstancedMesh(geometry, once(`car:${name}`, LOOK[name]), count);
      mesh.instanceMatrix = shared;
      mesh.castShadow = false; // They never stop moving, and a soft dark patch below does the same job.
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.layers.set(1); // Too small to be missed in the sea's reflection.
      if (name === 'paint' || name === 'roof') names.forEach((paint, i) => mesh.setColorAt(i, new Color(PAINT[paint][name === 'roof' ? 1 : 0])));
      return mesh;
    });
    const lying = (w, d, x, y) => new PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate(x, y, 0);
    const under = new InstancedMesh(lying(1.5, 0.95, 0, 0.012), once('car-shade', () => new MeshBasicMaterial({ color: '#000000', map: softSpot(), transparent: true, opacity: 0.72, depthWrite: false })), count);
    const ahead = new InstancedMesh(lying(2.6, 1.1, 1.75, 0.02), beam('#ffeccb', 0.42), count);
    const behind = new InstancedMesh(lying(0.8, 0.7, -0.75, 0.02), beam('#ff2a18', 0.22), count);
    [under, ahead, behind].forEach((mesh) => { mesh.instanceMatrix = shared; mesh.frustumCulled = false; });
    ahead.userData.night = behind.userData.night = true;
    parked.forEach(([, x, z, turn], i) => shared.array.set(matrix.compose(place.set(x, 0, z), turned.setFromEuler(angle.set(0, turn, 0)), one).elements, (moving.length + i) * 16));
    return { all: [...meshes, under, ahead, behind], shared };
  }, [parts, moving, parked]);
  useLayoutEffect(() => {
    const { current } = group;
    current.add(...made.all);
    current.userData.shared = made.shared;
    return () => { current.remove(...made.all); };
  }, [made]);
  useLayoutEffect(() => {
    made.all.forEach((mesh) => { if (mesh.userData.night) mesh.visible = night; });
    once('car:head', LOOK.head).emissiveIntensity = night ? 4 : 0.5;
    once('car:tail', LOOK.tail).emissiveIntensity = night ? 2.6 : 0.25;
  }, [made, night]);
  useFrame(({ clock }) => {
    const { shared } = group.current.userData;
    moving.forEach(({ at }, i) => {
      const [x, z, turn] = at(clock.elapsedTime);
      shared.array.set(matrix.compose(place.set(x, -0.05, z), turned.setFromEuler(angle.set(0, turn, 0)), one).elements, i * 16);
    });
    shared.needsUpdate = true;
  });
  return <group ref={group} />;
}

/** Round and round a block with it on the left, as they drive in India, slowing the turn into a smooth curve. */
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
    return leg[1](s);
  };
}
