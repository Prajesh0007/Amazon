import { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, Color, MeshBasicMaterial, MeshStandardMaterial, SpriteMaterial, SRGBColorSpace } from 'three';
import { SERVICES } from '../lib/services';
import { Contact, Model } from './Model';
import { TILE, materialFor, once, seeded } from './materials';
import { Outlet, planter } from './outlets';
import { Walker } from './people';
import { Sky } from './sky';
import { LampPost, LightPool, Sea, Tree } from './street';
import { TOPS, bend, upperOf } from './uppers';
import { Vehicle } from './vehicles';

/*
 * The seven buildings stand along a street that bends round a garden. Everything is placed by its
 * angle from straight ahead and its distance from CENTRE, the middle of the bend.
 */
const CENTRE = 10;
const ROW = 12;
const STEP = 0.23;
const ORDER = ['Grocery', 'Pharmacy', 'Stay', 'Shopping', 'Food', 'HomeService', 'Ride'];
/** Where each building stands, for the camera as well. */
export const angleOf = (id) => (ORDER.indexOf(id) - 3) * STEP;
export const spotAt = (angle, reach) => [Math.sin(angle) * reach, 0, CENTRE - Math.cos(angle) * reach];

/* ---------- Name tags ---------- */

const tag = (text, active, night) => once(`tag:${text}${active}${night}`, () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 168;
  const pen = canvas.getContext('2d');
  pen.font = '400 72px "Marcellus", Georgia, serif';
  const width = pen.measureText(text).width + 76;
  const left = (512 - width) / 2;
  pen.fillStyle = active ? '#ecd9a6' : night ? '#1a262e' : '#fbfcfb';
  pen.strokeStyle = active ? '#a98a45' : night ? '#dcc07a' : '#c9d3d3';
  pen.lineWidth = 4;
  pen.beginPath();
  pen.roundRect(left, 6, width, 114, 18);
  pen.fill();
  pen.stroke();
  pen.beginPath();
  pen.moveTo(236, 118);
  pen.lineTo(256, 150);
  pen.lineTo(276, 118);
  pen.closePath();
  pen.fill();
  pen.fillStyle = night && !active ? '#f3ead2' : '#1e2c34';
  pen.textAlign = 'center';
  pen.textBaseline = 'middle';
  pen.fillText(text, 256, 69);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return new SpriteMaterial({ map: texture, transparent: true, depthTest: false, toneMapped: false, fog: false });
});

const hitBox = () => once('hit-box', () => new BoxGeometry(1, 1, 1));
const unseen = () => once('unseen', () => new MeshBasicMaterial());

function Plot({ service, onOpen, large, night }) {
  const [active, setActive] = useState(false);
  const label = useRef();
  const { id } = service;
  const height = TOPS[id] + 0.42;
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);
  const base = large ? 1.05 : 0.86;
  useFrame(({ clock }, dt) => {
    const size = label.current.scale.y + (base * (active ? 1.2 : 1) - label.current.scale.y) * (1 - Math.exp(-10 * dt));
    label.current.scale.set(size * (512 / 168), size, 1);
    label.current.position.y = height + Math.sin(clock.elapsedTime * 1.3 + angleOf(id) * 9) * 0.035;
  });
  const point = (on) => (event) => {
    event.stopPropagation();
    setActive(on);
    document.body.style.cursor = on ? 'pointer' : '';
  };
  const upper = upperOf(id);
  const angle = angleOf(id);
  return (
    <group position={spotAt(angle, ROW)} rotation={[0, -angle, 0]}>
      <Contact size={[3.1, 2.3]} at={[0, 0.003, -0.05]} strength={0.45} />
      <Outlet id={id} people />
      {upper && <Model id={`upper-${id}`} make={upper} />}
      <LightPool at={[0, 0.02, 0.86]} size={[2.7, 1.3]} strength={0.55} />
      <Walker look={ORDER.indexOf(id)} z={1.14} reach={1.05} start={ORDER.indexOf(id) * 1.7} pace={0.15 + (ORDER.indexOf(id) % 3) * 0.02} />
      <sprite ref={label} material={tag(tr(service.name), active, night)} position={[0, height, 0.35]} center={[0.5, 0.1]} scale={[base * (512 / 168), base, 1]} renderOrder={5} />
      {onOpen && (
        <mesh
          visible={false}
          geometry={hitBox()}
          material={unseen()}
          position={[0, (height + 0.6) / 2, 0]}
          scale={[2.6, height + 0.6, 2.1]}
          onPointerOver={point(true)}
          onPointerOut={point(false)}
          onClick={(event) => {
            event.stopPropagation();
            if (event.delta < 8) onOpen(service); // Not at the end of a drag.
          }}
        />
      )}
    </group>
  );
}

