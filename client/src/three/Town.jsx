import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { CanvasTexture, SRGBColorSpace, Vector3 } from 'three';
import { SERVICES } from '../lib/services';
import { Building } from './buildings';
import { Ball, Box, Cyl, Lamp, PAINT as P, Tree } from './kit';
import { Vehicle } from './vehicles';

const PLOTS = {
  Stay: [-4.5, -1.85],
  Pharmacy: [-1.5, -1.85],
  Shopping: [1.5, -1.85],
  HomeService: [4.5, -1.85],
  Grocery: [-3.6, 1.75],
  Food: [0, 1.75],
  Ride: [3.6, 1.75],
};

/** A name board drawn with the site's own heading font. */
function useBoard(text) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.load('700 64px "Baloo 2 Variable"').finally(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 144;
    const pen = canvas.getContext('2d');
    pen.font = `700 78px ${ready ? '"Baloo 2 Variable", ' : ''}sans-serif`;
    const width = Math.min(500, pen.measureText(text).width + 84);
    const left = (512 - width) / 2;
    pen.fillStyle = '#c48a00';
    pen.beginPath();
    pen.roundRect(left, 14, width, 122, 30);
    pen.fill();
    pen.fillStyle = '#ffbf1f';
    pen.beginPath();
    pen.roundRect(left, 6, width, 116, 30);
    pen.fill();
    pen.fillStyle = '#12263a';
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillText(text, 256, 70);
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }, [text, ready]);
}

function Plot({ service, onOpen, height }) {
  const [active, setActive] = useState(false);
  const lift = useRef();
  const board = useRef();
  const texture = useBoard(service.name);
  const [x, z] = PLOTS[service.id];
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);

  useFrame((_, dt) => {
    const k = 1 - Math.exp(-10 * dt);
    lift.current.position.y += ((active ? 0.28 : 0) - lift.current.position.y) * k;
    const size = board.current.scale.y + ((active ? 0.72 : 0.58) - board.current.scale.y) * k;
    board.current.scale.set(size * (512 / 144), size, 1);
  });

  const point = (on) => (event) => {
    event.stopPropagation();
    setActive(on);
    document.body.style.cursor = on ? 'pointer' : '';
  };

  return (
    <group position={[x, 0, z]}>
      <Box s={[2.55, 0.1, 2.25]} p={[0, 0.02, 0.1]} c={P.sand} r={0.05} />
      <group
        ref={lift}
        onPointerOver={onOpen && point(true)}
        onPointerOut={onOpen && point(false)}
        onClick={
          onOpen &&
          ((event) => {
            event.stopPropagation();
            onOpen(service);
          })
        }
      >
        <group position={[0, 0.07, 0]}><Building id={service.id} active={active} /></group>
        <sprite ref={board} position={[0, height, 0.3]} scale={[2.06, 0.58, 1]} renderOrder={5}>
          <spriteMaterial map={texture} transparent depthTest={false} toneMapped={false} />
        </sprite>
      </group>
    </group>
  );
}

/** Bandra-Worli Sea Link, seen across the bay. */
function SeaLink() {
  const pylons = [-2.6, 2.6];
  return (
    <group position={[0, 0, -5.7]}>
      <Box s={[13.4, 0.1, 0.55]} p={[0, 0.62, 0]} c={P.steel} r={0.03} />
      {[-6, -4.4, 4.4, 6].map((x) => <Cyl key={x} a={0.1} h={0.75} p={[x, 0.25, 0]} c={P.steel} n={12} />)}
      {pylons.map((x) => (
        <group key={x} position={[x, 0, 0]}>
          {[-1, 1].map((side) => <Box key={side} s={[0.14, 3.5, 0.14]} p={[0, 1.7, side * 0.27]} rotation={[-side * 0.14, 0, 0]} c={P.white} r={0.04} />)}
          <Box s={[0.18, 0.5, 0.2]} p={[0, 3.35, 0]} c={P.white} r={0.05} />
          {[-1, 1].flatMap((side) =>
            [0.55, 1, 1.45, 1.9, 2.35].map((reach, i) => {
              const top = 3.3 - i * 0.2;
              const rise = top - 0.66;
              const length = Math.hypot(reach, rise);
              return <Cyl key={`${side}${reach}`} a={0.013} h={length} p={[(side * reach) / 2, 0.66 + rise / 2, 0]} rotation={[0, 0, side * Math.atan2(reach, rise)]} c={P.white} n={6} />;
            }),
          )}
        </group>
      ))}
    </group>
  );
}

function Boat() {
  const ref = useRef();
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    ref.current.position.x = Math.sin(t * 0.12) * 5;
    ref.current.position.y = -0.08 + Math.sin(t * 1.6) * 0.025;
    ref.current.rotation.z = Math.sin(t * 1.1) * 0.05;
    ref.current.rotation.y = Math.cos(t * 0.12) > 0 ? 0 : Math.PI;
  });
  return (
    <group ref={ref} position={[0, -0.08, -4.75]}>
      <Box s={[0.8, 0.18, 0.34]} p={[0, 0.1, 0]} c={P.brick} r={0.08} />
      <Cyl a={0.02} h={0.75} p={[0, 0.5, 0]} c={P.wood} n={8} />
      <Box s={[0.36, 0.48, 0.02]} p={[0.2, 0.55, 0]} c={P.white} r={0.01} />
    </group>
  );
}

