import { useContext, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Ball, Box, Cyl, Night, PAINT as P, Ring, glow, paint } from './kit';

/** Wheels turn at `speed`. All vehicles face +x. */
function Wheel({ p, r = 0.17, w = 0.13, speed = 0 }) {
  const ref = useRef();
  useFrame((_, dt) => {
    ref.current.rotation.z -= speed * dt;
  });
  return (
    <group position={p}>
      <group ref={ref}>
        <Cyl a={r} h={w} rotation={[Math.PI / 2, 0, 0]} c="#1c2229" />
        <Cyl a={r * 0.52} h={w + 0.02} rotation={[Math.PI / 2, 0, 0]} c={P.steel} n={6} />
      </group>
    </group>
  );
}

const Headlight = ({ p }) => {
  const night = useContext(Night);
  return <Ball r={0.05} p={p} m={night ? glow('#fff1c4', 1.6) : paint(P.cream, 0.3)} />;
};

const CARS = {
  Taxi: { body: '#20262d', roof: P.taxi, l: 1.45, h: 0.34, cabin: [0.78, 0.3], sign: true },
  Mini: { body: P.teal, roof: P.white, l: 1.2, h: 0.34, cabin: [0.74, 0.32] },
  Sedan: { body: P.brick, roof: '#a83420', l: 1.6, h: 0.3, cabin: [0.8, 0.28] },
  Electric: { body: P.white, roof: P.sky, l: 1.5, h: 0.32, cabin: [0.92, 0.32], stripe: '#2f7fd0' },
  SUV: { body: P.ink, roof: '#2d455c', l: 1.6, h: 0.46, cabin: [1.12, 0.36], lift: 0.06, rails: true },
};

export function Car({ kind = 'Taxi', speed = 0, k = 1, ...rest }) {
  const { body, roof, l, h, cabin, lift = 0, sign, stripe, rails } = CARS[kind];
  const base = 0.14 + lift;
  const top = base + h;
  return (
    <group scale={k} {...rest}>
      <Box s={[l, h, 0.72]} p={[0, base + h / 2, 0]} c={body} r={0.1} />
      <Box s={[cabin[0], cabin[1], 0.62]} p={[-0.06, top + cabin[1] / 2 - 0.03, 0]} m={paint('#9fc7d4', 0.2)} r={0.09} />
      <Box s={[cabin[0] - 0.06, 0.07, 0.64]} p={[-0.06, top + cabin[1] - 0.03, 0]} c={roof} r={0.03} />
      <Box s={[0.05, cabin[1], 0.64]} p={[-0.06, top + cabin[1] / 2 - 0.04, 0]} c={roof} r={0.01} />
      {sign && <Box s={[0.24, 0.1, 0.12]} p={[-0.06, top + cabin[1] + 0.05, 0]} c={P.white} r={0.02} />}
      {stripe && <Box s={[l * 0.9, 0.05, 0.735]} p={[0, base + h * 0.55, 0]} c={stripe} r={0.01} />}
      {rails && [-0.25, 0.25].map((z) => <Box key={z} s={[cabin[0] - 0.1, 0.04, 0.04]} p={[-0.06, top + cabin[1] + 0.05, z]} c={P.steel} r={0.01} />)}
      <Box s={[0.06, 0.08, 0.6]} p={[l / 2, base + 0.06, 0]} c={P.steel} r={0.02} />
      <Headlight p={[l / 2 - 0.01, base + h * 0.62, 0.24]} />
      <Headlight p={[l / 2 - 0.01, base + h * 0.62, -0.24]} />
      <Box s={[0.03, 0.08, 0.5]} p={[-l / 2, base + h * 0.62, 0]} c={P.tomato} r={0.01} />
      {[-1, 1].flatMap((x) => [-1, 1].map((z) => <Wheel key={`${x}${z}`} p={[x * l * 0.31, 0.17, z * 0.33]} speed={speed} />))}
    </group>
  );
}

