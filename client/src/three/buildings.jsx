import { useContext, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Awning, Ball, Box, Cyl, Night, PAINT as P, Palm, Pane, Ring, glow, paint } from './kit';
import { Car } from './vehicles';

const ease = (from, to, dt, speed = 6) => from + (to - from) * (1 - Math.exp(-speed * dt));

export function Parcel({ k = 1, open = 0, ...rest }) {
  const tilt = open * 2.1;
  return (
    <group scale={k} {...rest}>
      <Box s={[1, 0.72, 0.8]} p={[0, 0.36, 0]} c={P.kraft} r={0.03} />
      {open > 0 && <Box s={[0.9, 0.02, 0.7]} p={[0, 0.722, 0]} c="#8a6238" r={0.01} />}
      {[-1, 1].map((side) => (
        <group key={side} position={[0, 0.73, side * 0.4]} rotation={[side * tilt, 0, 0]}>
          <Box s={[1, 0.03, 0.4]} p={[0, 0, -side * 0.2]} c={P.kraft} r={0.01} />
        </group>
      ))}
      {!open && <Box s={[1.01, 0.02, 0.15]} p={[0, 0.752, 0]} c={P.tape} r={0.01} />}
      <Box s={[0.02, 0.2, 0.15]} p={[0.505, 0.64, 0]} c={P.tape} r={0.01} />
      <Box s={[0.3, 0.2, 0.02]} p={[-0.24, 0.3, 0.405]} c={P.white} r={0.01} />
    </group>
  );
}

function Shop() {
  return (
    <>
      <Box s={[1.9, 1.15, 1.4]} p={[0, 0.575, 0]} c={P.teal} r={0.08} />
      <Box s={[2, 0.12, 1.5]} p={[0, 1.2, 0]} c={P.white} />
      <Pane s={[0.62, 0.52, 0.05]} p={[-0.5, 0.5, 0.7]} />
      <Pane s={[0.62, 0.52, 0.05]} p={[0.5, 0.5, 0.7]} />
      <Box s={[0.3, 0.72, 0.06]} p={[0, 0.36, 0.71]} c={P.ink} />
      <Awning p={[0, 1.02, 0.68]} width={1.76} colors={[P.taxi, P.white]} />
      <Parcel p={[0, 0, 0]} position={[-0.22, 1.26, -0.05]} rotation={[0, 0.3, 0]} k={0.95} />
      <Parcel position={[0.62, 1.26, 0.25]} rotation={[0, -0.35, 0]} k={0.46} />
      <Parcel position={[-0.15, 1.97, -0.05]} rotation={[0, -0.25, 0]} k={0.5} />
    </>
  );
}

/** The layers pull apart when you point at it. */
export function Burger({ k = 1, spread = 0, ...rest }) {
  const layers = useRef([]);
  const at = useRef(0);
  useFrame((_, dt) => {
    at.current = ease(at.current, spread, dt);
    layers.current.forEach((layer, i) => {
      if (layer) layer.position.y = i * at.current * 0.16;
    });
  });
  const keep = (i) => (node) => {
    layers.current[i] = node;
  };
  const seeds = [[0, 0.41, 0.14], [0.2, 0.36, 0.16], [-0.2, 0.37, 0.12], [0.08, 0.39, -0.2], [-0.26, 0.33, -0.12], [0.3, 0.32, -0.08], [-0.08, 0.36, 0.28]];
  return (
    <group scale={k} {...rest}>
      <group ref={keep(0)}><Cyl a={0.62} b={0.56} h={0.2} p={[0, 0.1, 0]} c={P.bun} /></group>
      <group ref={keep(1)}><Cyl a={0.65} h={0.15} p={[0, 0.28, 0]} c={P.meat} /></group>
      <group ref={keep(2)}><Box s={[0.98, 0.04, 0.98]} p={[0, 0.375, 0]} rotation={[0, 0.6, 0]} c={P.cheese} r={0.015} /></group>
      <group ref={keep(3)}>{[0, 1, 2].map((i) => <Cyl key={i} a={0.24} h={0.07} p={[Math.cos(i * 2.1) * 0.28, 0.43, Math.sin(i * 2.1) * 0.28]} c={P.tomato} n={20} />)}</group>
      <group ref={keep(4)}>
        <Cyl a={0.67} b={0.62} h={0.06} p={[0, 0.49, 0]} c={P.leaf} n={14} />
        <Ring r={0.62} t={0.05} p={[0, 0.49, 0]} rotation={[Math.PI / 2, 0, 0]} c={P.leaf} />
      </group>
      <group ref={keep(5)}>
        <Ball half r={0.63} p={[0, 0.53, 0]} scale={[1, 0.68, 1]} c={P.bun} />
        {seeds.map(([x, y, z]) => <Ball key={`${x}${z}`} r={0.035} p={[x, 0.53 + y, z]} scale={[1, 0.6, 1.5]} c={P.cream} />)}
      </group>
    </group>
  );
}

