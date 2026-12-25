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
function shellOf({ l, w, belt, sill, crown = 0.012 }, fine = true) {
  const plan = (x) => 1 - 0.16 * Math.max(0, (Math.abs(x) - l * 0.31) / (l * 0.19)) ** 2;
  const half = (x) => (w / 2) * plan(x);
  const section = (x, k = 1, across = 1) => {
    const [y0, y1, hw] = [sill(x), belt(x), half(x)];
    const middle = (y0 + y1) / 2;
    const side = (fine ? HEIGHTS : [0, 0.4, 0.84, 1]).map((t) => [mix(y0, y1, t), hw * SIDE(t)]);
    const edge = hw * SIDE(1);
    const top = (fine ? [0.8, 0.55, 0.28, 0] : [0]).map((t) => [y1 + crown * (1 - t * t), edge * t]);
    const right = [...side, ...top].map(([y, z]) => [x, middle + (y - middle) * k, z * across]);
    return acrossFrom(right);
  };
  const end = l / 2 - 0.028;
  const rounding = (fine ? [0, 22, 45, 66, 82] : [0, 62]).map((degrees) => (degrees * Math.PI) / 180);
  const cap = (side) => rounding.map((a) => {
    const at = section(side * end, 1 - (1 - Math.cos(a)) * 0.22, 1 - (1 - Math.cos(a)) * 0.12);
    return at.map(([, y, z]) => [side * (end + Math.sin(a) * 0.028), y, z]);
  });
  const close = (side) => {
    const y = (sill(side * end) + belt(side * end)) / 2;
    return section(side * end).map(() => [side * (l / 2 + 0.001), y, 0]);
  };
  const rows = [close(-1), ...cap(-1).reverse(), ...range(-end, end, fine ? 56 : 9).slice(1, -1).map((x) => section(x)), ...cap(1), close(1)];
  return { geometry: skin(rows), half };
}

