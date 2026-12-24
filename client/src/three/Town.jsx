import { useEffect, useRef, useState } from 'react';
import { tr } from '../i18n';
import { useFrame } from '@react-three/fiber';
import { BoxGeometry, CanvasTexture, MeshBasicMaterial, SpriteMaterial, SRGBColorSpace, Vector3 } from 'three';
import { SERVICES } from '../lib/services';
import { Contact, Model } from './Model';
import { once } from './materials';
import { Outlet } from './outlets';
import { Walker } from './people';
import { LampPost, LightPool, Sea, Tree } from './street';
import { Vehicle } from './vehicles';

/** Where each outlet stands: x, z, and the height its name tag floats at. */
const PLOTS = {
  Stay: [-4.45, -1.95, 3.42],
  Pharmacy: [-1.5, -1.9, 2.42],
  Shopping: [1.5, -1.9, 2.5],
  HomeService: [4.45, -1.9, 2.3],
  Grocery: [-3.7, 1.45, 1.62],
  Food: [0, 1.45, 1.78],
  Ride: [3.75, 1.4, 1.62],
};

/* ---------- Name tags ---------- */

const tag = (text, active) => once(`tag:${text}${active}`, () => {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 168;
  const pen = canvas.getContext('2d');
  pen.font = '400 72px "Marcellus", Georgia, serif';
  const width = pen.measureText(text).width + 76;
  const left = (512 - width) / 2;
  pen.fillStyle = active ? '#ecd9a6' : '#fbfcfb';
  pen.strokeStyle = active ? '#a98a45' : '#c9d3d3';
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
  pen.fillStyle = '#1e2c34';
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

function Plot({ service, onOpen, large }) {
  const [active, setActive] = useState(false);
  const label = useRef();
  const [x, z, height] = PLOTS[service.id];
  useEffect(() => () => {
    document.body.style.cursor = '';
  }, []);
  const base = large ? 0.86 : 0.62;
  useFrame((_, dt) => {
    const size = label.current.scale.y + (base * (active ? 1.18 : 1) - label.current.scale.y) * (1 - Math.exp(-10 * dt));
    label.current.scale.set(size * (512 / 168), size, 1);
  });
  const point = (on) => (event) => {
    event.stopPropagation();
    setActive(on);
    document.body.style.cursor = on ? 'pointer' : '';
  };
  return (
    <group position={[x, 0, z]}>
      <Contact size={[3.1, 2.3]} at={[0, 0.003, -0.05]} strength={0.45} />
      <Outlet id={service.id} />
      <LightPool at={[0, 0.02, 0.86]} size={[2.7, 1.3]} strength={0.55} />
      <sprite ref={label} material={tag(tr(service.name), active)} position={[0, height, 0.35]} center={[0.5, 0.1]} scale={[base * (512 / 168), base, 1]} renderOrder={5} />
      {onOpen && (
        <mesh
          visible={false}
          geometry={hitBox()}
          material={unseen()}
          position={[0, (height + 0.4) / 2, 0]}
          scale={[2.5, height + 0.4, 2.1]}
          onPointerOver={point(true)}
          onPointerOut={point(false)}
          onClick={(event) => {
            event.stopPropagation();
            onOpen(service);
          }}
        />
      )}
    </group>
  );
}

/* ---------- Streets ---------- */

const EDGE = { x: 6.25, z: 3.5 };
const BLOCKS = [
  [-5.82, 5.82, -3.1, -0.4],
  [-5.82, 5.82, 0.2, 3.08],
  [-46, -6.68, -3.1, 3.08],
  [6.68, 46, -3.1, 3.08],
  [-46, 46, 3.92, 13],
  [-46, 46, -4.55, -3.9],
];

function streets(b) {
  b.box('asphalt', [92, 0.04, 18], [0, -0.056, 4.45], '#ffffff');
  BLOCKS.forEach(([x0, x1, z0, z1]) => {
    const [w, d, cx, cz] = [x1 - x0, z1 - z0, (x0 + x1) / 2, (z0 + z1) / 2];
    b.box('pavers', [w - 0.09, 0.06, d - 0.09], [cx, -0.03, cz], '#d6d0c5');
    [-1, 1].forEach((side) => {
      b.box('concrete', [w, 0.062, 0.05], [cx, -0.03, cz + side * (d / 2 - 0.025)], '#c9c6bf');
      b.box('concrete', [0.05, 0.062, d], [cx + side * (w / 2 - 0.025), -0.03, cz], '#c9c6bf');
    });
  });
  // Lane lines, stop lines and crossings.
  const white = '#ecece6';
  const paint = (w, d, x, z) => b.box('matte', [w, 0.002, d], [x, -0.0345, z], white);
  for (let x = -44; x < 44; x += 0.62) [EDGE.z, -EDGE.z].forEach((z) => Math.abs(Math.abs(x) - EDGE.x) > 0.7 && paint(0.3, 0.022, x, z));
  for (let x = -5.4; x < 5.5; x += 0.62) paint(0.3, 0.02, x, -0.1);
  for (let z = -2.7; z < 2.8; z += 0.62) [-EDGE.x, EDGE.x].forEach((x) => Math.abs(z + 0.1) > 0.45 && paint(0.022, 0.3, x, z));
  [[-1.9, EDGE.z], [1.9, EDGE.z]].forEach(([x, z]) => {
    for (let i = 0; i < 8; i += 1) paint(0.34, 0.05, x, z - 0.35 + i * 0.1);
  });
  [-5.5, 5.5].forEach((x) => {
    for (let i = 0; i < 6; i += 1) paint(0.3, 0.05, x, -0.35 + i * 0.1);
  });

  // Lawns and hedges between the outlets.
  [[-3, -2.05, 0.42, 1.7], [0, -2.05, 0.42, 1.7], [3, -2.05, 0.42, 1.7], [-1.86, 1.35, 0.9, 1.7], [1.86, 1.35, 0.7, 1.7], [-5.48, 1.4, 0.42, 2.1], [5.5, -2, 0.36, 1.6]].forEach(([x, z, w, d]) => {
    b.box('grass', [w, 0.03, d], [x, 0.004, z], '#ffffff');
    [-1, 1].forEach((side) => {
      b.box('concrete', [w + 0.05, 0.042, 0.025], [x, 0.004, z + side * (d / 2 + 0.0125)], '#c9c6bf');
      b.box('concrete', [0.025, 0.042, d], [x + side * (w / 2 + 0.0125), 0.004, z], '#c9c6bf');
    });
  });
  // Promenade in the foreground.
  for (let x = -21; x <= 21; x += 3) {
    b.box('concrete', [1.9, 0.12, 0.3], [x, 0.06, 4.75], '#bdb9b0', { r: 0.01 });
    b.box('hedge', [1.8, 0.14, 0.24], [x, 0.18, 4.75], '#ffffff', { r: 0.05 });
  }
  // Sea wall and railing.
  b.box('concrete', [92, 0.5, 0.12], [0, -0.2, -4.6], '#b7b3aa');
  for (let x = -24; x <= 24; x += 0.5) b.cyl('metal', 0.008, 0.2, [x, 0.13, -4.58], '#cdd3d6', { n: 6 });
  [0.13, 0.225].forEach((y) => b.cyl('metal', 0.007, 48, [0, y, -4.58], '#cdd3d6', { turn: [0, 0, Math.PI / 2], n: 6 }));
}

/** Ordinary city blocks on both sides, so the view does not end at the last outlet. */
function neighbours(b) {
  const paints = ['#e7dcc8', '#d3d8da', '#ead9c4', '#cbbfae', '#dfe0da', '#d9c7b8'];
  [-1, 1].forEach((side) => {
    for (let column = 0; column < 7; column += 1) {
      [-1.75, 0.95].forEach((z, row) => {
        const [w, d] = [1.7 + b.random() * 0.8, 1.7 + b.random() * 0.5];
        const h = 1.4 + b.random() * (row ? 1.1 : 2.6) + column * 0.16;
        const x = side * (8.2 + column * 2.75 + b.random() * 0.4);
        b.box('flats', [w, h, d], [x, h / 2, z], paints[Math.floor(b.random() * paints.length)]);
        b.box('concrete', [w + 0.06, 0.05, d + 0.06], [x, h + 0.02, z], '#aaa69d');
        b.box('concrete', [0.5, 0.26, 0.42], [x - w * 0.2, h + 0.15, z - d * 0.2], '#c9c4b9');
        b.cyl('satin', 0.13, 0.26, [x + w * 0.22, h + 0.17, z], '#1d2023', { n: 16 });
        b.box('satin', [w * 0.94, 0.42, 0.05], [x, 0.24, z + d / 2 + 0.01], ['#30434f', '#6d3a2d', '#4e5b3a', '#3a3f45'][Math.floor(b.random() * 4)]);
      });
    }
  });
}

/** The cable-stayed bridge across the bay. */
function bridge(b) {
  const deck = 0.95;
  b.box('concrete', [60, 0.1, 0.62], [0, deck, 0], '#cfcdc7');
  [-0.32, 0.32].forEach((z) => b.box('concrete', [60, 0.07, 0.03], [0, deck + 0.08, z], '#e0deda'));
  for (let x = -29.4; x <= 29.4; x += 0.98) {
    b.cyl('frame', 0.008, 0.24, [x, deck + 0.2, 0.3], '#8d9498', { n: 5 });
    b.ball('lamp', 0.028, [x, deck + 0.33, 0.3], '#fff0d0', { n: 6 });
  }
  for (let x = -29; x <= 29; x += 2.4) {
    if (Math.abs(Math.abs(x) - 4.4) > 3.4) b.box('concrete', [0.18, 1.5, 0.42], [x, deck - 0.75, 0], '#c2c0ba');
  }
  [-4.4, 4.4].forEach((x) => {
    [-1, 1].forEach((side) => b.tube('concrete', [[x, -0.5, side * 0.62], [x, deck, side * 0.46], [x, 4.2, side * 0.1], [x, 5.1, side * 0.06]], 0.085, '#e3e1dc', { n: 20, sides: 10 }));
    b.box('concrete', [0.16, 0.14, 0.9], [x, deck - 0.05, 0], '#d3d1cb');
    [-1, 1].forEach((way) => [-0.3, 0.3].forEach((z) => {
      for (let i = 0; i < 15; i += 1) b.tube('metal', [[x, 4.95 - i * 0.1, z * 0.25], [x + way * (3.75 - i * 0.235), deck + 0.05, z]], 0.0075, '#eceff0', { n: 1, sides: 4 });
    }));
  });
}

/* ---------- Traffic ---------- */

/** Cars keep to the left, as they do in India, so the two directions use different lanes. */
function loopOf(inset, reverse) {
  const [x, z] = [EDGE.x - inset, EDGE.z - inset];
  const corners = [[-x, z], [x, z], [x, -z], [-x, -z]];
  if (reverse) corners.reverse();
  const sides = corners.map((from, i) => {
    const to = corners[(i + 1) % 4];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
    return { from, length, way: [(to[0] - from[0]) / length, (to[1] - from[1]) / length] };
  });
  return { sides, total: sides.reduce((sum, side) => sum + side.length, 0) };
}
const LANES = { inner: loopOf(0.2, false), outer: loopOf(-0.2, true) };

function Traffic({ kind, start, lane = 'inner', pace = 0.95, k = 0.78 }) {
  const ref = useRef();
  const travelled = useRef(start);
  const at = useRef(new Vector3());
  useFrame((_, dt) => {
    const { sides, total } = LANES[lane];
    travelled.current = (travelled.current + Math.min(dt, 0.1) * pace) % total;
    let left = travelled.current;
    let i = 0;
    while (left > sides[i].length) {
      left -= sides[i].length;
      i += 1;
    }
    const { from, way } = sides[i];
    at.current.set(from[0] + way[0] * left, -0.035, from[1] + way[1] * left);
    ref.current.position.copy(at.current);
    const goal = Math.atan2(-way[1], way[0]);
    const turn = Math.atan2(Math.sin(goal - ref.current.rotation.y), Math.cos(goal - ref.current.rotation.y));
    ref.current.rotation.y += turn * (1 - Math.exp(-5 * dt));
  });
  return <group ref={ref}><Vehicle kind={kind} scale={k} speed={pace * 14} /></group>;
}

const TREES = [[-2.98, -1.5], [0.02, -1.55], [3, -1.5], [-2.98, -2.6], [0.02, -2.65], [3, -2.65], [-1.95, 1.75], [-1.72, 0.85], [1.85, 0.85], [-5.48, 0.75], [-5.45, 2.1], [5.5, -2.45], [7.05, 2.6], [-7.05, 2.6], [7.05, -0.4], [-7.05, -0.4], [9.8, 2.75], [-9.8, 2.75], [12.6, 2.75], [-12.6, 2.75], [5.55, -1.35]];
const LAMPS = [[-1.7, 2.92, 0], [1.72, 2.92, 0], [-5.5, 2.92, 0], [5.5, 2.92, 0], [-3, -0.52, 0], [0, -0.52, 0], [3, -0.52, 0], [-8.6, 2.92, 0], [8.6, 2.92, 0]];
const SEA = [130, 62];

export function Town({ onOpen, large }) {
  return (
    <group dispose={null}>
      <Model id="streets" make={streets} />
      <Model id="neighbours" make={neighbours} />
      <Sea at={[0, -0.32, -35.6]} size={SEA} />
      <Model id="bridge" make={bridge} position={[0, -0.3, -11.5]} />
      {SERVICES.map((service) => <Plot key={service.id} service={service} onOpen={onOpen} large={large} />)}
      {TREES.map(([x, z], i) => <Tree key={`${x},${z}`} at={[x, 0.01, z]} k={0.88 + (i % 4) * 0.09} turn={i * 1.7} />)}
      {LAMPS.map(([x, z, turn]) => <LampPost key={`${x},${z}`} at={[x, 0, z]} turn={turn} />)}
      {[[0, -0.62, 4.6, 0], [2, -0.5, 4.2, 9], [1, 2.72, 5, 3], [4, 2.86, 4.4, 12]].map(([look, z, reach, start]) => <Walker key={look} look={look} z={z} reach={reach} start={start} />)}
      <Traffic kind="Taxi" start={3} />
      <Traffic kind="Auto" start={18} pace={0.8} />
      <Traffic kind="Mini" start={29} />
      <Traffic kind="SUV" start={6} lane="outer" pace={1.05} />
      <Traffic kind="Taxi" start={21} lane="outer" />
      <Traffic kind="Bike" start={33} lane="outer" pace={1.2} />
    </group>
  );
}
