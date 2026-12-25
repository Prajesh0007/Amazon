import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, CatmullRomCurve3, Float32BufferAttribute, NormalBlending, ShaderMaterial, Vector3 } from 'three';
import { once } from './materials';

/*
 * The motorway behind the landmarks, with a flyover and a loop. By day small cars run along it. After dark
 * all of it glows under sodium lamps and the cars become long streaks of white and red.
 */
const WAYS = {
  main: { wide: 5.6, lanes: 10, points: [[190, -0.03, -8], [95, -0.03, -18], [48, -0.03, -27], [12, -0.03, -30.5], [-24, -0.03, -30], [-62, -0.03, -25], [-120, -0.03, -24], [-200, -0.03, -40]] },
  over: { wide: 3.2, lanes: 6, points: [[150, -0.02, -34], [84, 0.3, -30], [58, 1.5, -33], [40, 1.9, -44], [33, 1.7, -62], [31, 0.6, -92], [34, -0.02, -150]] },
  west: { wide: 2.8, lanes: 4, points: [[-160, -0.02, -14], [-84, 0.4, -24], [-58, 1.5, -34], [-46, 1.7, -50], [-44, 0.8, -80], [-50, -0.02, -150]] },
  loop: { wide: 1.7, lanes: 2, points: [[62, -0.01, -23.5], [53, 0.1, -20.5], [46.5, 0.3, -14.5], [51, 0.6, -8.5], [58.5, 0.9, -11], [59, 1.2, -20], [54, 1.5, -31], [47, 1.85, -38]] },
};
const curveOf = (name) => once(`way:${name}`, () => new CatmullRomCurve3(WAYS[name].points.map((point) => new Vector3(...point)), false, 'catmullrom', 0.5));
const steps = (name) => Math.round(curveOf(name).getLength() / 1.6);

/** A strip along the curve. Across it v goes from 0 to 1, along it u counts real distance. */
function ribbon(name, wide, lift) {
  const curve = curveOf(name);
  const count = steps(name);
  const long = curve.getLength();
  const [positions, normals, uvs, index] = [[], [], [], []];
  for (let i = 0; i <= count; i += 1) {
    const at = curve.getPointAt(i / count);
    const way = curve.getTangentAt(i / count);
    const length = Math.hypot(way.x, way.z);
    const [sx, sz] = [-way.z / length, way.x / length];
    [-1, 1].forEach((side) => {
      positions.push(at.x + (sx * side * wide) / 2, at.y + lift, at.z + (sz * side * wide) / 2);
      normals.push(0, 1, 0);
      uvs.push((i / count) * long, (side + 1) / 2);
    });
    if (i < count) { const n = i * 2; index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2); }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Road, kerbs, lane lines, and the pillars under whatever leaves the ground. */
export function motorway(b) {
  Object.entries(WAYS).forEach(([name, { wide }], n) => {
    const curve = curveOf(name);
    const count = steps(name);
    b.add('concrete', ribbon(name, wide + 0.34, -0.012 + n * 0.002), undefined, '#c9c4b8');
    b.add('road', ribbon(name, wide, 0.004 + n * 0.002), undefined, '#ffffff');
    const edge = (side) => Array.from({ length: Math.ceil(count / 2) + 1 }, (_, i) => {
      const t = Math.min(1, (i * 2) / count);
      const [at, way] = [curve.getPointAt(t), curve.getTangentAt(t)];
      const length = Math.hypot(way.x, way.z);
      return [at.x - (way.z / length) * side * (wide / 2 + 0.1), at.y + 0.1, at.z + (way.x / length) * side * (wide / 2 + 0.1)];
    });
    [-1, 1].forEach((side) => b.tube('concrete', edge(side), 0.07, '#d9d5cb', { n: count, sides: 4 }));
    if (name === 'main') b.tube('concrete', edge(0).map(([x, y, z]) => [x, y, z]), 0.07, '#d9d5cb', { n: count, sides: 4 });
    for (let i = 0; i <= count; i += 4) {
      const at = curve.getPointAt(i / count);
      if (at.y > 0.45) {
        b.cyl('concrete', 0.2, at.y, [at.x, at.y / 2 - 0.03, at.z], '#bdb8ac', { n: 12 });
        b.box('concrete', [wide * 0.7, 0.12, 0.3], [at.x, at.y - 0.09, at.z], '#bdb8ac');
      }
    }
  });
}

/** Lamps in the middle of every road: [x, z, turn, size, height]. */
export const roadLamps = () => once('road-lamps', () => Object.keys(WAYS).flatMap((name) => {
  const curve = curveOf(name);
  const count = Math.round(curve.getLength() / 5);
  return Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count;
    const [at, way] = [curve.getPointAt(t), curve.getTangentAt(t)];
    return [at.x, at.z, Math.atan2(way.x, way.z) + Math.PI / 2, 1.5, at.y];
  }).filter(([x, z]) => Math.abs(x) < 100 && z > -110);
}));