const HALF_X = 6.25;
const HALF_Z = 3.55;
const SIDES = [[HALF_X * 2, [1, 0], [-HALF_X, HALF_Z]], [HALF_Z * 2, [0, -1], [HALF_X, HALF_Z]], [HALF_X * 2, [-1, 0], [HALF_X, -HALF_Z]], [HALF_Z * 2, [0, 1], [-HALF_X, -HALF_Z]]];
const LOOP = SIDES.reduce((sum, [length]) => sum + length, 0);

/** Drives round the ring road, turning smoothly at each corner. */
function Traffic({ kind, start, pace = 1.15, k = 0.62 }) {
  const ref = useRef();
  const travelled = useRef(start);
  const at = useRef(new Vector3());
  useFrame((_, dt) => {
    travelled.current = (travelled.current + Math.min(dt, 0.1) * pace) % LOOP;
    let left = travelled.current;
    let side = 0;
    while (left > SIDES[side][0]) {
      left -= SIDES[side][0];
      side += 1;
    }
    const [, [dx, dz], [ox, oz]] = SIDES[side];
    at.current.set(ox + dx * left, 0.08, oz + dz * left);
    ref.current.position.copy(at.current);
    const target = Math.atan2(-dz, dx);
    let turn = target - ref.current.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    ref.current.rotation.y += turn * (1 - Math.exp(-7 * dt));
  });
  return <group ref={ref}><Vehicle kind={kind} k={k} speed={pace * 5} /></group>;
}

const Cloud = ({ p, pace }) => {
  const ref = useRef();
  useFrame((_, dt) => {
    ref.current.position.x += dt * pace;
    if (ref.current.position.x > 9) ref.current.position.x = -9;
  });
  return (
    <group ref={ref} position={p}>
      <Ball r={0.42} c={P.white} castShadow={false} />
      <Ball r={0.3} p={[0.45, -0.08, 0]} c={P.white} castShadow={false} />
      <Ball r={0.28} p={[-0.42, -0.1, 0.05]} c={P.white} castShadow={false} />
    </group>
  );
};

const BOARD_HEIGHTS = { Stay: 3.35, Pharmacy: 2.95, Shopping: 2.95, HomeService: 2.95, Grocery: 2.15, Food: 2.35, Ride: 2.3 };

export function Town({ onOpen }) {
  return (
    <group dispose={null}>
      <Box s={[14.2, 0.55, 8.7]} p={[0, -0.31, 0.1]} c={P.board} r={0.14} />
      <Box s={[14.2, 0.4, 2.4]} p={[0, -0.42, -5.3]} c={P.sea} r={0.12} />
      <Box s={[13.4, 0.05, 7.9]} p={[0, -0.02, 0.02]} c="#a9cf8f" r={0.02} />

      {[-1, 1].map((side) => <Box key={side} s={[13.2, 0.05, 0.82]} p={[0, 0.02, side * HALF_Z]} c={P.road} r={0.02} />)}
      {[-1, 1].map((side) => <Box key={side} s={[0.82, 0.05, 7.8]} p={[side * HALF_X, 0.021, 0]} c={P.road} r={0.02} />)}
      <Box s={[12, 0.05, 0.62]} p={[0, 0.019, -0.12]} c={P.road} r={0.02} />
      {Array.from({ length: 17 }, (_, i) => -5.6 + i * 0.7).flatMap((x) => [-HALF_Z, HALF_Z, -0.12].map((z) => <Box key={`${x}${z}`} s={[0.3, 0.02, 0.05]} p={[x, 0.05, z]} c={P.white} r={0.005} castShadow={false} />))}

      {SERVICES.map((service) => <Plot key={service.id} service={service} onOpen={onOpen} height={BOARD_HEIGHTS[service.id]} />)}

      {[[-5.6, 1.1], [-5.55, 2.5], [-1.8, 2.6], [1.85, 1.1], [1.8, 2.65], [5.6, 2.6], [-3, -2.6], [3, -2.7], [0, -2.8]].map(([x, z], i) => <Tree key={`${x}${z}`} p={[x, 0, z]} k={0.85 + (i % 3) * 0.14} />)}
      {[[-5.4, 0.35], [-1.85, 0.4], [1.85, 0.4], [5.4, 0.35]].map(([x, z]) => <Lamp key={x} p={[x, 0, z]} />)}

      <Traffic kind="Taxi" start={3} />
      <Traffic kind="Auto" start={17} />
      <Traffic kind="Mini" start={28} />
      <SeaLink />
      <Boat />
      <Cloud p={[-6, 4.6, -4.6]} pace={0.14} />
      <Cloud p={[2.5, 5.1, -5]} pace={0.1} />
    </group>
  );
}
