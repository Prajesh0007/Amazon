import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { CircleGeometry, LatheGeometry, Vector2 } from 'three';
import { skin } from './Builder';
import { Contact, Model, Sign } from './Model';
import { once } from './materials';

/* Vehicles face +x and stand on y = 0. One unit is about four metres. */

/** A smooth line through [x, y] points that never swings past them. */
function curve(points) {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes.at(-1);
    const [a, b] = [slopes[i - 1], slopes[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x) => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points.at(-1)[0]) return points.at(-1)[1];
    const i = points.findIndex(([px]) => px > x) - 1;
    const h = points[i + 1][0] - points[i][0];
    const t = (x - points[i][0]) / h;
    return (
      (1 + 2 * t) * (1 - t) ** 2 * points[i][1] + t * (1 - t) ** 2 * h * tangents[i] + t * t * (3 - 2 * t) * points[i + 1][1] + t * t * (t - 1) * h * tangents[i + 1]
    );
  };
}
const mix = (a, b, t) => a + (b - a) * t;
const range = (from, to, count) => Array.from({ length: count + 1 }, (_, i) => mix(from, to, i / count));

/** Mirrors half a cross-section, far side first, so the skin faces outwards. */
const acrossFrom = (near) => [...near.map(([x, y, z]) => [x, y, -z]), ...near.slice(0, -1).reverse()];

/** How far the side stands out at each height, from the sill (0) to the shoulder (1). */
const SIDE = curve([[0, 0.88], [0.06, 0.965], [0.4, 1], [0.72, 0.99], [0.9, 0.945], [1, 0.87]]);
const HEIGHTS = [0, 0.03, 0.08, 0.18, 0.32, 0.46, 0.6, 0.74, 0.84, 0.91, 0.96, 1];

/** The painted shell: a skin over cross-sections taken along the length, closed at both ends. */
function shellOf({ l, w, belt, sill, crown = 0.012 }) {
  const plan = (x) => 1 - 0.16 * Math.max(0, (Math.abs(x) - l * 0.31) / (l * 0.19)) ** 2;
  const half = (x) => (w / 2) * plan(x);
  const section = (x, k = 1, across = 1) => {
    const [y0, y1, hw] = [sill(x), belt(x), half(x)];
    const middle = (y0 + y1) / 2;
    const side = HEIGHTS.map((t) => [mix(y0, y1, t), hw * SIDE(t)]);
    const edge = hw * SIDE(1);
    const top = [0.8, 0.55, 0.28, 0].map((t) => [y1 + crown * (1 - t * t), edge * t]);
    const right = [...side, ...top].map(([y, z]) => [x, middle + (y - middle) * k, z * across]);
    return acrossFrom(right);
  };
  const end = l / 2 - 0.028;
  const rounding = [0, 22, 45, 66, 82].map((degrees) => (degrees * Math.PI) / 180);
  const cap = (side) => rounding.map((a) => {
    const at = section(side * end, 1 - (1 - Math.cos(a)) * 0.22, 1 - (1 - Math.cos(a)) * 0.12);
    return at.map(([, y, z]) => [side * (end + Math.sin(a) * 0.028), y, z]);
  });
  const close = (side) => {
    const y = (sill(side * end) + belt(side * end)) / 2;
    return section(side * end).map(() => [side * (l / 2 + 0.001), y, 0]);
  };
  const rows = [close(-1), ...cap(-1).reverse(), ...range(-end, end, 56).slice(1, -1).map((x) => section(x)), ...cap(1), close(1)];
  return { geometry: skin(rows), half };
}

/** Glass cabin, painted roof and pillars. */
function cabin(b, { belt, line, from, to, half, paint, roof, pillar }) {
  const peak = Math.max(...range(from, to, 40).map(line));
  const rise = (x) => Math.max(0, line(x) - belt(x));
  const highest = Math.max(...range(from, to, 40).map(rise));
  const profile = [[0, 0.875], [0.3, 0.84], [0.62, 0.765], [0.86, 0.69], [0.96, 0.62], [1, 0.48], [1.02, 0.25], [1.025, 0]];
  const rows = range(from, to, 48).map((x) => {
    const right = profile.map(([t, k]) => [x, belt(x) - 0.012 + (rise(x) + 0.012) * t, half(x) * mix(0.875, k, Math.min(1, rise(x) / highest))]);
    return acrossFrom(right);
  });
  b.add('carglass', skin(rows), undefined, '#11171b');

  const flatPart = range(from, to, 200).filter((x) => line(x) > belt(x) + (peak - belt(x)) * 0.93);
  const cover = range(flatPart[0], flatPart.at(-1), 20).map((x) => {
    const right = [[0.84, 0.7], [0.93, 0.668], [1, 0.57], [1.03, 0.32], [1.04, 0]].map(([t, k]) => [x, belt(x) + rise(x) * t + 0.004, half(x) * k + 0.002]);
    return acrossFrom(right);
  });
  b.add('paintwork', skin(cover), undefined, roof);

  const rail = (x, side) => [x, belt(x) + rise(x) * 0.95 + 0.001, side * half(x) * mix(0.875, 0.655, Math.min(1, rise(x) / highest))];
  [-1, 1].forEach((side) => {
    b.tube('paintwork', range(flatPart.at(-1) - 0.01, to - 0.004, 8).map((x) => rail(x, side)), 0.0085, paint, { n: 16 });
    b.tube('paintwork', range(from + 0.004, flatPart[0] + 0.01, 8).map((x) => rail(x, side)), 0.011, paint, { n: 16 });
    pillar.forEach((x) => b.tube('satin', profile.slice(0, 4).map(([t, k]) => [x, belt(x) + rise(x) * t, side * (half(x) * k + 0.001)]), 0.0075, '#0d1012', { n: 8 }));
    b.tube('metal', range(from + 0.05, to - 0.03, 14).map((x) => [x, belt(x) + 0.001, side * half(x) * 0.9]), 0.0024, '#c4c9cc', { n: 30 });
  });
}