function FoodStall({ active }) {
  return (
    <>
      <Box s={[1.8, 0.95, 1.25]} p={[0, 0.475, 0]} c={P.cream} r={0.08} />
      <Pane s={[1.1, 0.42, 0.05]} p={[0.1, 0.62, 0.62]} />
      <Box s={[1.35, 0.07, 0.28]} p={[0.1, 0.36, 0.72]} c={P.wood} />
      <Awning p={[0, 0.94, 0.58]} width={1.8} colors={[P.brick, P.white]} />
      <Box s={[1.9, 0.1, 1.35]} p={[0, 1, 0]} c={P.brick} />
      <Burger position={[0, 1.05, 0]} k={1.05} spread={active ? 1 : 0} />
      {[-0.75, 0.75].map((x) => (
        <group key={x} position={[x, 0, 1.15]}>
          <Cyl a={0.16} h={0.05} p={[0, 0.3, 0]} c={P.brick} n={18} />
          <Cyl a={0.03} h={0.3} p={[0, 0.15, 0]} c={P.ink} n={8} />
        </group>
      ))}
    </>
  );
}

const Crate = ({ p, fruit, size = 0.095 }) => (
  <group position={p} rotation={[0.28, 0, 0]}>
    <Box s={[0.52, 0.2, 0.42]} p={[0, 0, 0]} c={P.wood} r={0.02} />
    {[-0.16, 0, 0.16].flatMap((x) => [-0.1, 0.09].map((z) => <Ball key={`${x}${z}`} r={size} p={[x, 0.13, z]} c={fruit} />))}
  </group>
);

function Market() {
  return (
    <>
      <Box s={[2, 0.1, 1.5]} p={[0, 0.05, 0]} c={P.sand} />
      {[[-0.92, -0.62], [0.92, -0.62], [-0.92, 0.58], [0.92, 0.58]].map(([x, z]) => <Cyl key={`${x}${z}`} a={0.045} h={1.5} p={[x, 0.8, z]} c={P.white} n={12} />)}
      <Box s={[2, 0.95, 0.08]} p={[0, 0.6, -0.62]} c={P.leaf} />
      <Box s={[1.8, 0.42, 0.55]} p={[0, 0.3, 0.02]} c={P.wood} r={0.03} />
      <Box s={[1.8, 0.24, 0.4]} p={[0, 0.2, 0.42]} c="#8f5a31" r={0.03} />
      <Crate p={[-0.58, 0.64, 0.02]} fruit={P.orange} />
      <Crate p={[0, 0.64, 0.02]} fruit={P.tomato} />
      <Crate p={[0.58, 0.64, 0.02]} fruit="#f7c531" />
      <Crate p={[-0.58, 0.42, 0.45]} fruit={P.leaf} />
      <Crate p={[0, 0.42, 0.45]} fruit="#7f3f8c" size={0.075} />
      <Crate p={[0.58, 0.42, 0.45]} fruit="#c7d94c" />
      <group position={[0, 1.55, -0.72]}><Awning p={[0, 0.12, 0]} width={2.2} depth={1.66} colors={[P.leaf, P.white]} /></group>
    </>
  );
}

function Capsule({ active, ...rest }) {
  const ref = useRef();
  useFrame((state, dt) => {
    ref.current.rotation.y += dt * (active ? 2.4 : 0.5);
    ref.current.position.y = Math.sin(state.clock.elapsedTime * 1.3) * 0.05;
  });
  return (
    <group {...rest}>
      <group ref={ref}>
        <group rotation={[0, 0, 0.7]}>
          <Cyl a={0.25} h={0.42} p={[0, 0.21, 0]} c="#2f7fd0" />
          <Ball r={0.25} p={[0, 0.42, 0]} c="#2f7fd0" />
          <Cyl a={0.25} h={0.42} p={[0, -0.21, 0]} c={P.white} />
          <Ball r={0.25} p={[0, -0.42, 0]} c={P.white} />
        </group>
      </group>
    </group>
  );
}

const Cross = ({ p, k = 1, c = '#1c8a4b' }) => (
  <group position={p} scale={k}>
    <Box s={[0.46, 0.15, 0.06]} c={c} r={0.03} />
    <Box s={[0.15, 0.46, 0.06]} c={c} r={0.03} />
  </group>
);