/* ---------- Ground ---------- */

const WIDE = 1.35;
const KERB = 10.74;
const INNER = 9.24;

/** A bent strip of street, with its pattern at real size. */
function Strip({ name, from, to, y = 0, tint = '#ffffff' }) {
  const geometry = once(`strip:${name},${from},${to}`, () => {
    const shape = bend(from, to, -WIDE, WIDE).clone();
    const { position, uv } = shape.attributes;
    for (let i = 0; i < position.count; i += 1) uv.setXY(i, position.getX(i) / TILE[name][0], position.getZ(i) / TILE[name][1]);
    return shape;
  });
  const material = once(`strip-paint:${name},${tint}`, () => {
    const { map, bumpMap, bumpScale, roughness } = materialFor(name);
    return new MeshStandardMaterial({ map, bumpMap, bumpScale, roughness, color: new Color(tint) });
  });
  return <mesh geometry={geometry} material={material} position={[0, y, CENTRE]} receiveShadow />;
}

function street(b) {
  const along = (reach, gap, draw, wide = WIDE) => {
    const turn = gap / reach;
    for (let angle = -wide; angle < wide; angle += turn) {
      const [x, , z] = spotAt(angle, reach);
      b.group([x, 0, z], -angle, () => draw(angle));
    }
  };
  [KERB, INNER].forEach((reach) => along(reach, 0.4, () => b.box('concrete', [0.41, 0.075, 0.06], [0, -0.03, 0], '#cfccc4', { r: 0.006 })));
  along((KERB + INNER) / 2, 0.75, () => b.box('matte', [0.36, 0.003, 0.024], [0, -0.058, 0], '#ecece6'));
  [KERB - 0.13, INNER + 0.13].forEach((reach) => along(reach, 0.4, () => b.box('matte', [0.4, 0.003, 0.018], [0, -0.058, 0], '#e3c04c')));
  // Crossings between the garden and the shops.
  [-2.5, -0.5, 0.5, 2.5].forEach((n) => {
    for (let i = 0; i < 9; i += 1) {
      const [x, , z] = spotAt(n * STEP, INNER + 0.13 + i * 0.156);
      b.group([x, 0, z], -n * STEP, () => b.box('matte', [0.46, 0.003, 0.078], [0, -0.057, 0], '#f0f0ea'));
    }
  });
  // Raised beds of flowers and clipped hedges round the garden's edge.
  const blooms = ['#d9583f', '#e9b43a', '#f3efe6', '#b7568e', '#e07a4a'];
  ORDER.forEach((_, i) => {
    const angle = (i - 3) * STEP;
    const [x, , z] = spotAt(angle, 8.35);
    b.group([x, 0, z], -angle, () => {
      planter(b, [0, 0, 0], [1.42, 0.13, 0.4], { pot: '#d8d2c6', plant: 0.09 });
      for (let n = 0; n < 60; n += 1) b.fruit(0.017 + b.random() * 0.012, [(b.random() - 0.5) * 1.32, 0.215 + b.random() * 0.03, (b.random() - 0.5) * 0.32], blooms[(i + Math.floor(b.random() * 2)) % 5]);
    });
  });
  // Benches facing the shops.
  [-1.5, 1.5].forEach((n) => {
    const [x, , z] = spotAt(n * STEP, 8.75);
    b.group([x, 0, z], -n * STEP + Math.PI, () => {
      [0, 0.045, 0.09].forEach((bz) => b.box('wood', [0.6, 0.014, 0.036], [0, 0.12, -0.045 + bz], '#b57b45'));
      [0.18, 0.225].forEach((y) => b.box('wood', [0.6, 0.032, 0.012], [0, y, 0.075], '#b57b45'));
      [-0.24, 0.24].forEach((bx) => b.box('frame', [0.014, 0.12, 0.13], [bx, 0.06, 0], '#25292d'));
    });
  });
  // The rim of the pool, and the fountain in it.
  b.box('stone', [5.2, 0.16, 0.16], [0, 0.08, 2.72], '#efe8da', { r: 0.02 });
  b.box('stone', [5.2, 0.16, 0.16], [0, 0.08, 4.88], '#efe8da', { r: 0.02 });
  [-2.6, 2.6].forEach((x) => b.box('stone', [0.16, 0.16, 2.32], [x, 0.08, 3.8], '#efe8da', { r: 0.02 }));
  b.box('tiles', [5.1, 0.02, 2.2], [0, 0.012, 3.8], '#3f7f8a');
  b.cyl('stone', 0.16, 0.34, [0, 0.17, 3.8], '#e6dcc8', { top: 0.1, n: 28 });
  b.cyl('stone', 0.12, 0.09, [0, 0.38, 3.8], '#efe8da', { top: 0.46, n: 36 });
  b.cyl('stone', 0.06, 0.26, [0, 0.54, 3.8], '#e6dcc8', { top: 0.04, n: 20 });
  b.cyl('stone', 0.06, 0.05, [0, 0.69, 3.8], '#efe8da', { top: 0.21, n: 30 });
  // The promenade in front, with bands of darker stone, and low hedges closing it off.
  b.box('pavers', [60, 0.06, 14], [0, -0.034, 16.6], '#ded8cc');
  for (let x = -9; x <= 9; x += 1.5) b.box('stone', [0.09, 0.004, 5], [x, 0.001, 8.1], '#b9ab93');
  [5.6, 7, 8.4].forEach((z) => b.box('stone', [19, 0.004, 0.09], [0, 0.001, z], '#b9ab93'));
  [-1, 1].forEach((side) => [1.7, 4.1].forEach((x) => {
    planter(b, [side * x, 0, 7.7], [1.5, 0.16, 0.42], { pot: '#d8d2c6', plant: 0.1 });
    for (let n = 0; n < 60; n += 1) b.fruit(0.018 + b.random() * 0.012, [side * x + (b.random() - 0.5) * 1.4, 0.245 + b.random() * 0.03, 7.7 + (b.random() - 0.5) * 0.34], blooms[Math.floor(b.random() * 5)]);
  }));
  // Lawns on both sides of it.
  [-1, 1].forEach((side) => {
    b.box('grass', [3.1, 0.05, 3], [side * 4.7, 0.012, 3.9], '#ffffff', { r: 0.02 });
    [2.38, 5.42].forEach((z) => b.box('hedge', [3.2, 0.24, 0.2], [side * 4.7, 0.12, z], '#ffffff', { r: 0.05 }));
  });
}