const CARS = {
  Taxi: {
    l: 1.02, w: 0.405, paint: '#101214', roof: '#f2b400', r: 0.076, axles: [-0.305, 0.315], pillar: [-0.06], seams: [-0.255, -0.06, 0.145], plate: '#f4c21c',
    belt: [[-0.51, 0.185], [-0.45, 0.22], [-0.25, 0.228], [0.1, 0.222], [0.2, 0.212], [0.4, 0.19], [0.47, 0.168], [0.51, 0.14]],
    line: [[-0.43, 0.216], [-0.29, 0.325], [-0.16, 0.352], [0, 0.35], [0.06, 0.34], [0.245, 0.206]], sign: true,
  },
  Mini: {
    l: 0.87, w: 0.395, paint: '#b9c4c9', roof: '#b9c4c9', r: 0.072, axles: [-0.27, 0.27], pillar: [-0.05], seams: [-0.225, -0.05, 0.13], plate: '#f4f4f0',
    belt: [[-0.435, 0.2], [-0.4, 0.235], [-0.2, 0.236], [0.08, 0.226], [0.2, 0.212], [0.35, 0.19], [0.405, 0.168], [0.435, 0.14]],
    line: [[-0.41, 0.235], [-0.355, 0.335], [-0.26, 0.362], [-0.02, 0.362], [0.05, 0.348], [0.235, 0.206]],
  },
  Sedan: {
    l: 1.12, w: 0.43, paint: '#7c1d20', roof: '#7c1d20', r: 0.08, axles: [-0.335, 0.345], pillar: [-0.07], seams: [-0.275, -0.07, 0.15], plate: '#f4f4f0',
    belt: [[-0.56, 0.18], [-0.5, 0.222], [-0.28, 0.228], [0.08, 0.22], [0.22, 0.208], [0.44, 0.183], [0.52, 0.158], [0.56, 0.132]],
    line: [[-0.5, 0.219], [-0.31, 0.32], [-0.16, 0.347], [-0.02, 0.345], [0.05, 0.332], [0.285, 0.2]],
  },
  Electric: {
    l: 1.05, w: 0.43, paint: '#e8ecee', roof: '#15191c', r: 0.083, axles: [-0.325, 0.33], pillar: [-0.05], seams: [-0.265, -0.05, 0.165], plate: '#2f8f4e', sealed: true,
    belt: [[-0.525, 0.2], [-0.47, 0.245], [-0.25, 0.245], [0.1, 0.235], [0.24, 0.22], [0.42, 0.192], [0.49, 0.166], [0.525, 0.136]],
    line: [[-0.5, 0.243], [-0.38, 0.335], [-0.2, 0.374], [-0.02, 0.374], [0.05, 0.36], [0.31, 0.208]],
  },
  SUV: {
    l: 1.1, w: 0.45, paint: '#24323d', roof: '#24323d', r: 0.093, axles: [-0.33, 0.335], pillar: [-0.05], seams: [-0.26, -0.05, 0.165], plate: '#f4f4f0', lift: 0.022, rails: true,
    belt: [[-0.55, 0.23], [-0.52, 0.283], [-0.25, 0.283], [0.1, 0.276], [0.23, 0.266], [0.44, 0.244], [0.52, 0.215], [0.55, 0.165]],
    line: [[-0.535, 0.28], [-0.49, 0.41], [-0.38, 0.44], [0, 0.44], [0.08, 0.425], [0.265, 0.262]],
  },
};

const sillOf = (l, lift = 0) => curve([[-l / 2, 0.078 + lift], [-l * 0.36, 0.05 + lift], [l * 0.36, 0.05 + lift], [l / 2, 0.066 + lift]]);