function Clinic({ active }) {
  return (
    <>
      <Box s={[1.9, 1.05, 1.35]} p={[0, 0.525, 0]} c={P.white} r={0.1} />
      <Box s={[0.85, 1.55, 1.42]} p={[0, 0.775, 0.02]} c="#d9ebf7" r={0.1} />
      <Box s={[1.98, 0.09, 1.42]} p={[0, 1.06, 0]} c="#2f7fd0" />
      <Cross p={[0, 1.2, 0.76]} />
      <Pane s={[0.5, 0.62, 0.05]} p={[0, 0.34, 0.74]} />
      <Pane s={[0.32, 0.4, 0.05]} p={[-0.68, 0.56, 0.68]} />
      <Pane s={[0.32, 0.4, 0.05]} p={[0.68, 0.56, 0.68]} />
      <Capsule position={[0, 2.12, 0]} active={active} />
    </>
  );
}

/** A Marine Drive art deco block: curved corners, banded balconies, a stepped tower. */
function Hotel() {
  const floors = [0, 1, 2];
  return (
    <>
      {floors.map((i) => (
        <group key={i} position={[0, i * 0.52, 0]}>
          <Box s={[1.5, 0.52, 1.15]} p={[0, 0.26, 0]} c={P.cream} r={0.05} />
          {[-0.75, 0.75].map((x) => <Cyl key={x} a={0.5} h={0.5} p={[x, 0.26, 0.05]} c={P.cream} />)}
          <Pane s={[0.95, 0.24, 0.05]} p={[0, 0.28, 0.58]} />
          <Box s={[1.5, 0.08, 0.2]} p={[0, 0.06, 0.58]} c={P.plum} r={0.03} />
          {[-0.75, 0.75].map((x) => <Cyl key={x} a={0.56} h={0.08} p={[x, 0.06, 0.05]} c={P.plum} />)}
          {[-0.98, 0.98].map((x) => <Pane key={x} s={[0.3, 0.22, 0.05]} p={[x, 0.3, 0.47]} rotation={[0, Math.sign(x) * 0.5, 0]} />)}
        </group>
      ))}
      <Box s={[0.5, 2.25, 0.5]} p={[0, 1.12, 0.36]} c={P.plum} r={0.08} />
      <Box s={[0.34, 0.3, 0.34]} p={[0, 2.36, 0.36]} c={P.cream} r={0.05} />
      <Cyl a={0.02} h={0.5} p={[0, 2.7, 0.36]} c={P.ink} n={8} />
      <Pane s={[0.12, 1.3, 0.05]} p={[0, 1.35, 0.61]} />
      <Box s={[0.34, 0.5, 0.05]} p={[0, 0.27, 0.62]} c={P.ink} />
      <Palm p={[-1.05, 0, 0.85]} k={0.95} />
      <Palm p={[1.1, 0, 0.8]} k={0.8} />
    </>
  );
}

function TaxiStand() {
  return (
    <>
      <Box s={[2.1, 0.06, 1.7]} p={[0, 0.03, 0]} c={P.road} r={0.03} />
      {[-0.85, 0.85].map((x) => <Cyl key={x} a={0.05} h={1.35} p={[x, 0.7, -0.6]} c={P.ink} n={12} />)}
      <Box s={[2.05, 0.1, 0.8]} p={[0, 1.38, -0.5]} c={P.taxi} />
      <Box s={[2.05, 0.05, 0.82]} p={[0, 1.46, -0.5]} c={P.ink} r={0.02} />
      <Box s={[1.5, 0.08, 0.28]} p={[0, 0.36, -0.62]} c={P.wood} r={0.03} />
      <Box s={[0.7, 0.34, 0.06]} p={[0, 1.7, -0.3]} c={P.ink} />
      <Ring r={0.1} t={0.025} p={[0, 1.7, -0.25]} c={P.taxi} />
      <Car kind="Taxi" position={[-0.05, 0.06, 0.35]} rotation={[0, -0.25, 0]} k={0.92} />
    </>
  );
}

export function Gear({ r = 0.5, teeth = 10, c, speed = 0.5, phase = 0, ...rest }) {
  const ref = useRef();
  useFrame((_, dt) => {
    ref.current.rotation.z += dt * speed;
  });
  return (
    <group {...rest}>
      <group ref={ref} rotation={[0, 0, phase]}>
        <Cyl a={r} h={0.2} rotation={[Math.PI / 2, 0, 0]} c={c} n={36} />
        <Cyl a={r * 0.36} h={0.24} rotation={[Math.PI / 2, 0, 0]} c={P.ink} n={24} />
        {Array.from({ length: teeth }, (_, i) => {
          const angle = (i / teeth) * Math.PI * 2;
          return <Box key={i} s={[r * 0.36, r * 0.3, 0.2]} p={[Math.cos(angle) * r * 1.08, Math.sin(angle) * r * 1.08, 0]} rotation={[0, 0, angle]} c={c} r={0.03} />;
        })}
      </group>
    </group>
  );
}

