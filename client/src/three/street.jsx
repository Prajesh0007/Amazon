import { useContext, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { AdditiveBlending, BufferGeometry, Color, Float32BufferAttribute, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry } from 'three';
import { Model, Night, flat } from './Model';
import { TILE, materialFor, once, ripples, softSpot } from './materials';

/** Clumps of leaves facing every way. They are lit as one round crown, which is how a tree reads from afar. */
function crown(b, [cx, cy, cz], [rx, ry, rz], count, size) {
  const tones = [['#44662e', []], ['#557a36', []], ['#6a9143', []]];
  for (let i = 0; i < count; i += 1) {
    const [u, v] = [b.random() * 2 - 1, b.random() * Math.PI * 2];
    const flatness = Math.sqrt(1 - u * u);
    const depth = 0.62 + 0.38 * Math.sqrt(b.random());
    const out = [flatness * Math.cos(v), u, flatness * Math.sin(v)];
    const at = [cx + out[0] * rx * depth, cy + out[1] * ry * depth, cz + out[2] * rz * depth];
    const tone = Math.min(2, Math.max(0, Math.floor((out[1] * 0.5 + 0.5) * 2.2 + b.random() * 0.9)));
    tones[tone][1].push({ at, out, turn: [b.random() * 6.3, b.random() * 6.3], size: size * (0.75 + b.random() * 0.5) });
  }
  tones.forEach(([color, leaves]) => {
    if (!leaves.length) return;
    const [positions, normals, uvs] = [[], [], []];
    leaves.forEach(({ at, out, turn: [a, c], size: s }) => {
      const right = [Math.cos(a) * Math.cos(c), Math.sin(c), -Math.sin(a) * Math.cos(c)];
      const up = [-Math.cos(a) * Math.sin(c), Math.cos(c), Math.sin(a) * Math.sin(c)];
      const corner = (x, y) => at.map((value, i) => value + (right[i] * x + up[i] * y) * s * 0.5);
      [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => {
        positions.push(...corner(x, y));
        normals.push(out[0], out[1] * 0.8 + 0.45, out[2]);
        uvs.push((x + 1) / 2, (y + 1) / 2);
      });
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
    b.add('leaves', geometry, undefined, color);
  });
}

export function tree(b) {
  b.tube('bark', [[0, 0, 0], [0.012, 0.2, 0.005], [-0.006, 0.42, 0]], 0.024, '#6f5d49', { n: 10, sides: 9 });
  [[0.13, 0.62, 0.05], [-0.13, 0.6, 0.06], [0.02, 0.66, -0.13]].forEach((tip) => b.tube('bark', [[0, 0.36, 0], [tip[0] * 0.5, 0.48, tip[2] * 0.5], tip], 0.012, '#6f5d49', { n: 6, sides: 6 }));
  crown(b, [0, 0.7, 0], [0.3, 0.24, 0.29], 210, 0.17);
  // The square of soil around the trunk.
  b.box('matte', [0.2, 0.012, 0.2], [0, 0.002, 0], '#4c3c2d');
  [-1, 1].forEach((s) => {
    b.box('concrete', [0.22, 0.018, 0.014], [0, 0.005, s * 0.104], '#b9b7b1');
    b.box('concrete', [0.014, 0.018, 0.22], [s * 0.104, 0.005, 0], '#b9b7b1');
  });
}
export const Tree = ({ at, k = 1, turn = 0 }) => <Model id="tree" make={tree} position={at} scale={k} rotation={[0, turn, 0]} />;

export function lampPost(b) {
  b.cyl('frame', 0.028, 0.05, [0, 0.025, 0], '#2d3236', { top: 0.02, n: 14 });
  b.cyl('frame', 0.013, 1.02, [0, 0.52, 0], '#2d3236', { top: 0.009, n: 12 });
  b.tube('frame', [[0, 1.0, 0], [0, 1.06, 0.03], [0, 1.075, 0.12], [0, 1.07, 0.2]], 0.008, '#2d3236', { n: 16 });
  b.box('frame', [0.055, 0.014, 0.13], [0, 1.072, 0.24], '#2d3236', { r: 0.005 });
  b.box('lamp', [0.042, 0.005, 0.1], [0, 1.063, 0.24], '#fff3dc');
}

/** Warm light on the ground, only at night. */
export function LightPool({ at, size, strength = 0.5, color = '#ffc878' }) {
  const night = useContext(Night);
  if (!night) return null;
  return (
    <mesh
      geometry={flat(1, 1)}
      material={once(`pool:${color}${strength}`, () => new MeshBasicMaterial({ color, map: softSpot(), transparent: true, opacity: strength, blending: AdditiveBlending, depthWrite: false }))}
      position={at}
      rotation={[-Math.PI / 2, 0, 0]}
      scale={[size[0], size[1], 1]}
    />
  );
}

export const LampPost = ({ at, turn = 0 }) => (
  <group position={at} rotation={[0, turn, 0]}>
    <Model id="lamp-post" make={lampPost} />
    <LightPool at={[0, 0.012, 0.24]} size={[1.7, 1.7]} strength={0.42} />
  </group>
);

export function Sea({ at, size }) {
  const night = useContext(Night);
  const surface = useRef();
  const material = useMemo(() => {
    const waves = ripples().clone();
    waves.repeat.set(size[0] / 3.2, size[1] / 3.2);
    return new MeshPhysicalMaterial({ color: night ? '#0c2436' : '#2c6f86', roughness: 0.14, metalness: 0.1, normalMap: waves, normalScale: { x: 0.35, y: 0.35 }, envMapIntensity: 1.1 });
  }, [night, size]);
  useFrame((_, dt) => {
    const { offset } = surface.current.material.normalMap;
    offset.x += dt * 0.006;
    offset.y += dt * 0.011;
  });
  return <mesh ref={surface} geometry={flat(...size)} material={material} position={at} rotation={[-Math.PI / 2, 0, 0]} receiveShadow />;
}

/**
 * Ground for a close-up: pavement up to a kerb, then road. It fades out towards the edge, so
 * the outlet stands on the page instead of on a tray.
 */
export function Forecourt({ kerb = 1.18, reach = 3.1, ground }) {
  const meshes = useMemo(() => (ground ? [[ground, -reach * 1.2, reach * 1.5, 0, ground === 'water' ? '#4f8f98' : '#ffffff']] : [
    ['pavers', -reach * 1.2, kerb - 0.05, 0, '#d9d4ca'],
    ['concrete', kerb - 0.05, kerb, 0, '#c4c1ba'],
    ['asphalt', kerb, reach * 1.5, -0.035, '#ffffff'],
  ]).map(([name, z0, z1, y, tint]) => {
    const geometry = new PlaneGeometry(reach * 2.6, z1 - z0, 52, name === 'concrete' ? 1 : 36).rotateX(-Math.PI / 2).translate(0, y, (z0 + z1) / 2);
    const { position, uv } = geometry.attributes;
    const { r, g, b } = new Color(tint);
    const colors = [];
    for (let i = 0; i < position.count; i += 1) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      const far = Math.hypot(x / 1.18, z - 0.1) / reach;
      const fade = Math.min(1, Math.max(0, (1 - far) / 0.42));
      colors.push(r, g, b, fade * fade * (3 - 2 * fade));
      uv.setXY(i, x / TILE[name][0], z / TILE[name][1]);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
    const { map, bumpMap, bumpScale = 1, roughness, normalMap = null, normalScale = { x: 1, y: 1 } } = materialFor(name);
    return [name, geometry, new MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, normalMap, normalScale, vertexColors: true, transparent: true, depthWrite: false })];
  }), [kerb, reach, ground]);
  return meshes.map(([name, geometry, material], i) => <mesh key={name} geometry={geometry} material={material} receiveShadow renderOrder={-3 + i * 0.1} />);
}

/** Road sliding past under a vehicle. */
export function MovingRoad({ speed, width = 1.5, reach = 2 }) {
  const dashes = useRef();
  const surface = useRef();
  const road = useMemo(() => {
    const geometry = new PlaneGeometry(reach * 2, width, 60, 24).rotateX(-Math.PI / 2);
    const { position, uv } = geometry.attributes;
    const colors = [];
    for (let i = 0; i < position.count; i += 1) {
      const [x, z] = [position.getX(i), position.getZ(i)];
      const far = Math.max(Math.abs(x) / reach, 0) ** 2 + Math.max(0, Math.abs(z) / (width / 2)) ** 4 * 0.75;
      const fade = Math.min(1, Math.max(0, (1 - far) / 0.55));
      colors.push(1, 1, 1, fade * fade * (3 - 2 * fade));
      uv.setXY(i, x / TILE.asphalt[0], z / TILE.asphalt[1]);
    }
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 4));
    const source = materialFor('asphalt');
    const map = source.map.clone();
    const bumpMap = source.bumpMap.clone();
    return [geometry, new MeshStandardMaterial({ map, bumpMap, bumpScale: source.bumpScale, roughness: 0.92, vertexColors: true, transparent: true, depthWrite: false })];
  }, [width, reach]);
  useFrame((_, delta) => {
    const step = Math.min(delta, 0.1) * speed;
    const { map, bumpMap } = surface.current.material;
    map.offset.x = (map.offset.x + step / TILE.asphalt[0]) % 1;
    bumpMap.offset.x = map.offset.x;
    dashes.current.children.forEach((dash) => {
      dash.position.x -= step;
      if (dash.position.x < -1.5) dash.position.x += 3;
      const near = Math.max(0, 1 - (Math.abs(dash.position.x) / 1.45) ** 2);
      dash.scale.set(0.24 * Math.min(1, near * 2.4), 1, 0.022 * Math.min(1, near * 2.4));
    });
  });
  return (
    <>
      <mesh ref={surface} geometry={road[0]} material={road[1]} receiveShadow renderOrder={-3} />
      <group ref={dashes}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <mesh key={i} position={[-1.5 + i * 0.5, 0.002, 0.42]} receiveShadow renderOrder={-2} geometry={once('dash', () => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2))} material={once('dash-paint', () => new MeshStandardMaterial({ color: '#f1f1ec', roughness: 0.8 }))} />
        ))}
      </group>
    </>
  );
}