function arches(b, axles, r, hw, paint) {
  axles.forEach((x) => [-1, 1].forEach((side) => {
    // The dark of the wheel arch stops at the sill, so only the tyre touches the road.
    b.add('rubber', once(`arch:${r}`, () => new CircleGeometry(r * 1.2, 36, -0.32, Math.PI + 0.64)), [x, r, side * (hw + 0.0015)], '#0a0c0d', [0, side > 0 ? 0 : Math.PI, 0]);
    b.ring('paintwork', r * 1.22, 0.006, [x, r, side * hw], paint, { arc: Math.PI, n: 26 });
  }));
}

function car(b, spec) {
  const { l, w, paint, roof, r, axles, pillar, seams, lift = 0, sign, rails, sealed } = spec;
  const belt = curve(spec.belt);
  const line = curve(spec.line);
  const sill = sillOf(l, lift);
  const { geometry, half } = shellOf({ l, w, belt, sill });
  b.add('paintwork', geometry, undefined, paint);
  b.box('rubber', [l * 0.8, 0.05, w * 0.78], [0, 0.07 + lift, 0], '#0a0c0d');
  cabin(b, { belt, line, from: spec.line[0][0], to: spec.line.at(-1)[0], half, paint, roof, pillar });
  arches(b, axles, r, w / 2, paint);

  // Shut lines, handles, mirrors, sills.
  const onSide = (x, t, side, out = 0.0006) => [x, mix(sill(x), belt(x), t), side * (half(x) * SIDE(t) + out)];
  [-1, 1].forEach((side) => {
    seams.forEach((x) => b.tube('rubber', [0.1, 0.3, 0.5, 0.7, 0.9, 0.99].map((t) => onSide(x, t, side)), 0.0016, '#050607', { n: 14, sides: 4 }));
    b.tube('rubber', range(seams[0], seams.at(-1), 6).map((x) => onSide(x, 0.1, side)), 0.0016, '#050607', { n: 14, sides: 4 });
    seams.slice(0, 2).forEach((x) => b.box('metal', [0.036, 0.006, 0.006], onSide(x + 0.032, 0.8, side, 0.002), '#d5dadd', { r: 0.002 }));
    b.box('satin', [l * 0.46, 0.016, 0.012], [0, 0.056 + lift, side * (w / 2 - 0.007)], '#15181a', { r: 0.004 });
    const mx = spec.line.at(-1)[0] - 0.085;
    b.box('paintwork', [0.026, 0.026, 0.036], [mx, belt(mx) + 0.022, side * (w / 2 + 0.014)], paint, { r: 0.009 });
    b.box('satin', [0.012, 0.01, 0.03], [mx, belt(mx) + 0.008, side * (w / 2 - 0.004)], '#15181a');
  });

  // Nose.
  const nose = l / 2;
  const lampHeight = belt(nose - 0.05) - 0.032;
  [-1, 1].forEach((side) => {
    b.box('satin', [0.05, 0.034, 0.092], [nose - 0.0225, lampHeight + 0.004, side * w * 0.315], '#0f1214', { r: 0.012, turn: [0, side * -0.36, -0.1] });
    b.box('lamp', [0.05, 0.02, 0.076], [nose - 0.02, lampHeight + 0.007, side * w * 0.315], '#f6fbff', { r: 0.008, turn: [0, side * -0.36, -0.1] });
    b.box('lamp', [0.012, 0.012, 0.034], [nose - 0.006, 0.086 + lift, side * (w * 0.33)], '#fff1d0', { r: 0.004 });
    b.box('lamp', [0.03, 0.03, 0.09], [-nose + 0.017, belt(-nose + 0.05) - 0.03, side * (w * 0.34)], '#b3130f', { r: 0.01, turn: [0, side * 0.24, 0] });
  });
  if (sealed) b.box('lamp', [0.006, 0.006, w * 0.52], [nose + 0.001, lampHeight + 0.006, 0], '#e9f6ff');
  else {
    b.box('satin', [0.012, 0.036, w * 0.42], [nose - 0.003, lampHeight - 0.006, 0], '#0c0e10', { r: 0.005 });
    [-0.01, 0, 0.01].forEach((y) => b.box('metal', [0.006, 0.0025, w * 0.4], [nose + 0.003, lampHeight - 0.006 + y, 0], '#aeb4b8'));
  }
  b.box('satin', [0.014, 0.024, w * 0.56], [nose - 0.004, 0.084 + lift, 0], '#0c0e10', { r: 0.005 });
  b.box('satin', [0.014, 0.03, w * 0.6], [-nose + 0.004, 0.092 + lift, 0], '#141719', { r: 0.006 });
  if (sign) b.box('lamp', [0.034, 0.03, 0.115], [-0.05, line(-0.05) + 0.022, 0], '#fff4c8', { r: 0.006 });
  if (rails) [-1, 1].forEach((side) => b.tube('metal', [[-0.4, 0.44, side * 0.125], [-0.36, 0.458, side * 0.128], [0, 0.46, side * 0.128], [0.03, 0.44, side * 0.128]], 0.005, '#b9c0c4', { n: 20 }));
}