function Auto({ speed, k = 1, ...rest }) {
  return (
    <group scale={k} {...rest}>
      <Box s={[1.15, 0.3, 0.78]} p={[-0.08, 0.32, 0]} c={P.taxi} r={0.08} />
      <Box s={[0.34, 0.34, 0.5]} p={[0.55, 0.36, 0]} rotation={[0, 0, -0.25]} c={P.taxi} r={0.1} />
      <Box s={[0.05, 0.5, 0.66]} p={[0.5, 0.72, 0]} rotation={[0, 0, 0.3]} m={paint('#9fc7d4', 0.2)} r={0.02} />
      <Box s={[0.42, 0.52, 0.76]} p={[-0.44, 0.7, 0]} c={P.darkleaf} r={0.06} />
      <Box s={[1.12, 0.12, 0.82]} p={[-0.1, 1.02, 0]} c={P.darkleaf} r={0.05} />
      <Box s={[0.34, 0.14, 0.64]} p={[-0.1, 0.54, 0]} c={P.ink} r={0.04} />
      {[-0.36, 0.36].map((z) => <Cyl key={z} a={0.02} h={0.56} p={[0.34, 0.76, z]} c={P.ink} n={8} />)}
      <Headlight p={[0.72, 0.4, 0]} />
      <Wheel p={[0.52, 0.16, 0]} r={0.16} speed={speed} />
      <Wheel p={[-0.42, 0.16, 0.36]} r={0.16} speed={speed} />
      <Wheel p={[-0.42, 0.16, -0.36]} r={0.16} speed={speed} />
    </group>
  );
}

function BikeWheel({ p, speed }) {
  const ref = useRef();
  useFrame((_, dt) => {
    ref.current.rotation.z -= speed * dt;
  });
  return (
    <group position={p}>
      <group ref={ref}>
        <Ring r={0.24} t={0.06} c="#1c2229" />
        {[0, 1, 2].map((i) => <Box key={i} s={[0.44, 0.025, 0.03]} rotation={[0, 0, (i * Math.PI) / 3]} c={P.steel} r={0.01} />)}
      </group>
    </group>
  );
}

function Bike({ speed, k = 1, ...rest }) {
  return (
    <group scale={k} {...rest}>
      <BikeWheel p={[0.55, 0.3, 0]} speed={speed} />
      <BikeWheel p={[-0.55, 0.3, 0]} speed={speed} />
      <Box s={[0.42, 0.28, 0.24]} p={[0, 0.38, 0]} m={paint(P.steel, 0.4, 0.4)} r={0.06} />
      <Box s={[0.46, 0.24, 0.26]} p={[0.14, 0.68, 0]} rotation={[0, 0, 0.12]} c={P.brick} r={0.1} />
      <Box s={[0.6, 0.1, 0.24]} p={[-0.32, 0.68, 0]} rotation={[0, 0, -0.08]} c={P.ink} r={0.04} />
      <Box s={[0.36, 0.05, 0.18]} p={[-0.6, 0.6, 0]} rotation={[0, 0, -0.2]} c={P.brick} r={0.02} />
      {[-0.07, 0.07].map((z) => <Cyl key={z} a={0.025} h={0.66} p={[0.47, 0.6, z]} rotation={[0, 0, 0.28]} m={paint(P.steel, 0.4, 0.4)} n={8} />)}
      <Cyl a={0.022} h={0.62} p={[0.37, 0.92, 0]} rotation={[Math.PI / 2, 0, 0]} c={P.ink} n={8} />
      <Headlight p={[0.5, 0.8, 0]} />
      <Cyl a={0.04} h={0.6} p={[-0.32, 0.26, 0.16]} rotation={[0, 0, 1.45]} m={paint(P.steel, 0.3, 0.6)} n={12} />
    </group>
  );
}

export function Vehicle({ kind, ...rest }) {
  if (kind === 'Bike') return <Bike {...rest} />;
  if (kind === 'Auto') return <Auto {...rest} />;
  return <Car kind={CARS[kind] ? kind : 'Taxi'} {...rest} />;
}