/** Water thrown up by the fountain and falling back. */
function Fountain() {
  const drops = useRef();
  const seeds = once('drops', () => { const random = seeded(5); return Array.from({ length: 130 }, () => [random() * 6.283, random(), 0.4 + random() * 0.6]); });
  useFrame(({ clock }) => {
    drops.current.children.forEach((drop, i) => {
      const [angle, start, reach] = seeds[i];
      const t = (clock.elapsedTime * 0.75 + start) % 1;
      drop.position.set(Math.cos(angle) * reach * t, 0.72 + 1.9 * t - 2.55 * t * t, 3.8 + Math.sin(angle) * reach * t);
      drop.scale.setScalar(0.6 + t * 0.7);
    });
  });
  return (
    <group ref={drops}>
      {seeds.map(([angle]) => <mesh key={angle} geometry={once('drop', () => new BoxGeometry(0.009, 0.02, 0.009))} material={once('drop-paint', () => new MeshBasicMaterial({ color: '#eaf6fa', transparent: true, opacity: 0.65, depthWrite: false }))} />)}
    </group>
  );
}

/** The rest of the city: rows of taller blocks behind and beside the street. */
function city(b) {
  const paints = ['#e7dcc8', '#d3d8da', '#ead9c4', '#cbbfae', '#dfe0da', '#d9c7b8'];
  [[15.4, 1.9, 1.5], [19.5, 2.8, 2.2], [25, 3.6, 3.4], [32, 4.6, 5]].forEach(([reach, low, more], row) => {
    const gap = (2.7 + row * 0.75) / reach;
    for (let angle = -1.32; angle <= 1.32; angle += gap) {
      const [x, , z] = spotAt(angle + (row % 2) * gap * 0.5, reach + b.random() * 1.2);
      const [w, d, h] = [2 + b.random() * (0.6 + row * 0.5), 1.9, low + b.random() * more];
      b.group([x, 0, z], -angle, () => {
        b.box('flats', [w, h, d], [0, h / 2, 0], paints[Math.floor(b.random() * paints.length)]);
        b.box('concrete', [w + 0.08, 0.07, d + 0.08], [0, h + 0.03, 0], '#aaa69d');
        b.box('concrete', [w * 0.3, 0.36, 0.6], [-w * 0.18, h + 0.24, 0], '#c9c4b9');
        b.cyl('satin', 0.16, 0.3, [w * 0.24, h + 0.2, 0.2], '#1d2023', { n: 14 });
      });
    }
  });
  // Neighbours in the same row, past the last shop on each side.
  [4, 5.05].forEach((n) => [-1, 1].forEach((side) => {
    const [x, , z] = spotAt(side * n * STEP, ROW - 0.1);
    const h = 3.6 + b.random() * 1.6;
    b.group([x, 0, z], -side * n * STEP, () => {
      b.box('flats', [2.5, h, 1.5], [0, h / 2, 0], paints[n > 4.5 ? 2 : 4]);
      b.box('concrete', [2.6, 0.08, 1.6], [0, h + 0.03, 0], '#aaa69d');
      b.box('satin', [2.4, 0.5, 0.06], [0, 0.28, 0.76], side > 0 ? '#30434f' : '#6d3a2d');
      b.box('fabric', [2.4, 0.02, 0.4], [0, 0.62, 0.93], side > 0 ? '#d9b04a' : '#e6ddc9', { turn: [0.3, 0, 0] });
    });
  }));
}