/** Tyre with a rounded shoulder and a five-spoke alloy rim. */
function wheel(b, r, width) {
  const tyre = once(`tyre:${r},${width}`, () => {
    const h = width / 2;
    const profile = [[0.64, -h], [0.86, -h], [0.965, -h * 0.82], [1, -h * 0.5], [1, h * 0.5], [0.965, h * 0.82], [0.86, h], [0.64, h]];
    return new LatheGeometry(profile.map(([k, y]) => new Vector2(r * k, y)), 36).rotateX(Math.PI / 2);
  });
  b.add('rubber', tyre, undefined, '#1a1c1e');
  b.cyl('rubber', r * 0.66, width * 0.7, [0, 0, 0], '#0b0d0e', { turn: [Math.PI / 2, 0, 0], n: 28 });
  [-1, 1].forEach((side) => {
    const z = side * width * 0.46;
    b.ring('metal', r * 0.635, r * 0.045, [0, 0, z], '#c9ced1', { n: 34 });
    b.cyl('metal', r * 0.15, width * 0.1, [0, 0, z], '#b8bec2', { turn: [Math.PI / 2, 0, 0], n: 14 });
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      [-0.13, 0.13].forEach((spread) => b.box('metal', [r * 0.52, r * 0.075, width * 0.09], [Math.cos(a + spread) * r * 0.36, Math.sin(a + spread) * r * 0.36, z], '#c9ced1', { turn: [0, 0, a] }));
    }
  });
}

function Wheels({ places, r, width = 0.052, speed, id, make }) {
  const refs = useRef([]);
  useFrame((_, dt) => {
    if (speed) refs.current.forEach((node) => node && (node.rotation.z -= speed * Math.min(dt, 0.1)));
  });
  return places.map(([x, z], i) => (
    <group key={`${x},${z}`} position={[x, r, z]} ref={(node) => { refs.current[i] = node; }}>
      <Model id={id || `wheel-${r}`} make={make || ((b) => wheel(b, r, width))} />
    </group>
  ));
}

const plate = (text, board, ink = '#16181a') => ({ id: `plate-${text}`, w: 0.105, h: 0.024, board, glow: false, parts: [{ text, size: 0.82, ink }] });

export function Car({ kind = 'Taxi', speed = 0, ...rest }) {
  const spec = CARS[kind];
  const { l, w, r, axles, lift = 0 } = spec;
  const tag = plate({ Taxi: 'MH 01 TC 2041', Mini: 'MH 02 HB 318', Sedan: 'MH 04 SD 7720', Electric: 'MH 01 EV 505', SUV: 'MH 03 SU 9016' }[kind], spec.plate, kind === 'Electric' ? '#ffffff' : undefined);
  return (
    <group {...rest}>
      <Contact size={[l * 1.16, w * 1.55]} />
      <Model id={`car-${kind}`} make={(b) => car(b, spec)} />
      <Wheels places={axles.flatMap((x) => [[x, w / 2 - 0.017], [x, -w / 2 + 0.017]])} r={r} speed={speed} />
      <Sign {...tag} at={[l / 2 + 0.005, 0.112 + lift, 0]} turn={Math.PI / 2} />
      <Sign {...tag} at={[-l / 2 - 0.004, 0.15 + lift, 0]} turn={-Math.PI / 2} />
      {kind === 'Taxi' && [1, -1].map((side) => <Sign key={side} id="taxi-roof" w={0.1} h={0.026} at={[-0.05 + side * 0.0175, 0.374, 0]} turn={(side * Math.PI) / 2} board="#fff4c8" parts={[{ text: 'TAXI', size: 0.95, ink: '#16181a', spacing: 0.1 }]} />)}
    </group>
  );
}

/* ---------- Service van ---------- */

const VAN = { l: 1.14, w: 0.45, r: 0.08, axles: [-0.34, 0.365], paint: '#f1f3f3' };