/** Glass cabin, painted roof and pillars. */
function cabin(b, { belt, line, from, to, half, paint, roof, pillar }, fine = true) {
  const peak = Math.max(...range(from, to, 40).map(line));
  const rise = (x) => Math.max(0, line(x) - belt(x));
  const highest = Math.max(...range(from, to, 40).map(rise));
  const profile = fine ? [[0, 0.875], [0.3, 0.84], [0.62, 0.765], [0.86, 0.69], [0.96, 0.62], [1, 0.48], [1.02, 0.25], [1.025, 0]] : [[0, 0.875], [0.86, 0.69], [1, 0.48], [1.025, 0]];
  const rows = range(from, to, fine ? 48 : 8).map((x) => {
    const right = profile.map(([t, k]) => [x, belt(x) - 0.012 + (rise(x) + 0.012) * t, half(x) * mix(0.875, k, Math.min(1, rise(x) / highest))]);
    return acrossFrom(right);
  });
  b.add('carglass', skin(rows), undefined, '#11171b');

  const flatPart = range(from, to, 200).filter((x) => line(x) > belt(x) + (peak - belt(x)) * 0.93);
  const cover = range(flatPart[0], flatPart.at(-1), fine ? 20 : 2).map((x) => {
    const right = (fine ? [[0.84, 0.7], [0.93, 0.668], [1, 0.57], [1.03, 0.32], [1.04, 0]] : [[0.8, 0.73], [1.03, 0.58], [1.08, 0]]).map(([t, k]) => [x, belt(x) + rise(x) * t + 0.004, half(x) * k + 0.002]);
    return acrossFrom(right);
  });
  b.add('paintwork', skin(cover), undefined, roof);
  if (!fine) return;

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

const VAN_NAMES = { repair: ['Fixmate', 'Home services', '#e2701b'], delivery: ['Melon Post', 'Every shop, one van', '#2c6b6d'] };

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

/*
 * The compact three-wheeler of Indian cities: green below, yellow above, 2.63 m long, 1.3 m wide and 1.7 m tall on
 * 8-inch steel wheels. A flat cab with a wrapped windscreen, twin lamps in black frames and a guard over the front wheel.
 */
const AUTO = { green: '#0b6b45', deep: '#095a3a', yellow: '#f4b223', black: '#121516', steel: '#c4cace', wheel: 0.052, axle: [0.262, -0.215] };

function autoWheel(b) {
  const r = AUTO.wheel;
  const tyre = once('tyre:auto', () => new LatheGeometry([[0.6, -0.0125], [0.84, -0.0145], [0.965, -0.0125], [1, -0.0075], [1.005, 0], [1, 0.0075], [0.965, 0.0125], [0.84, 0.0145], [0.6, 0.0125]].map(([k, y]) => new Vector2(r * k, y)), 48).rotateX(Math.PI / 2));
  b.add('rubber', tyre, undefined, '#191b1c');
  // Tread blocks round the edge.
  for (let i = 0; i < 36; i += 1) { const a = (i / 36) * Math.PI * 2; [-1, 1].forEach((side) => b.box('rubber', [0.0022, 0.0045, 0.0062], [Math.cos(a + side * 0.04) * r, Math.sin(a + side * 0.04) * r, side * 0.0052], '#121314', { turn: [0, 0, a] })); }
  const flat = [Math.PI / 2, 0, 0];
  [-1, 1].forEach((side) => {
    b.ring('metal', r * 0.61, 0.0023, [0, 0, side * 0.0118], AUTO.steel, { n: 40 });
    b.cyl('metal', side > 0 ? r * 0.36 : r * 0.6, 0.004, [0, 0, side * 0.0075], '#aab1b5', { top: side > 0 ? r * 0.6 : r * 0.36, turn: flat, n: 36 });
    b.cyl('metal', r * 0.36, 0.003, [0, 0, side * 0.0095], '#b8bec2', { turn: flat, n: 28 });
    b.ball('metal', r * 0.17, [0, 0, side * 0.012], '#8f979b', { scale: [1, 1, 0.55], n: 16 });
    for (let i = 0; i < 4; i += 1) { const a = (i / 4) * Math.PI * 2 + 0.4; b.cyl('metal', 0.0024, 0.004, [Math.cos(a) * r * 0.27, Math.sin(a) * r * 0.27, side * 0.0122], '#5f676b', { turn: flat, n: 6 }); }
  });
}

function rickshaw(b) {
  const { green, deep, yellow, black, steel, wheel: r, axle } = AUTO;
  /** Round the front of the cab from one door to the other, at one height. */
  const ahead = curve([[0.07, 0.196], [0.11, 0.236], [0.17, 0.246], [0.235, 0.236], [0.264, 0.228], [0.408, 0.19]]);
  const half = curve([[0.07, 0.112], [0.1, 0.138], [0.15, 0.152], [0.2, 0.157], [0.264, 0.157], [0.408, 0.15]]);
  const across = (y, out = 0) => range(-1, 1, 36).map((s) => { const a = (s * Math.PI) / 2; return [ahead(y) + out - 0.125 * (1 - Math.cos(a) ** 0.5), y, Math.sign(s) * Math.abs(Math.sin(a)) ** 0.62 * (half(y) + out)]; });
  b.add('paintwork', skin(range(0.07, 0.236, 22).map((y) => across(y))), undefined, green);
  b.add('paintwork', skin(range(0.236, 0.268, 6).map((y) => across(y, 0.0012))), undefined, yellow);
  b.tube('rubber', across(0.2365, 0.002), 0.0014, '#0b0d0e', { n: 60, sides: 5 });
  b.tube('paintwork', across(0.268, 0.0005), 0.0042, yellow, { n: 60, sides: 8 });
  // Windscreen: wrapped glass in a rubber, inside a yellow frame.
  const pane = (y, out) => across(y, out).slice(6, -6);
  b.add('glass', skin(range(0.276, 0.398, 8).map((y) => pane(y, -0.003))), undefined, '#ffffff');
  b.tube('rubber', pane(0.275, -0.001), 0.0034, black, { n: 50, sides: 6 });
  b.tube('rubber', pane(0.399, -0.001), 0.0034, black, { n: 50, sides: 6 });
  [-1, 1].forEach((side) => {
    const corner = (y, k, out) => { const row = across(y, out); return row[side > 0 ? row.length - 1 - k : k]; };
    b.tube('rubber', range(0.275, 0.399, 6).map((y) => corner(y, 6, -0.001)), 0.0034, black, { n: 10, sides: 6 });
    b.add('paintwork', skin(range(0.266, 0.406, 8).map((y) => { const row = across(y, 0); return side > 0 ? row.slice(-7) : row.slice(0, 7); })), undefined, yellow);
    b.tube('paintwork', range(0.266, 0.404, 6).map((y) => corner(y, 0, 0)), 0.0052, yellow, { n: 12, sides: 8 });
    b.tube('satin', range(0.075, 0.266, 6).map((y) => corner(y, 0, 0)), 0.0036, deep, { n: 12, sides: 6 });

    // A lamp and an indicator in a black frame, on each side of the centre panel.
    const tilt = [0, side * -0.3, 0];
    b.box('satin', [0.02, 0.048, 0.088], [0.234, 0.19, side * 0.09], black, { r: 0.008, turn: tilt });
    b.cyl('metal', 0.0195, 0.008, [0.2492, 0.19, side * 0.0715], steel, { turn: [0, side * -0.3, -Math.PI / 2], n: 32 });
    b.cyl('lamp', 0.0172, 0.006, [0.2532, 0.19, side * 0.0728], '#fdf8ea', { top: 0.0135, turn: [0, side * -0.3, -Math.PI / 2], n: 32 });
    b.box('lamp', [0.006, 0.027, 0.031], [0.2378, 0.19, side * 0.1135], '#f07c12', { r: 0.003, turn: tilt });

    // Driver's door line, the step, and the ribbed panel in front of the passengers.
    b.box('paintwork', [0.062, 0.1, 0.01], [0.082, 0.125, side * 0.1535], green, { r: 0.004 });
    b.box('paintwork', [0.075, 0.13, 0.012], [-0.022, 0.14, side * 0.152], green, { r: 0.005 });
    for (let i = 0; i < 4; i += 1) b.box('paintwork', [0.05, 0.005, 0.004], [-0.022, 0.112 + i * 0.016, side * 0.1585], deep, { r: 0.0018 });
    b.box('paintwork', [0.3, 0.02, 0.014], [0.01, 0.078, side * 0.147], green, { r: 0.006 });
    b.box('rubber', [0.1, 0.004, 0.026], [-0.105, 0.089, side * 0.138], '#1b1e20');
    // Posts, grab rail, mirrors.
    b.tube('metal', [[-0.052, 0.2, side * 0.152], [-0.05, 0.3, side * 0.154], [-0.05, 0.392, side * 0.152]], 0.0042, steel, { n: 8, sides: 10 });
    b.tube('satin', [[0.15, 0.292, side * 0.156], [0.185, 0.302, side * 0.176], [0.196, 0.318, side * 0.186]], 0.0032, black, { n: 10, sides: 8 });
    b.box('satin', [0.012, 0.044, 0.026], [0.196, 0.34, side * 0.188], black, { r: 0.0055 });
    b.box('metal', [0.001, 0.036, 0.02], [0.1895, 0.34, side * 0.188], '#e2ebef', { r: 0.0004 });
  });
  // The black panel in the middle: a third lamp over the grille.
  b.add('satin', skin(range(0.158, 0.232, 6).map((y) => { const w = mix(0.024, 0.036, (y - 0.158) / 0.074); return range(-1, 1, 8).map((s) => [ahead(y) + 0.0035 - 0.004 * s * s, y, s * w]); })), undefined, black);
  b.cyl('metal', 0.021, 0.01, [0.2435, 0.206, 0], steel, { turn: [0, 0, -Math.PI / 2], n: 34 });
  b.cyl('lamp', 0.0186, 0.007, [0.248, 0.206, 0], '#fdf8ea', { top: 0.0145, turn: [0, 0, -Math.PI / 2], n: 34 });
  for (let i = 0; i < 4; i += 1) b.box('metal', [0.003, 0.0028, 0.034 - i * 0.002], [0.2495, 0.18 - i * 0.006, 0], '#8b9296');
  b.box('metal', [0.0016, 0.007, 0.016], [0.2335, 0.2525, 0], '#8a7434', { r: 0.0006 });
  [[-0.012, 0.055], [0.045, 0.1]].forEach(([from, to]) => { b.tube('satin', [[0.2235, 0.272, from], [0.212, 0.318, (from + to) / 2 + 0.008], [0.203, 0.352, to]], 0.0018, '#0a0c0d', { n: 8, sides: 5 }); });

  // The guard over the front wheel, wide and rolled like a hood, and the wheel's arm and spring.
  const guard = range(0.12, 2.62, 22).map((a) => range(-1, 1, 14).map((s) => { const far = r + 0.021 - 0.016 * Math.abs(s) ** 3; return [axle[0] + Math.cos(a) * far * 1.12, r + 0.006 + Math.sin(a) * far, s * (0.033 + 0.012 * Math.sin(a))]; }));
  b.add('paintwork', skin(guard), undefined, green);
  [-1, 1].forEach((side) => b.tube('paintwork', guard.map((row) => row[side > 0 ? 14 : 0]), 0.0022, deep, { n: 40, sides: 6 }));
  b.tube('satin', [[0.206, 0.092, 0.034], [0.225, 0.058, 0.034], [axle[0], r, 0.03]], 0.0072, '#23282a', { n: 12, sides: 8 });
  b.cyl('metal', 0.0055, 0.066, [0.238, 0.09, 0.037], '#cfd5d8', { turn: [0, 0, 0.36], n: 14 });
  for (let i = 0; i < 8; i += 1) b.ring('satin', 0.0095, 0.002, [0.2495 - i * 0.0031, 0.062 + i * 0.0078, 0.037], '#1a1d1f', { turn: [Math.PI / 2, -0.36, 0], n: 18 });
  b.box('rubber', [0.004, 0.036, 0.07], [0.196, 0.056, 0], '#141617', { r: 0.001 });

  // Floor, and the rounded tub at the back over the engine and wheels.
  b.box('satin', [0.36, 0.012, 0.28], [0.01, 0.08, 0], '#1d2123', { r: 0.004 });
  const tub = range(-0.332, -0.155, 20).map((x) => {
    const end = Math.min(1, (x + 0.332) / 0.045);
    const round = Math.sqrt(1 - (1 - end) ** 2);
    const [wide, low] = [0.124 + 0.036 * round, mix(0.1, 0.078, round)];
    const side = [[low, 0.95], [low + 0.012, 1], [0.15, 1.004], [0.2, 0.998], [0.224, 0.975], [0.229, 0.9]].map(([y, k]) => [x, y, wide * k]);
    return [...side.map(([px, y, z]) => [px, y, -z]), ...side.reverse()];
  });
  b.add('paintwork', skin([tub[0].map(([, , z]) => [-0.333, 0.165, z * 0.2]), ...tub, tub.at(-1).map(([, , z]) => [-0.154, 0.165, z * 0.2])]), undefined, green);
  [-1, 1].forEach((side) => {
    for (let i = 0; i < 4; i += 1) b.box('paintwork', [0.105, 0.0042, 0.003], [-0.222, 0.166 + i * 0.0135, side * 0.1608], deep, { r: 0.0014 });
    // The flared arch.
    const arch = (far, z) => range(0.06, Math.PI - 0.06, 20).map((a) => [axle[1] + Math.cos(a) * far * 1.08, r + Math.sin(a) * far, side * z]);
    b.add('paintwork', skin([arch(r + 0.024, 0.156), arch(r + 0.02, 0.168), arch(r + 0.009, 0.1715), arch(r + 0.005, 0.166)]), undefined, green);
    b.box('rubber', [0.004, 0.048, 0.036], [-0.288, 0.062, side * 0.14], '#141617', { r: 0.001 });
    b.box('satin', [0.006, 0.052, 0.027], [-0.327, 0.168, side * 0.112], black, { r: 0.003 });
    [[0.181, '#c3160f', 0.017], [0.163, '#f07c12', 0.012], [0.15, '#f4f4ee', 0.007]].forEach(([y, color, tall]) => b.box('lamp', [0.004, tall, 0.021], [-0.3305, y, side * 0.112], color, { r: 0.002 }));
  });

  // The hood: solid over the driver, waxed canvas behind, rolled down the back in one piece.
  const path = [[-0.333, 0.226], [-0.3385, 0.28], [-0.337, 0.34], [-0.325, 0.385], [-0.292, 0.408], [-0.22, 0.418], [-0.12, 0.4235], [0, 0.4245], [0.1, 0.42], [0.165, 0.412], [0.198, 0.401]];
  const hood = path.map(([x, y], i) => {
    const [a, c] = [path[Math.max(0, i - 1)], path[Math.min(path.length - 1, i + 1)]];
    const long = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const [nx, ny] = [-(c[1] - a[1]) / long, (c[0] - a[0]) / long];
    return range(-1, 1, 30).map((s) => { const drop = 0.034 * Math.abs(s) ** 6; const pinch = i > 7 ? 1 - (i - 7) * 0.012 : 1; return [x - nx * drop - (i > 8 ? 0.03 * Math.abs(s) ** 3 * (i - 8) : 0), y - ny * drop, s * 0.1605 * pinch]; });
  });
  b.add('hood', skin(hood), undefined, yellow);
  [-0.05, -0.16, -0.27].forEach((x) => b.tube('hood', range(-1, 1, 24).map((s) => [x, 0.4252 - (x < -0.2 ? 0.0125 : x < -0.1 ? 0.0032 : 0) - 0.034 * Math.abs(s) ** 6, s * 0.1612]), 0.0022, '#dd9d17', { n: 50, sides: 6 }));
  [-1, 1].forEach((side) => {
    const behind = curve([[0.228, -0.333], [0.3, -0.338], [0.355, -0.334], [0.39, -0.318]]);
    const edge = curve([[0.228, -0.19], [0.3, -0.182], [0.39, -0.165]]);
    b.add('hood', skin(range(0.228, 0.392, 14).map((y) => range(0, 1, 8).map((k) => [mix(behind(y), edge(y), k), y, side * (0.158 + 0.0024 * Math.sin(k * Math.PI) + 0.0009 * Math.sin(y * 260))]))), undefined, yellow);
    b.tube('hood', range(0.228, 0.39, 8).map((y) => [edge(y), y, side * 0.1595]), 0.0026, '#dd9d17', { n: 16, sides: 6 });
    b.tube('hood', [[-0.165, 0.391, side * 0.1605], [0, 0.391, side * 0.1605], [0.1, 0.388, side * 0.157]], 0.003, '#dd9d17', { n: 20, sides: 6 });
  });
  b.box('satin', [0.003, 0.066, 0.15], [-0.3385, 0.318, 0], black, { r: 0.001 });
  b.box('metal', [0.003, 0.054, 0.136], [-0.3395, 0.318, 0], '#dfe9ec', { r: 0.001 });

  // Black ribbed seats, the bars and the meter.
  const seat = (x, y, long, wide, tall, color = '#1b1e21') => {
    b.box('fabric', [long, 0.034, wide], [x, y, 0], color, { r: 0.013 });
    b.box('fabric', [0.026, tall, wide], [x - long / 2 - 0.004, y + tall / 2 + 0.008, 0], color, { r: 0.012, turn: [0, 0, 0.1] });
    for (let z = -wide / 2 + 0.016; z < wide / 2 - 0.01; z += 0.016) { b.box('fabric', [0.003, tall * 0.84, 0.0022], [x - long / 2 + 0.0095, y + tall / 2 + 0.008, z], '#0a0c0d', { turn: [0, 0, 0.1] }); b.box('fabric', [long * 0.86, 0.002, 0.0022], [x, y + 0.0172, z], '#0a0c0d'); }
  };
  seat(0.03, 0.19, 0.085, 0.16, 0.1);
  b.box('paintwork', [0.09, 0.09, 0.17], [0.026, 0.13, 0], green, { r: 0.008 });
  seat(-0.215, 0.243, 0.1, 0.28, 0.115);
  b.tube('frame', [[0.178, 0.11, 0], [0.14, 0.248, 0]], 0.0085, '#22272a', { n: 4, sides: 10 });
  b.tube('frame', [[0.108, 0.262, -0.082], [0.138, 0.258, -0.03], [0.138, 0.258, 0.03], [0.108, 0.262, 0.082]], 0.0052, '#22272a', { n: 20, sides: 8 });
  [-1, 1].forEach((side) => b.tube('rubber', [[0.114, 0.262, side * 0.07], [0.098, 0.263, side * 0.098]], 0.0076, '#0d0f10', { n: 3, sides: 10 }));
  b.box('satin', [0.03, 0.044, 0.034], [0.165, 0.292, -0.11], '#22272a', { r: 0.004 });
  b.box('lamp', [0.002, 0.013, 0.023], [0.149, 0.301, -0.11], '#ff5a3a');
  // The back: engine slats and a steel bumper.
  for (let i = 0; i < 6; i += 1) b.box('satin', [0.004, 0.0042, 0.11], [-0.334, 0.137 + i * 0.0105, 0], '#07452c');
  b.tube('metal', [[-0.312, 0.09, -0.138], [-0.346, 0.09, -0.112], [-0.35, 0.09, 0], [-0.346, 0.09, 0.112], [-0.312, 0.09, 0.138]], 0.0052, steel, { n: 40, sides: 10 });
  b.tube('metal', [[-0.25, 0.064, 0.05], [-0.32, 0.064, 0.056], [-0.345, 0.061, 0.057]], 0.0072, '#7a7470', { n: 10, sides: 12 });
}

const Rickshaw = ({ speed = 0, ...rest }) => (
  <group {...rest}>
    <Contact size={[0.76, 0.44]} />
    <Model id="auto" make={rickshaw} />
    <Wheels places={[[AUTO.axle[0], 0], [AUTO.axle[1], 0.143], [AUTO.axle[1], -0.143]]} r={AUTO.wheel} speed={speed * 1.4} id="wheel-auto" make={autoWheel} />
    <Sign {...plate('MH 03 AR 118', '#f4c21c')} at={[-0.3375, 0.119, 0]} turn={-Math.PI / 2} />
  </group>
);

/* ---------- Motorcycle ---------- */

/* A 350 cc Indian roadster: 2.05 m long, matt charcoal and black, on fat 17-inch cast wheels with a lime line round the rims. */
const BIKE = { tank: '#4b5054', dark: '#141718', soft: '#26292b', lime: '#c9e020', r: 0.079, rear: -0.17, front: 0.172 };

function motorcycle(b) {
  const { tank: grey, dark, soft, lime, r, rear, front } = BIKE;
  const sideways = [Math.PI / 2, 0, 0];
  const ahead = [0, 0, -Math.PI / 2];
  /** A body with a shaped cross-section at each point of its length: [middle height, height above, height below, half width, squareness]. */
  const hull = (from, to, shape, n = 26) => skin(range(from, to, n).map((x) => {
    const [middle, up, down, wide, square = 0.8] = shape((x - from) / (to - from));
    return range(0, 1, 30).map((s) => { const a = s * Math.PI * 2; const [c, d] = [Math.cos(a), Math.sin(a)]; return [x, middle + Math.sign(c) * Math.abs(c) ** square * (c > 0 ? up : down), Math.sign(d) * Math.abs(d) ** square * wide]; });
  }));

  // Frame.
  b.tube('frame', [[0.103, 0.236, 0], [0.084, 0.17, 0], [0.07, 0.1, 0], [0.056, 0.066, 0]], 0.0085, dark, { n: 20, sides: 10 });
  b.cyl('frame', 0.0145, 0.056, [0.108, 0.236, 0], dark, { turn: [0, 0, 0.42], n: 18 });
  [-1, 1].forEach((side) => {
    b.tube('frame', [[0.056, 0.066, side * 0.014], [-0.01, 0.056, side * 0.03], [-0.075, 0.062, side * 0.032], [-0.094, 0.12, side * 0.032], [-0.086, 0.19, side * 0.03]], 0.0062, dark, { n: 28, sides: 8 });
    b.tube('frame', [[-0.07, 0.19, side * 0.028], [-0.15, 0.2, side * 0.031], [-0.215, 0.222, side * 0.024]], 0.0058, dark, { n: 16, sides: 8 });
    // Swing arm, twin shocks with their springs showing.
    b.box('satin', [0.112, 0.016, 0.01], [(rear - 0.07) / 2 - 0.004, 0.081, side * 0.036], dark, { r: 0.004 });
    b.cyl('satin', 0.0058, 0.1, [-0.158, 0.143, side * 0.041], '#0c0e0f', { turn: [0, 0, 0.22], n: 14 });
    for (let i = 0; i < 11; i += 1) b.ring('satin', 0.0102, 0.0021, [-0.1465 - i * 0.0019, 0.188 - i * 0.0082, side * 0.041], '#2f3335', { turn: [Math.PI / 2, 0.22, 0], n: 18 });
    b.cyl('satin', 0.0072, 0.03, [-0.148, 0.186, side * 0.041], '#3a3f42', { turn: [0, 0, 0.22], n: 14 });
    // Fat fork with rubber gaiters.
    b.tube('metal', [[0.103, 0.258, side * 0.036], [0.112, 0.236, side * 0.036]], 0.0066, '#b9c0c4', { n: 3, sides: 14 });
    for (let i = 0; i < 9; i += 1) b.ring('rubber', 0.0092, 0.0036, [0.1175 + i * 0.00265, 0.2235 - i * 0.0085, side * 0.036], '#111314', { turn: [Math.PI / 2, 0.3, 0], n: 18 });
    b.tube('satin', [[0.14, 0.15, side * 0.036], [front, r, side * 0.036]], 0.0105, dark, { n: 4, sides: 14 });
    // Wide bars, round mirrors, orange lamps on stalks.
    b.tube('rubber', [[0.066, 0.296, side * 0.078], [0.056, 0.2935, side * 0.108]], 0.0082, '#0b0d0e', { n: 3, sides: 12 });
    b.tube('satin', [[0.08, 0.297, side * 0.07], [0.079, 0.292, side * 0.1]], 0.0022, '#33383b', { n: 4, sides: 6 });
    b.box('satin', [0.018, 0.016, 0.016], [0.072, 0.298, side * 0.066], dark, { r: 0.004 });
    b.tube('satin', [[0.074, 0.304, side * 0.068], [0.068, 0.33, side * 0.084], [0.06, 0.348, side * 0.1]], 0.0025, dark, { n: 12, sides: 6 });
    b.cyl('satin', 0.0178, 0.008, [0.06, 0.36, side * 0.106], dark, { turn: ahead, n: 28 });
    b.cyl('metal', 0.0156, 0.0015, [0.0558, 0.36, side * 0.106], '#dfe8ec', { turn: ahead, n: 28 });
    b.tube('satin', [[0.128, 0.228, side * 0.034], [0.132, 0.227, side * 0.058]], 0.0024, dark, { n: 3, sides: 6 });
    b.cyl('satin', 0.0098, 0.012, [0.13, 0.227, side * 0.066], dark, { turn: ahead, n: 18 });
    b.ball('lamp', 0.0088, [0.137, 0.227, side * 0.066], '#f5790c', { scale: [0.7, 1, 1], n: 14 });
    b.tube('satin', [[-0.232, 0.21, side * 0.014], [-0.246, 0.207, side * 0.046]], 0.0022, dark, { n: 3, sides: 6 });
    b.ball('lamp', 0.0085, [-0.25, 0.207, side * 0.052], '#f5790c', { scale: [0.8, 1, 1], n: 14 });
    // Pegs.
    b.cyl('rubber', 0.0066, 0.034, [-0.045, 0.076, side * 0.068], '#101213', { turn: sideways, n: 12 });
    b.box('satin', [0.036, 0.007, 0.006], [-0.028, 0.076, side * 0.05], '#2c3133', { r: 0.002 });
    // Triangular side panel with its lime badge.
    const panel = [[-0.052, 0.196], [-0.128, 0.202], [-0.136, 0.18], [-0.1, 0.128], [-0.062, 0.124], [-0.046, 0.158]];
    const mid = [-0.09, 0.166];
    const ringOf = (k, z) => { const pts = panel.map(([x, y]) => [mid[0] + (x - mid[0]) * k, mid[1] + (y - mid[1]) * k]); return [...pts, pts[0]].flatMap(([x, y], i, all) => (i < all.length - 1 ? range(0, 1, 4).slice(0, -1).map((q) => [mix(x, all[i + 1][0], q), mix(y, all[i + 1][1], q), side * z]) : [[x, y, side * z]])); };
    b.add('satin', skin([ringOf(1, 0.03), ringOf(1.02, 0.036), ringOf(0.92, 0.0405), ringOf(0.02, 0.0425)]), undefined, soft);
    b.box('lamp', [0.034, 0.0045, 0.0008], [-0.088, 0.181, side * 0.0427], lime, { turn: [0, 0, -0.06] });
  });
  [[0.114, 0.258], [0.129, 0.206]].forEach(([x, y]) => b.box('satin', [0.032, 0.01, 0.09], [x, y, 0], dark, { r: 0.004, turn: [0, 0, -0.32] }));
  b.tube('satin', [[0.066, 0.296, -0.078], [0.088, 0.298, -0.052], [0.108, 0.28, -0.024], [0.11, 0.276, 0], [0.108, 0.28, 0.024], [0.088, 0.298, 0.052], [0.066, 0.296, 0.078]], 0.0054, dark, { n: 40, sides: 10 });

  // The teardrop tank: high and round in front, slim at the knees, with a swirl and a lime line.
  const up = curve([[0, 0.006], [0.12, 0.02], [0.45, 0.041], [0.75, 0.047], [0.93, 0.03], [1, 0.005]]);
  const wide = curve([[0, 0.013], [0.12, 0.025], [0.42, 0.041], [0.72, 0.051], [0.92, 0.037], [1, 0.006]]);
  b.add('tankpaint', hull(-0.05, 0.106, (t) => [mix(0.212, 0.232, t), up(t), 0.017 + 0.013 * Math.sin(t * Math.PI), wide(t), 0.86], 36), undefined, grey);
  [-1, 1].forEach((side) => {
    const on = (t, high) => { const w = wide(t) * Math.max(0, 1 - Math.abs(high) ** 2.2) ** 0.45; return [mix(-0.05, 0.106, t), mix(0.212, 0.232, t) + high * up(t), side * (w + 0.0006)]; };
    b.tube('satin', range(0, 1, 40).map((k) => { const a = k * Math.PI * 3.1; const far = 0.05 + k * 0.17; return on(0.62 + Math.cos(a) * far, 0.26 + Math.sin(a) * far * 1.7); }), 0.0021, '#25292b', { n: 90, sides: 5 });
    b.box('lamp', [0.03, 0.0052, 0.0008], [0.036, 0.2165, side * 0.0475], lime, { turn: [0, side * -0.12, 0.12] });
    b.box('rubber', [0.036, 0.024, 0.0035], [-0.022, 0.209, side * 0.031], '#101213', { r: 0.0016, turn: [0, side * -0.26, 0] });
  });
  b.cyl('satin', 0.0135, 0.006, [0.05, 0.2755, 0], '#1b1e20', { turn: [0, 0, -0.06], n: 26 });
  b.cyl('metal', 0.005, 0.0075, [0.05, 0.277, 0], '#7d868a', { n: 14 });

  // One-piece seat that rises towards the short tail.
  const pad = curve([[0, 0.004], [0.08, 0.017], [0.4, 0.023], [0.62, 0.019], [0.9, 0.014], [1, 0.003]]);
  b.add('fabric', hull(-0.226, -0.036, (t) => [curve([[0, 0.244], [0.4, 0.236], [0.68, 0.221], [1, 0.222]])(t), pad(t), 0.013, 0.027 + 0.017 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.86), 0.72], 36), undefined, '#17191b');
  for (let i = 0; i < 6; i += 1) b.tube('fabric', range(-1, 1, 12).map((s) => [-0.188 + i * 0.016, 0.262 - i * 0.0022 - 0.012 * Math.abs(s) ** 4, s * 0.034]), 0.0011, '#08090a', { n: 20, sides: 4 });
  b.add('satin', hull(-0.248, -0.12, (t) => [mix(0.226, 0.205, t), 0.005 + 0.009 * Math.sin(Math.min(1, t * 1.6) * Math.PI * 0.5), 0.005 + 0.008 * t, 0.012 + 0.019 * Math.sin(Math.min(1, t * 1.8) * Math.PI * 0.5), 0.74], 20), undefined, soft);
  b.cyl('satin', 0.0135, 0.014, [-0.25, 0.224, 0], dark, { turn: ahead, n: 24 });
  b.cyl('lamp', 0.0112, 0.004, [-0.2585, 0.224, 0], '#c3160f', { turn: ahead, n: 24 });
  b.box('satin', [0.06, 0.003, 0.03], [-0.262, 0.178, 0], dark, { turn: [0, 0, 1.1], r: 0.001 });

  // Engine: a tall black single with bright fin edges, round covers.
  b.box('satin', [0.12, 0.056, 0.052], [-0.018, 0.092, 0], '#1c2022', { r: 0.016 });
  b.box('satin', [0.07, 0.036, 0.062], [-0.052, 0.114, 0], '#202426', { r: 0.013 });
  [-1, 1].forEach((side) => {
    b.cyl('satin', 0.031, 0.012, [0.004, 0.092, side * 0.033], '#1a1d1f', { turn: sideways, n: 36 });
    b.cyl('metal', 0.0312, 0.0016, [0.004, 0.092, side * 0.0395], '#5c6468', { turn: sideways, n: 36 });
    b.cyl('satin', 0.0275, 0.004, [0.004, 0.092, side * 0.041], '#16191a', { turn: sideways, n: 36 });
    b.cyl('satin', 0.022, 0.012, [-0.054, 0.096, side * 0.033], '#1d2123', { turn: sideways, n: 28 });
    for (let i = 0; i < 6; i += 1) { const a = (i / 6) * Math.PI * 2; b.cyl('metal', 0.0019, 0.003, [0.004 + Math.cos(a) * 0.0288, 0.092 + Math.sin(a) * 0.0288, side * 0.0408], '#8b9296', { turn: sideways, n: 6 }); }
  });
  const leaning = [0, 0, -0.2];
  b.box('satin', [0.05, 0.078, 0.046], [0.018, 0.15, 0], '#15181a', { turn: leaning, r: 0.004 });
  for (let i = 0; i < 9; i += 1) { b.box('satin', [0.068, 0.0036, 0.07], [0.0105 + i * 0.0014, 0.124 + i * 0.0072, 0], '#1b1f21', { turn: leaning, r: 0.0014 }); b.box('metal', [0.0688, 0.0009, 0.0708], [0.0106 + i * 0.0014, 0.1256 + i * 0.0072, 0], '#6b7377', { turn: leaning }); }
  b.box('satin', [0.056, 0.02, 0.056], [0.0265, 0.193, 0], '#1b1f21', { turn: leaning, r: 0.007 });
  b.cyl('satin', 0.0135, 0.04, [-0.03, 0.166, 0], '#111314', { turn: [0, 0, 1.3], n: 20 });
  b.box('satin', [0.052, 0.06, 0.05], [-0.082, 0.156, 0], dark, { r: 0.01 });
  b.box('satin', [0.012, 0.05, 0.05], [0.082, 0.122, 0], '#111314', { turn: [0, 0, -0.16], r: 0.003 });

  // A black pipe along the bottom into a short, fat silencer.
  b.tube('satin', [[0.05, 0.176, 0.02], [0.084, 0.162, 0.034], [0.092, 0.112, 0.042], [0.066, 0.06, 0.046], [0, 0.05, 0.05], [-0.075, 0.056, 0.054]], 0.0094, '#22262a', { n: 46, sides: 14 });
  b.tube('satin', [[-0.07, 0.056, 0.054], [-0.1, 0.064, 0.059], [-0.165, 0.086, 0.063], [-0.216, 0.105, 0.064]], 0.0186, dark, { n: 20, sides: 22 });
  b.tube('satin', [[-0.105, 0.074, 0.078], [-0.16, 0.0935, 0.081], [-0.198, 0.107, 0.081]], 0.0068, '#33383b', { n: 10, sides: 8 });
  b.cyl('metal', 0.0105, 0.005, [-0.2185, 0.106, 0.064], '#4c5457', { turn: [0, 0, Math.PI / 2 - 0.35], n: 18 });

  // Short guards that hug the tyres.
  b.ring('satin', r + 0.011, 0.0165, [front, r, 0], dark, { arc: Math.PI * 0.52, turn: [0, 0, 0.72], n: 30 });
  [-1, 1].forEach((side) => b.tube('satin', [[front - 0.018, r + 0.02, side * 0.032], [front - 0.036, r + 0.077, side * 0.02]], 0.0028, dark, { n: 3, sides: 6 }));
  b.ring('satin', r + 0.012, 0.0175, [rear, r, 0], '#101213', { arc: Math.PI * 0.44, turn: [0, 0, 0.98], n: 26 });
  b.box('satin', [0.132, 0.03, 0.007], [-0.108, 0.084, -0.046], dark, { r: 0.004 });
  b.tube('satin', [[-0.045, 0.058, -0.04], [-0.068, 0.018, -0.066], [-0.078, 0.004, -0.074]], 0.004, '#2a2f32', { n: 8, sides: 8 });
  // The front brake: its caliper and hose.
  b.box('satin', [0.026, 0.03, 0.013], [front - 0.024, r + 0.022, 0.03], '#2b2f31', { r: 0.004, turn: [0, 0, 0.7] });
  b.box('lamp', [0.006, 0.006, 0.001], [front - 0.024, r + 0.022, 0.037], '#c3160f');
  b.tube('rubber', [[0.066, 0.3, 0.07], [0.12, 0.272, 0.056], [0.15, 0.176, 0.046], [front - 0.018, r + 0.036, 0.034]], 0.0021, '#0b0d0e', { n: 24, sides: 6 });

  // Round headlamp in a black shell, and one large dial with a small one beside it.
  b.add('satin', hull(0.112, 0.156, (t) => { const s = 0.018 + 0.019 * Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5); return [0.244, s, s, s, 1]; }, 14), undefined, dark);
  b.ring('satin', 0.0355, 0.0034, [0.157, 0.244, 0], '#1d2022', { turn: [0, Math.PI / 2, 0], n: 44 });
  b.cyl('lamp', 0.0335, 0.004, [0.1565, 0.244, 0], '#f4f8ff', { turn: ahead, n: 44 });
  b.ring('metal', 0.0215, 0.0016, [0.1592, 0.244, 0], '#8b9296', { turn: [0, Math.PI / 2, 0], n: 36 });
  b.box('metal', [0.0014, 0.0026, 0.062], [0.1592, 0.244, 0], '#8b9296');
  [[0.022, 0.012], [0.0135, -0.026]].forEach(([size, z]) => { b.cyl('satin', size, 0.016, [0.112, 0.293, z], dark, { turn: [0, 0, 0.62], n: 30 }); b.cyl('metal', size * 0.86, 0.0014, [0.1072, 0.3, z], '#e8edee', { turn: [0, 0, 0.62], n: 30 }); });
}