/* ---------- Traffic ---------- */

/** Everyone keeps left, as they do in India: the lane by the shops goes one way, the lane by the garden the other. */
function Traffic({ kind, start, back, pace = 0.95 }) {
  const ref = useRef();
  const angle = useRef(start);
  const reach = back ? INNER + 0.4 : KERB - 0.4;
  useFrame((_, dt) => {
    angle.current += ((back ? -1 : 1) * Math.min(dt, 0.1) * pace) / reach;
    if (Math.abs(angle.current) > 1.25) angle.current = back ? 1.25 : -1.25;
    const [x, , z] = spotAt(angle.current, reach);
    ref.current.position.set(x, -0.06, z);
    ref.current.rotation.y = -angle.current + (back ? Math.PI : 0);
  });
  return <group ref={ref}><Vehicle kind={kind} scale={0.8} speed={pace * 14} /></group>;
}

const TREES = [-3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.6, -4.6];

export function Town({ onOpen, large, night }) {
  return (
    <group dispose={null}>
      <Sky night={night} />
      <Strip name="pavers" from={KERB} to={44} tint="#d6d0c5" />
      <Strip name="asphalt" from={INNER} to={KERB} y={-0.06} />
      <Strip name="pavers" from={0.4} to={INNER} tint="#ded8cc" />
      <Model id="street" make={street} />
      <Model id="city" make={city} />
      <Sea at={[0, 0.115, 3.8]} size={[5.05, 2.1]} />
      <Fountain />
      {SERVICES.map((service) => <Plot key={service.id} service={service} onOpen={onOpen} large={large} night={night} />)}
      {TREES.map((n, i) => <Tree key={n} at={spotAt(n * STEP, 10.98)} k={0.78 + (i % 3) * 0.08} turn={i * 1.7} />)}
      {[[-7.1, 4.4], [7.1, 4.4]].map(([x, z], i) => <Tree key={x} at={[x, 0.03, z]} k={1.7} turn={i * 2} />)}
      {[-3, -1, 1, 3].map((n) => <LampPost key={n} at={spotAt(n * STEP, 9.05)} turn={Math.PI - n * STEP} />)}
      {[[0, 1.75, 2.6, 0], [2, 2.05, 2.2, 5], [4, 5.45, 2.4, 2], [6, 6.3, 3, 7.5], [3, 5.9, 2.7, 9]].map(([look, z, reach, start]) => <Walker key={look} look={look} z={z} reach={reach} start={start} />)}
      <Traffic kind="Taxi" start={-0.9} />
      <Traffic kind="Auto" start={-0.1} pace={0.8} />
      <Traffic kind="Mini" start={0.6} />
      <Traffic kind="SUV" start={0.95} back pace={1.05} />
      <Traffic kind="Taxi" start={0.1} back />
      <Traffic kind="Bike" start={-0.5} back pace={1.2} />
    </group>
  );
}