function van(b) {
  const { l, w, r, axles, paint } = VAN;
  const belt = curve([[-0.57, 0.47], [-0.54, 0.485], [0.12, 0.49], [0.22, 0.475], [0.41, 0.285], [0.5, 0.24], [0.55, 0.2], [0.57, 0.16]]);
  const sill = sillOf(l);
  const { geometry, half } = shellOf({ l, w, belt, sill, crown: 0.01 });
  b.add('paintwork', geometry, undefined, paint);
  b.box('rubber', [l * 0.8, 0.05, w * 0.78], [0, 0.07, 0], '#0a0c0d');
  arches(b, axles, r, w / 2, paint);
  const patch = (xs, across) => b.add('carglass', skin(xs.map((x) => across(x))), undefined, '#11171b');
  // Windscreen and front door glass.
  patch(range(0.215, 0.405, 10), (x) => range(-0.79, 0.79, 12).map((t) => [x + 0.002, belt(x) + 0.0135 * (1 - (t * 0.6) ** 2) + 0.002, half(x) * t * SIDE(1)]));
  [-1, 1].forEach((side) => {
    const wall = (x, y) => [x, y, side * (half(x) * SIDE((y - sill(x)) / (belt(x) - sill(x))) + 0.0022)];
    patch(range(0.075, 0.3, 10), (x) => {
      const pane = range(0.272, Math.max(0.274, Math.min(0.415, belt(x) - 0.045)), 6).map((y) => wall(x, y));
      return side > 0 ? pane.reverse() : pane;
    });
    [0.055, 0.32].forEach((x) => b.tube('rubber', range(0.085, x > 0.3 ? 0.3 : 0.44, 6).map((y) => wall(x, y)), 0.0016, '#050607', { n: 12, sides: 4 }));
    b.tube('rubber', range(-0.5, 0.04, 8).map((x) => wall(x, 0.27)), 0.0014, '#7d8587', { n: 16, sides: 4 });
    b.box('metal', [0.036, 0.007, 0.008], wall(0.09, 0.245), '#33393d', { r: 0.002 });
    b.box('satin', [0.026, 0.056, 0.03], [0.315, 0.31, side * (w / 2 + 0.016)], '#15181a', { r: 0.008 });
    b.box('lamp', [0.05, 0.034, 0.07], [l / 2 - 0.03, 0.195, side * 0.158], '#f6fbff', { r: 0.012, turn: [0, side * -0.3, -0.3] });
    b.box('lamp', [0.014, 0.1, 0.026], [-l / 2 + 0.004, 0.24, side * 0.198], '#b3130f', { r: 0.005 });
    // Ladder rack.
    b.tube('metal', [[-0.48, 0.5, side * 0.14], [-0.48, 0.535, side * 0.14], [0.06, 0.535, side * 0.14], [0.06, 0.5, side * 0.14]], 0.006, '#aeb5b8', { n: 30 });
  });
  for (let i = 0; i < 7; i += 1) b.cyl('metal', 0.0045, 0.11, [-0.44 + i * 0.078, 0.55, 0.03], '#d3d7d8', { turn: [Math.PI / 2, 0, 0], n: 8 });
  [-0.025, 0.085].forEach((z) => b.box('metal', [0.62, 0.016, 0.01], [-0.2, 0.55, z], '#d3d7d8'));
  b.box('satin', [0.014, 0.05, w * 0.5], [l / 2 - 0.006, 0.135, 0], '#0c0e10', { r: 0.006 });
  b.box('satin', [0.02, 0.045, w * 0.88], [-l / 2 + 0.002, 0.09, 0], '#1b1f22', { r: 0.008 });
  b.tube('rubber', [[-l / 2 - 0.0015, 0.12, 0], [-l / 2 - 0.0015, 0.3, 0], [-l / 2 + 0.002, 0.44, 0]], 0.0016, '#050607', { n: 8 });
}

const VAN_NAMES = { repair: ['Nut & Bolt', 'Home Services', '#e2701b'], delivery: ['Town Post', 'Every shop, one van', '#2c6b6d'] };

export function Van({ speed = 0, delivery, ...rest }) {
  const [name, line, ink] = VAN_NAMES[delivery ? 'delivery' : 'repair'];
  const { l, w, r, axles } = VAN;
  return (
    <group {...rest}>
      <Contact size={[l * 1.16, w * 1.55]} />
      <Model id="van" make={van} />
      <Wheels places={axles.flatMap((x) => [[x, w / 2 - 0.017], [x, -w / 2 + 0.017]])} r={r} speed={speed} />
      {[1, -1].map((side) => <Sign key={side} id={`van-side-${name}`} w={0.48} h={0.11} at={[-0.24, 0.345, side * 0.2265]} turn={side > 0 ? 0 : Math.PI} tilt={0} glow={false} parts={[{ text: name, y: 0.34, size: 0.6, ink, font: 'round' }, { text: line, y: 0.8, size: 0.32, ink: '#22384f' }]} />)}
      <Sign {...plate('MH 02 NB 4410', '#f4c21c')} at={[l / 2 + 0.004, 0.09, 0]} turn={Math.PI / 2} />
    </group>
  );
}

/* ---------- Auto-rickshaw ---------- */