/** A cast black wheel with ten slim spokes, a lime line on the rim and a fat tyre. `disc` is the front one, with the brake. */
const bikeWheel = (disc) => (b) => {
  const { r, lime } = BIKE;
  const wide = disc ? 0.0148 : 0.0178;
  const sideways = [Math.PI / 2, 0, 0];
  const tyre = once(`tyre:bike:${wide}`, () => new LatheGeometry([[0.72, -0.62], [0.8, -0.98], [0.89, -1], [0.955, -0.74], [0.99, -0.36], [1, 0], [0.99, 0.36], [0.955, 0.74], [0.89, 1], [0.8, 0.98], [0.72, 0.62]].map(([k, y]) => new Vector2(r * k, y * wide)), 60).rotateX(Math.PI / 2));
  b.add('rubber', tyre, undefined, '#141617');
  for (let i = 0; i < 40; i += 1) { const a = (i / 40) * Math.PI * 2; b.box('rubber', [0.0012, 0.0026, wide * 0.95], [Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99, (i % 2 ? 1 : -1) * wide * 0.36], '#090a0b', { turn: [(i % 2 ? 1 : -1) * 0.5, 0, a] }); }
  b.cyl('satin', r * 0.735, wide * 1.35, [0, 0, 0], '#16191a', { turn: sideways, open: true, n: 52 });
  [-1, 1].forEach((side) => {
    b.ring('satin', r * 0.71, 0.0034, [0, 0, side * wide * 0.66], '#1b1e20', { n: 56 });
    b.ring('lamp', r * 0.742, 0.0011, [0, 0, side * wide * 0.72], lime, { n: 60 });
  });
  for (let i = 0; i < 10; i += 1) {
    const a = Math.floor(i / 2) * ((Math.PI * 2) / 5) + (i % 2 ? 0.2 : -0.2);
    b.box('satin', [r * 0.6, 0.0058, 0.0085], [Math.cos(a) * r * 0.42, Math.sin(a) * r * 0.42, 0], '#1d2123', { turn: [0, 0, a - (i % 2 ? 0.13 : -0.13)], r: 0.0022 });
  }
  b.cyl('satin', 0.017, 0.034, [0, 0, 0], '#202426', { turn: sideways, n: 26 });
  b.cyl('metal', 0.0055, 0.074, [0, 0, 0], '#9aa1a5', { turn: sideways, n: 12 });
  const size = disc ? 0.039 : 0.032;
  b.ring('metal', size, 0.0058, [0, 0, 0.0205], '#c6cccf', { n: 44 });
  for (let i = 0; i < 16; i += 1) { const a = (i / 16) * Math.PI * 2; b.cyl('satin', 0.0015, 0.0124, [Math.cos(a) * size, Math.sin(a) * size, 0.0205], '#1a1d1f', { turn: sideways, n: 6 }); }
  if (!disc) b.ring('metal', 0.028, 0.0026, [0, 0, -0.0265], '#7a6c49', { n: 36 });
};

