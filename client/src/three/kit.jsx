import { createContext, useContext } from 'react';
import { CylinderGeometry, MeshStandardMaterial, SphereGeometry, TorusGeometry } from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Painted wooden blocks. Shapes and paints are made once and shared, so the whole town uses a
 * few dozen geometries and materials instead of hundreds, and nothing is downloaded.
 */
const cache = new Map();
const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

export const PAINT = {
  teal: '#17858d', taxi: '#ffbf1f', brick: '#d8492f', cream: '#fff3d9', white: '#fbfdfe', ink: '#1a2c3f', leaf: '#5aa24b', darkleaf: '#3f7d3a',
  sea: '#4fb3c4', road: '#41566a', sand: '#f0dcae', kraft: '#d2a067', tape: '#f3e2c0', wood: '#a86c3d', plum: '#8f4f8d', rose: '#f39c8f', sky: '#a8d8e6',
  steel: '#b9c8d2', orange: '#f0882c', bun: '#e09a45', meat: '#6d3a22', tomato: '#e0412c', cheese: '#ffc93c', board: '#dfe9ec',
};

export const paint = (color, rough = 0.62, metal = 0) => once(`p${color}${rough}${metal}`, () => new MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
export const glow = (color, strength = 1) => once(`g${color}${strength}`, () => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: strength, roughness: 0.5 }));

const boxShape = (s, r) => once(`b${s.join()}${r}`, () => new RoundedBoxGeometry(s[0], s[1], s[2], 3, Math.min(r, ...s.map((n) => n / 2 - 0.001))));
const cylShape = (a, b, h, n, open) => once(`c${a},${b},${h},${n},${open}`, () => new CylinderGeometry(a, b, h, n, 1, open));
const ballShape = (r, half) => once(`s${r}${half}`, () => new SphereGeometry(r, 28, half ? 14 : 20, 0, Math.PI * 2, 0, half ? Math.PI / 2 : Math.PI));
const ringShape = (r, t, arc) => once(`t${r},${t},${arc}`, () => new TorusGeometry(r, t, 12, 36, arc));

const material = (c, m) => m || paint(c);

export const Box = ({ s, p, c, m, r = 0.05, ...rest }) => <mesh geometry={boxShape(s, r)} material={material(c, m)} position={p} castShadow receiveShadow {...rest} />;
export const Cyl = ({ a, b = a, h, p, c, m, n = 28, ...rest }) => <mesh geometry={cylShape(a, b, h, n, false)} material={material(c, m)} position={p} castShadow receiveShadow {...rest} />;
export const Ball = ({ r, p, c, m, half = false, ...rest }) => <mesh geometry={ballShape(r, half)} material={material(c, m)} position={p} castShadow receiveShadow {...rest} />;
export const Ring = ({ r, t, p, c, m, arc = Math.PI * 2, ...rest }) => <mesh geometry={ringShape(r, t, arc)} material={material(c, m)} position={p} castShadow receiveShadow {...rest} />;

export const Night = createContext(false);

/** Window glass: pale by day, lit from inside at night. */
export function Pane({ s, p, ...rest }) {
  const night = useContext(Night);
  return <Box s={s} p={p} r={0.025} m={night ? glow('#ffd37a', 0.9) : paint('#bfe3ec', 0.25)} {...rest} />;
}

export function Lamp({ p }) {
  const night = useContext(Night);
  return (
    <group position={p}>
      <Cyl a={0.025} h={0.7} p={[0, 0.35, 0]} c={PAINT.ink} n={10} />
      <Ball r={0.075} p={[0, 0.74, 0]} m={night ? glow('#ffe2a0', 1.4) : paint(PAINT.white)} />
    </group>
  );
}

export const Tree = ({ p, k = 1 }) => (
  <group position={p} scale={k}>
    <Cyl a={0.05} b={0.07} h={0.4} p={[0, 0.2, 0]} c={PAINT.wood} n={10} />
    <Ball r={0.27} p={[0, 0.58, 0]} c={PAINT.leaf} />
    <Ball r={0.19} p={[0.13, 0.78, 0.05]} c={PAINT.leaf} />
  </group>
);

export const Palm = ({ p, k = 1 }) => (
  <group position={p} scale={k}>
    <Cyl a={0.045} b={0.075} h={1.1} p={[0, 0.55, 0]} rotation={[0, 0, -0.08]} c={PAINT.wood} n={10} />
    {[0, 1, 2, 3, 4, 5].map((i) => (
      <group key={i} position={[0.05, 1.1, 0]} rotation={[0, (i * Math.PI) / 3, 0]}>
        <Box s={[0.5, 0.035, 0.14]} p={[0.24, -0.04, 0]} r={0.02} rotation={[0, 0, -0.42]} c={i % 2 ? PAINT.leaf : PAINT.darkleaf} />
      </group>
    ))}
  </group>
);

/** Striped shop awning, sloping towards the street. */
export const Awning = ({ p, width, colors, depth = 0.5 }) => {
  const count = Math.round(width / 0.22);
  const each = width / count;
  return (
    <group position={p} rotation={[0.42, 0, 0]}>
      {Array.from({ length: count }, (_, i) => (
        <Box key={i} s={[each, 0.06, depth]} p={[-width / 2 + each * (i + 0.5), 0, depth / 2]} r={0.02} c={colors[i % 2]} />
      ))}
    </group>
  );
};