function rickshaw(b) {
  const [black, yellow] = ['#14171a', '#f2b400'];
  // Rear tub, floor and nose.
  b.box('paintwork', [0.25, 0.15, 0.305], [-0.175, 0.145, 0], black, { r: 0.035 });
  b.box('satin', [0.44, 0.018, 0.26], [0, 0.082, 0], '#24282b', { r: 0.006 });
  const cowl = range(0.055, 0.3, 14).map((x) => {
    const t = (x - 0.055) / 0.245;
    const wide = mix(0.143, 0.05, t ** 1.7);
    const [low, high] = [mix(0.074, 0.1, t), mix(0.232, 0.165, t ** 1.8)];
    return range(-1, 1, 18).map((s) => {
      const a = (s * Math.PI) / 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      return [x, mix(low, high, Math.abs(cos) ** 0.55), wide * Math.sign(sin) * Math.abs(sin) ** 0.5];
    });
  });
  cowl.push(cowl.at(-1).map(() => [0.306, 0.13, 0]));
  b.add('paintwork', skin(cowl), undefined, black);
  b.box('paintwork', [0.16, 0.008, 0.308], [-0.17, 0.2, 0], yellow, { r: 0.003 });

  // Canopy with rounded edges.
  const canopy = range(-0.325, 0.185, 22).map((x) => {
    const ends = Math.min(1, Math.min(x + 0.325, 0.185 - x) / 0.055);
    const lift = Math.sqrt(1 - (1 - Math.max(0, ends)) ** 2);
    return range(-1, 1, 22).map((s) => [x, 0.365 + 0.055 * lift * (1 - Math.abs(s) ** 5), s * 0.158]);
  });
  b.add('paintwork', skin(canopy), undefined, yellow);
  b.box('fabric', [0.012, 0.19, 0.3], [-0.302, 0.285, 0], '#1b1e20', { r: 0.004 });
  b.box('carglass', [0.014, 0.07, 0.17], [-0.304, 0.315, 0], '#1a2226', { r: 0.004 });
  [-1, 1].forEach((side) => {
    b.box('paintwork', [0.105, 0.19, 0.012], [-0.253, 0.285, side * 0.149], black, { r: 0.004 });
    b.tube('frame', [[0.09, 0.22, side * 0.142], [0.03, 0.3, side * 0.15], [0.02, 0.375, side * 0.15]], 0.006, black, { n: 12 });
    b.tube('frame', [[0.185, 0.215, side * 0.115], [0.155, 0.37, side * 0.135]], 0.007, black, { n: 4 });
    b.tube('metal', [[-0.19, 0.2, side * 0.153], [-0.12, 0.25, side * 0.153], [-0.03, 0.25, side * 0.153], [0.02, 0.2, side * 0.15]], 0.0045, '#b9c0c4', { n: 18 });
    b.box('lamp', [0.012, 0.03, 0.03], [-0.302, 0.135, side * 0.115], '#b3130f', { r: 0.004 });
    b.box('lamp', [0.012, 0.014, 0.03], [-0.302, 0.17, side * 0.115], '#e0861a', { r: 0.003 });
    b.box('satin', [0.008, 0.032, 0.022], [0.19, 0.29, side * 0.165], '#15181a', { r: 0.004 });
    b.tube('frame', [[0.178, 0.25, side * 0.122], [0.19, 0.275, side * 0.162]], 0.003, '#15181a', { n: 3, sides: 5 });
  });
  b.box('glass', [0.004, 0.15, 0.235], [0.171, 0.293, 0], '#ffffff', { turn: [0, 0, 0.19] });
  b.box('frame', [0.012, 0.012, 0.25], [0.186, 0.216, 0], black);
  b.tube('rubber', [[0.182, 0.225, 0.03], [0.176, 0.29, -0.05]], 0.0025, '#0a0c0d', { n: 3, sides: 4 });
  // Seats, bars and meter.
  b.box('fabric', [0.12, 0.05, 0.25], [-0.2, 0.225, 0], '#6d2c22', { r: 0.016 });
  b.box('fabric', [0.035, 0.12, 0.25], [-0.272, 0.285, 0], '#6d2c22', { r: 0.012 });
  b.box('fabric', [0.09, 0.03, 0.12], [-0.005, 0.2, 0], '#22262a', { r: 0.01 });
  b.box('satin', [0.07, 0.11, 0.11], [-0.005, 0.135, 0], '#1b1e20');
  b.tube('frame', [[0.11, 0.25, -0.085], [0.13, 0.262, 0], [0.11, 0.25, 0.085]], 0.006, '#15181a', { n: 12 });
  b.box('satin', [0.03, 0.045, 0.04], [0.14, 0.3, -0.11], '#c8402b', { r: 0.005 });
  // Headlamp and mudguard.
  b.cyl('metal', 0.032, 0.03, [0.288, 0.168, 0], '#cfd4d7', { turn: [0, 0, Math.PI / 2], n: 26 });
  b.cyl('lamp', 0.026, 0.034, [0.29, 0.168, 0], '#fff8e4', { turn: [0, 0, Math.PI / 2], n: 26 });
  b.ring('paintwork', 0.062, 0.017, [0.245, 0.052, 0], black, { arc: Math.PI * 0.9, n: 22, turn: [0, 0, 0.16] });
}

const Rickshaw = ({ speed = 0, ...rest }) => (
  <group {...rest}>
    <Contact size={[0.78, 0.46]} />
    <Model id="auto" make={rickshaw} />
    <Wheels places={[[0.245, 0], [-0.195, 0.128], [-0.195, -0.128]]} r={0.05} width={0.036} speed={speed * 1.4} />
    <Sign {...plate('MH 03 AR 118', '#f4c21c')} at={[-0.311, 0.115, 0]} turn={-Math.PI / 2} />
  </group>
);