const Motorcycle = ({ speed = 0, ...rest }) => (
  <group {...rest}>
    <Contact size={[0.56, 0.2]} />
    <Model id="bike" make={motorcycle} />
    <Wheels places={[[BIKE.rear, 0]]} r={BIKE.r} speed={speed * 1.1} id="wheel-bike-rear" make={bikeWheel(false)} />
    <Wheels places={[[BIKE.front, 0]]} r={BIKE.r} speed={speed * 1.1} id="wheel-bike-front" make={bikeWheel(true)} />
    <Sign {...plate('MH 01 BK 77', '#f4f4f0')} w={0.058} h={0.024} id="plate-bike" at={[-0.279, 0.165, 0]} turn={-Math.PI / 2} tilt={0} />
  </group>
);

const wheelsOn = (b, places, r, make) => places.forEach(([x, z]) => b.group([x, r, z], 0, () => make(b)));
/** One vehicle with its wheels as a single model. `paint` replaces its own colour. */
export const standing = (kind, paint) => (b) => {
  if (kind === 'Auto') { rickshaw(b); wheelsOn(b, [[AUTO.axle[0], 0], [AUTO.axle[1], 0.143], [AUTO.axle[1], -0.143]], AUTO.wheel, autoWheel); return; }
  if (kind === 'Bike') { motorcycle(b); wheelsOn(b, [[BIKE.rear, 0]], BIKE.r, bikeWheel(false)); wheelsOn(b, [[BIKE.front, 0]], BIKE.r, bikeWheel(true)); return; }
  const spec = CARS[kind];
  car(b, paint ? { ...spec, paint, roof: paint } : spec);
  wheelsOn(b, spec.axles.flatMap((x) => [[x, spec.w / 2 - 0.017], [x, -spec.w / 2 + 0.017]]), spec.r, (one) => wheel(one, spec.r, 0.052));
};