const Spanner = (props) => (
  <group {...props}>
    <Box s={[0.17, 1, 0.1]} p={[0, 0, 0]} m={paint(P.steel, 0.35, 0.4)} r={0.05} />
    <Ring r={0.2} t={0.075} p={[0, 0.64, 0]} rotation={[0, 0, Math.PI * 0.72]} arc={Math.PI * 1.55} m={paint(P.steel, 0.35, 0.4)} />
    <Ring r={0.14} t={0.06} p={[0, -0.56, 0]} m={paint(P.steel, 0.35, 0.4)} />
  </group>
);

function Workshop({ active }) {
  const speed = active ? 2.2 : 0.55;
  return (
    <>
      <Box s={[1.8, 1.05, 1.35]} p={[0, 0.525, 0]} c={P.orange} r={0.08} />
      <Box s={[1.05, 0.72, 0.06]} p={[-0.2, 0.4, 0.68]} c={P.white} />
      {[0.2, 0.36, 0.52, 0.68].map((y) => <Box key={y} s={[1, 0.02, 0.07]} p={[-0.2, y, 0.69]} c={P.steel} r={0.005} />)}
      <Pane s={[0.34, 0.4, 0.05]} p={[0.62, 0.58, 0.68]} />
      <Box s={[1.15, 0.12, 1.5]} p={[-0.49, 1.27, 0]} rotation={[0, 0, 0.42]} c={P.ink} />
      <Box s={[1.15, 0.12, 1.5]} p={[0.49, 1.27, 0]} rotation={[0, 0, -0.42]} c={P.ink} />
      <Gear r={0.44} teeth={9} c={P.taxi} speed={speed} position={[-0.3, 1.95, 0.4]} />
      <Gear r={0.29} teeth={6} c={P.teal} speed={-speed * 1.5} phase={0.45} position={[0.52, 1.79, 0.4]} />
      <Spanner position={[1.12, 0.6, 0.5]} rotation={[0, -0.4, 0.22]} scale={0.8} />
    </>
  );
}

const BUILDINGS = { Shopping: Shop, Food: FoodStall, Grocery: Market, Pharmacy: Clinic, Stay: Hotel, Ride: TaxiStand, HomeService: Workshop };

export function Building({ id, active = false }) {
  const Model = BUILDINGS[id];
  return <Model active={active} />;
}

/** A door with a key in it, for the sign-in page. */
export function FrontDoor() {
  const night = useContext(Night);
  const ref = useRef();
  useFrame((state) => {
    ref.current.rotation.x = Math.sin(state.clock.elapsedTime * 1.1) * 0.22;
  });
  return (
    <>
      <Box s={[2.5, 2.9, 0.4]} p={[0, 1.45, -0.25]} c={P.teal} r={0.1} />
      <Box s={[1.35, 2.35, 0.16]} p={[0, 1.18, 0]} c={P.white} />
      <Box s={[1.12, 2.18, 0.14]} p={[0, 1.1, 0.06]} c={P.brick} />
      <Pane s={[0.74, 0.62, 0.06]} p={[0, 1.7, 0.12]} />
      <Box s={[0.74, 0.72, 0.05]} p={[0, 0.7, 0.13]} c="#a83420" />
      <Box s={[1.7, 0.18, 0.7]} p={[0, 0.09, 0.4]} c={P.steel} />
      <Ball r={0.075} p={[0.4, 1.12, 0.2]} c={P.taxi} />
      <group ref={ref} position={[0.4, 0.93, 0.2]}>
        <Ring r={0.1} t={0.025} p={[0, -0.12, 0]} m={paint(P.taxi, 0.3, 0.5)} />
        <Box s={[0.035, 0.26, 0.03]} p={[0, -0.34, 0]} m={paint(P.taxi, 0.3, 0.5)} r={0.01} />
        <Box s={[0.1, 0.035, 0.03]} p={[0.05, -0.43, 0]} m={paint(P.taxi, 0.3, 0.5)} r={0.01} />
      </group>
      {[-0.98, 0.98].map((x) => (
        <group key={x} position={[x, 0, 0.35]}>
          <Cyl a={0.22} b={0.16} h={0.34} p={[0, 0.17, 0]} c={P.taxi} />
          <Ball r={0.3} p={[0, 0.55, 0]} c={P.leaf} />
        </group>
      ))}
      <Box s={[0.2, 0.3, 0.2]} p={[-0.95, 2.05, 0.05]} m={night ? glow('#ffe2a0', 1.2) : paint(P.white)} />
    </>
  );
}