/* ---------- Motorcycle ---------- */

function motorcycle(b) {
  const [red, dark, chrome] = ['#a51d1a', '#1b1f22', '#cdd2d5'];
  const [rear, front] = [[-0.165, 0.074], [0.175, 0.074]];
  // Frame, swing arm and fork.
  b.tube('frame', [[0.095, 0.225, 0], [0.06, 0.13, 0], [0.03, 0.062, 0], [-0.06, 0.062, 0], [-0.085, 0.13, 0]], 0.008, dark, { n: 30 });
  b.tube('frame', [[0.095, 0.225, 0], [0, 0.2, 0], [-0.1, 0.19, 0], [-0.23, 0.205, 0]], 0.008, dark, { n: 24 });
  [-1, 1].forEach((side) => {
    b.tube('frame', [[-0.06, 0.085, side * 0.022], [rear[0], rear[1], side * 0.028]], 0.0065, dark, { n: 4 });
    b.tube('metal', [[-0.135, 0.19, side * 0.036], [rear[0] + 0.006, rear[1] + 0.012, side * 0.034]], 0.009, chrome, { n: 4, sides: 10 });
    b.tube('metal', [[0.098, 0.232, side * 0.026], [front[0], front[1], side * 0.026]], 0.0072, chrome, { n: 4, sides: 10 });
    b.tube('satin', [[0.14, 0.148, side * 0.026], [front[0], front[1], side * 0.026]], 0.0105, dark, { n: 4, sides: 10 });
    b.tube('metal', [[0.092, 0.26, side * 0.05], [0.088, 0.3, side * 0.085]], 0.0022, dark, { n: 3, sides: 5 });
    b.cyl('satin', 0.017, 0.006, [0.086, 0.31, side * 0.09], dark, { turn: [0, 0, Math.PI / 2], n: 16 });
    b.cyl('metal', 0.0145, 0.007, [0.0845, 0.31, side * 0.09], '#e6eef2', { turn: [0, 0, Math.PI / 2], n: 16 });
    b.ball('lamp', 0.0085, [0.125, 0.225, side * 0.048], '#ee9420', { n: 10 });
    b.ball('lamp', 0.0085, [-0.235, 0.195, side * 0.045], '#ee9420', { n: 10 });
    b.cyl('rubber', 0.0055, 0.05, [-0.02, 0.07, side * 0.055], dark, { turn: [Math.PI / 2, 0, 0], n: 8 });
    b.cyl('rubber', 0.0085, 0.032, [0.062, 0.268, side * 0.088], '#0d0f10', { turn: [Math.PI / 2, side * -0.25, 0], n: 12 });
  });
  b.tube('metal', [[0.06, 0.268, -0.09], [0.085, 0.268, -0.04], [0.098, 0.255, 0], [0.085, 0.268, 0.04], [0.06, 0.268, 0.09]], 0.005, chrome, { n: 30 });
  // Tank, seat and tail.
  const body = (from, to, sizes) => skin(range(from, to, 20).map((x) => {
    const t = (x - from) / (to - from);
    const [middle, tall, wide] = sizes(t);
    return range(0, 1, 22).map((s) => [x, middle + Math.cos(s * Math.PI * 2) * tall * (Math.cos(s * Math.PI * 2) < 0 ? 0.62 : 1), Math.sin(s * Math.PI * 2) * wide]);
  }));
  const tank = curve([[0, 0.012], [0.12, 0.034], [0.6, 0.045], [0.88, 0.036], [1, 0.004]]);
  b.add('paintwork', body(-0.028, 0.105, (t) => [mix(0.208, 0.226, t), tank(t), tank(t) * 0.94]), undefined, red);
  b.cyl('metal', 0.0115, 0.006, [0.045, 0.268, 0], chrome, { n: 16 });
  const saddle = curve([[0, 0.012], [0.12, 0.02], [0.45, 0.018], [0.8, 0.022], [1, 0.006]]);
  b.add('fabric', body(-0.225, -0.018, (t) => [mix(0.232, 0.212, t), saddle(t), 0.034 + Math.sin(t * Math.PI) * 0.008]), undefined, '#17191b');
  b.add('paintwork', body(-0.262, -0.06, (t) => [mix(0.212, 0.186, t), 0.008 + Math.sin(t * Math.PI) * 0.016, 0.018 + Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5) * 0.018]), undefined, red);
  b.box('lamp', [0.012, 0.018, 0.036], [-0.262, 0.212, 0], '#b3130f', { r: 0.004 });
  b.tube('metal', [[-0.15, 0.235, 0.044], [-0.245, 0.245, 0.034], [-0.262, 0.247, 0], [-0.245, 0.245, -0.034], [-0.15, 0.235, -0.044]], 0.004, chrome, { n: 24 });
  // Engine with cooling fins, exhaust.
  b.box('metal', [0.115, 0.06, 0.062], [-0.018, 0.094, 0], '#8d9498', { r: 0.014 });
  b.cyl('metal', 0.027, 0.075, [-0.03, 0.094, 0], '#a7adb1', { turn: [Math.PI / 2, 0, 0], n: 22 });
  for (let i = 0; i < 7; i += 1) b.box('metal', [0.056 - i * 0.0012, 0.004, 0.058], [0.022 + i * 0.0032, 0.13 + i * 0.0085, 0], '#7c8286', { turn: [0, 0, -0.32] });
  b.tube('metal', [[0.048, 0.155, 0.012], [0.075, 0.12, 0.03], [0.045, 0.058, 0.04], [-0.06, 0.05, 0.046]], 0.0082, '#b7a88d', { n: 30, sides: 10 });
  b.tube('metal', [[-0.06, 0.05, 0.046], [-0.14, 0.066, 0.05], [-0.26, 0.098, 0.052]], 0.0165, chrome, { n: 14, sides: 14 });
  b.box('satin', [0.06, 0.05, 0.075], [-0.09, 0.145, 0], dark, { r: 0.01 });
  // Mudguards, chain, headlamp, stand.
  b.ring('paintwork', 0.084, 0.011, [front[0], front[1], 0], red, { arc: Math.PI * 0.62, turn: [0, 0, 0.75], n: 22 });
  b.ring('satin', 0.086, 0.012, [rear[0], rear[1], 0], dark, { arc: Math.PI * 0.6, turn: [0, 0, 1.35], n: 22 });
  b.box('satin', [0.115, 0.02, 0.006], [-0.105, 0.078, -0.036], dark, { r: 0.002 });
  b.cyl('satin', 0.031, 0.034, [0.132, 0.238, 0], dark, { turn: [0, 0, Math.PI / 2], top: 0.022, n: 26 });
  b.cyl('metal', 0.0325, 0.006, [0.15, 0.238, 0], chrome, { turn: [0, 0, Math.PI / 2], n: 26 });
  b.cyl('lamp', 0.0275, 0.008, [0.1505, 0.238, 0], '#fff8e4', { turn: [0, 0, Math.PI / 2], n: 26 });
}