const traffic = (lanes, night, fog) => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: night ? AdditiveBlending : NormalBlending,
  uniforms: { time: { value: 0 }, lanes: { value: lanes }, night: { value: night ? 1 : 0 }, near: { value: fog[0] }, far: { value: fog[1] } },
  vertexShader: 'varying vec2 at; varying float away; void main() { at = uv; vec4 seen = modelViewMatrix * vec4(position, 1.0); away = -seen.z; gl_Position = projectionMatrix * seen; }',
  fragmentShader: `
    varying vec2 at;
    varying float away;
    uniform float time, lanes, night, near, far;
    float hash(float n) { return fract(sin(n * 78.233) * 43758.5453); }
    void main() {
      float lane = floor(at.y * lanes), across = fract(at.y * lanes) - 0.5;
      float forward = step(lanes * 0.5, lane + 0.5) * 2.0 - 1.0;
      float gap = 7.0 + hash(lane) * 5.0;
      float run = at.x / gap - forward * time * (0.42 + hash(lane + 9.0) * 0.16) + hash(lane + 3.0) * 7.0;
      float here = fract(run), which = floor(run);
      float there = step(0.24, hash(which + lane * 31.0));
      float behind = forward > 0.0 ? 1.0 - here : here; // 0 at the nose of the car, growing towards its tail.
      vec4 color;
      if (night > 0.5) {
        float trail = exp(-behind * 3.2) * there + 0.13;
        float line = exp(-across * across * 46.0);
        vec3 tone = forward > 0.0 ? vec3(1.0, 0.13, 0.05) : vec3(1.0, 0.86, 0.6);
        vec3 lamps = vec3(1.0, 0.44, 0.11) * (0.62 + 0.2 * sin(at.x * 1.256)) * smoothstep(0.0, 0.1, at.y) * smoothstep(1.0, 0.9, at.y);
        color = vec4(tone * trail * line * 2.6 + lamps, 1.0) * smoothstep(far, near, away);
      } else {
        float car = step(behind * gap, 1.0) * step(abs(across), 0.3) * there;
        float glass = step(0.3, behind * gap) * step(behind * gap, 0.72) * step(abs(across), 0.24);
        float shade = hash(which * 3.0 + lane);
        vec3 paint = shade < 0.45 ? vec3(0.86) : shade < 0.65 ? vec3(0.1, 0.11, 0.12) : shade < 0.8 ? vec3(0.45, 0.48, 0.5) : shade < 0.9 ? vec3(0.45, 0.05, 0.05) : vec3(0.08, 0.16, 0.32);
        float dash = step(0.46, abs(across)) * step(fract(at.x * 0.5), 0.45) * 0.55;
        color = vec4(mix(mix(vec3(0.9), paint, car), vec3(0.03), glass * car), max(car, dash) * smoothstep(far, near, away));
      }
      gl_FragColor = color;
    }`,
});

export function Motorists({ night }) {
  const group = useRef();
  const strips = useMemo(() => Object.entries(WAYS).map(([name, { wide, lanes }]) => [name, ribbon(name, wide * 0.96, 0.03), traffic(lanes, night, night ? [60, 210] : [40, 120])]), [night]);
  useFrame((_, dt) => { group.current.children.forEach((strip) => { strip.material.uniforms.time.value += Math.min(dt, 0.1); }); });
  return <group ref={group}>{strips.map(([name, geometry, material]) => <mesh key={name} geometry={geometry} material={material} renderOrder={1} />)}</group>;
}

/** Whether a spot lies on the motorway, so that nothing is built there. */
export const onRoad = (x, z, room = 3.4) => Object.keys(WAYS).some((name) => once(`dots:${name}`, () => curveOf(name).getSpacedPoints(120)).some((dot) => Math.hypot(dot.x - x, dot.z - z) < room + WAYS[name].wide / 2));