/** The same car from the same outlines, with a tenth of the points, for when it is further away. */
export const lite = (kind, paint) => (b) => {
  const spec = CARS[kind];
  const { l, w, r, axles, lift = 0 } = spec;
  const [belt, line, sill] = [curve(spec.belt), curve(spec.line), sillOf(l, lift)];
  const { geometry, half } = shellOf({ l, w, belt, sill }, false);
  b.add('paintwork', geometry, undefined, paint || spec.paint);
  cabin(b, { belt, line, from: spec.line[0][0], to: spec.line.at(-1)[0], half, roof: paint || spec.roof }, false);
  axles.forEach((x) => [-1, 1].forEach((side) => {
    b.cyl('rubber', r, 0.05, [x, r, side * (w / 2 - 0.02)], '#1a1c1e', { turn: [Math.PI / 2, 0, 0], n: 9 });
    b.cyl('rubber', r * 0.62, 0.054, [x, r, side * (w / 2 - 0.02)], '#a9afb2', { turn: [Math.PI / 2, 0, 0], n: 6 });
  }));
  [-1, 1].forEach((side) => {
    b.box('lamp', [0.03, 0.026, 0.09], [l / 2 - 0.02, belt(l / 2 - 0.05) - 0.026, side * w * 0.315], '#f6fbff');
    b.box('lamp', [0.03, 0.032, 0.095], [-l / 2 + 0.014, belt(-l / 2 + 0.05) - 0.03, side * w * 0.33], '#b3130f');
  });
};

export function Vehicle({ kind, ...rest }) {
  if (kind === 'Bike') return <Motorcycle {...rest} />;
  if (kind === 'Auto') return <Rickshaw {...rest} />;
  if (kind === 'Van') return <Van delivery {...rest} />;
  return <Car kind={CARS[kind] ? kind : 'Taxi'} {...rest} />;
}

/** Length and height of each kind, so a close-up can fill the picture. */
export const sizeOf = (kind) => ({ Bike: [0.52, 0.375], Auto: [0.66, 0.425], Van: [1.14, 0.55], Mini: [0.87, 0.37], SUV: [1.1, 0.46] })[kind] || [CARS[kind]?.l || 1, 0.38];