function spokedWheel(b) {
  const r = 0.074;
  const tyre = once('tyre:bike', () => new LatheGeometry([[0.8, -0.011], [0.93, -0.0125], [1, -0.005], [1, 0.005], [0.93, 0.0125], [0.8, 0.011]].map(([k, y]) => new Vector2(r * k, y)), 44).rotateX(Math.PI / 2));
  b.add('rubber', tyre, undefined, '#1a1c1e');
  b.ring('metal', r * 0.79, 0.0055, [0, 0, 0], '#cdd2d5', { n: 44 });
  b.cyl('metal', 0.012, 0.044, [0, 0, 0], '#a7adb1', { turn: [Math.PI / 2, 0, 0], n: 16 });
  b.cyl('metal', 0.036, 0.002, [0, 0, -0.018], '#8d9498', { turn: [Math.PI / 2, 0, 0], n: 28 });
  for (let i = 0; i < 18; i += 1) {
    const a = (i / 18) * Math.PI * 2;
    const tip = a + (i % 2 ? 0.3 : -0.3);
    b.tube('metal', [[Math.cos(a) * 0.011, Math.sin(a) * 0.011, i % 4 < 2 ? 0.014 : -0.014], [Math.cos(tip) * r * 0.78, Math.sin(tip) * r * 0.78, 0]], 0.0011, '#cdd2d5', { n: 2, sides: 4 });
  }
}

const Motorcycle = ({ speed = 0, ...rest }) => (
  <group {...rest}>
    <Contact size={[0.54, 0.2]} />
    <Model id="bike" make={motorcycle} />
    <Wheels places={[[-0.165, 0], [0.175, 0]]} r={0.074} speed={speed * 1.1} id="wheel-spoked" make={spokedWheel} />
    <Sign {...plate('MH 01 BK 77', '#f4f4f0')} w={0.06} h={0.024} id="plate-bike" at={[-0.271, 0.165, 0]} turn={-Math.PI / 2} />
  </group>
);

export function Vehicle({ kind, ...rest }) {
  if (kind === 'Bike') return <Motorcycle {...rest} />;
  if (kind === 'Auto') return <Rickshaw {...rest} />;
  if (kind === 'Van') return <Van delivery {...rest} />;
  return <Car kind={CARS[kind] ? kind : 'Taxi'} {...rest} />;
}

/** Length and height of each kind, so a close-up can fill the picture. */
export const sizeOf = (kind) => ({ Bike: [0.5, 0.33], Auto: [0.66, 0.42], Van: [1.14, 0.55], Mini: [0.87, 0.37], SUV: [1.1, 0.46] })[kind] || [CARS[kind]?.l || 1, 0.38];
