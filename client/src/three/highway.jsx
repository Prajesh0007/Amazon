import { AdditiveBlending, BufferGeometry, CanvasTexture, CatmullRomCurve3, Float32BufferAttribute, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Vector3 } from 'three';
import { once, page, seeded } from './materials';
import { planter } from './outlets';

/*
 * The motorways behind the landmarks: twelve lanes with a planted middle, two flyovers and a loop. The vehicles
 * on them are real ones, driven by cars.jsx. A lane is 0.86 wide, three and a half metres.
 */
const LANE = 0.86;
const WAYS = {
  main: { lanes: 10, middle: 1.1, points: [[210, 0, -8], [105, 0, -17], [50, 0, -27], [12, 0, -31.5], [-24, 0, -31], [-64, 0, -26], [-125, 0, -25], [-210, 0, -42]] },
  over: { lanes: 4, middle: 0.4, points: [[170, 0, -40], [104, 0.4, -36], [74, 1.9, -36], [48, 2.4, -46], [35, 2.1, -64], [31, 0.7, -94], [34, 0, -170]] },
  west: { lanes: 4, middle: 0.4, points: [[-190, 0, -8], [-108, 0.5, -16], [-74, 2.1, -32], [-52, 2.4, -50], [-45, 1.1, -80], [-50, 0, -170]] },
  loop: { lanes: 2, middle: 0, oneWay: true, points: [[86, 0.02, -15], [70, 0.12, -13.5], [57, 0.5, -9.5], [53, 1, -2.5], [60, 1.4, 1.5], [68, 1.7, -4], [71, 2, -16], [70, 2.05, -30], [62, 2.25, -40.5]] },
};
const NAMES = Object.keys(WAYS);
const wideOf = ({ lanes, middle }) => lanes * LANE + middle + 0.8; // With a hard shoulder on both sides.
const LIFT = { main: 0.004, over: 0.03, west: 0.03, loop: 0.05 };

const curveOf = (name) => once(`way:${name}`, () => new CatmullRomCurve3(WAYS[name].points.map((point) => new Vector3(...point)), false, 'catmullrom', 0.5));
/** The curve as evenly spaced posts, each with its place, the way ahead and the way to its right. Looking them up is all a car has to do. */
const postsOf = (name) => once(`posts:${name}`, () => {
  const curve = curveOf(name);
  const long = curve.getLength();
  const count = Math.round(long / 1.2);
  const posts = Array.from({ length: count + 1 }, (_, i) => {
    const [at, way] = [curve.getPointAt(i / count), curve.getTangentAt(i / count)];
    const flat = Math.hypot(way.x, way.z);
    return { x: at.x, y: Math.max(0, at.y) + LIFT[name], z: at.z, ax: way.x / flat, az: way.z / flat, rise: Math.atan2(way.y, flat) };
  });
  return { long, count, posts };
});
const beside = ({ x, y, z, ax, az }, off, up = 0) => [x - az * off, y + up, z + ax * off];

/** A strip along the road between two distances from its middle. u counts metres along it, v goes across. */
function ribbon(name, from, to, up = 0, { drop = 0, tile } = {}) {
  const { posts, count, long } = postsOf(name);
  const [positions, normals, uvs, index] = [[], [], [], []];
  posts.forEach((post, i) => {
    positions.push(...beside(post, from, up), ...beside(post, to, up - drop));
    const n = drop ? [-post.az * Math.sign(to || from), 0, post.ax * Math.sign(to || from)] : [0, 1, 0];
    normals.push(...n, ...n);
    const u = (i / count) * long;
    if (tile) uvs.push(u / tile, from / tile, u / tile, to / tile);
    else uvs.push(u, 0, u, 1);
    if (i < count) {
      const n0 = i * 2;
      if (drop && from < 0) index.push(n0, n0 + 2, n0 + 1, n0 + 1, n0 + 2, n0 + 3);
      else index.push(n0, n0 + 1, n0 + 2, n0 + 1, n0 + 3, n0 + 2);
    }
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  return geometry;
}

/** Tarmac, decks, crash barriers, a planted middle, pillars, and signs over the road. */
export function motorway(b) {
  NAMES.forEach((name) => {
    const way = WAYS[name];
    const half = wideOf(way) / 2;
    const { posts, count } = postsOf(name);
    b.add('road', ribbon(name, -half, half), undefined, '#d9dadb');
    // Verges on the ground, the side of the deck in the air.
    b.add('concrete', ribbon(name, half, half + 0.22, 0.012), undefined, '#cfcabd');
    b.add('concrete', ribbon(name, -half - 0.22, -half, 0.012), undefined, '#cfcabd');
    if (name !== 'main') [half + 0.22, -half - 0.22].forEach((edge) => b.add('concrete', ribbon(name, edge, edge, 0.02, { drop: 0.34 }), undefined, '#c9c4b8'));
    const rail = (off, up) => posts.filter((_, i) => i % 3 === 0).map((post) => beside(post, off, up));
    [-1, 1].forEach((side) => {
      const off = side * (half + 0.1);
      b.tube('metal', rail(off, 0.13), 0.022, '#c6cccf', { n: Math.round(count / 1.5), sides: 4 });
      b.tube('metal', rail(off, 0.19), 0.016, '#c6cccf', { n: Math.round(count / 1.5), sides: 4 });
    });
    posts.forEach((post, i) => {
      if (Math.abs(post.x) > 130 || post.z < -130) return;
      const turn = Math.atan2(-post.az, post.ax);
      if (i % 4 === 0) [-1, 1].forEach((side) => b.box('metal', [0.03, 0.2, 0.03], beside(post, side * (half + 0.12), 0.1), '#aeb5b8'));
      if (name !== 'main' && post.y > 0.55 && i % 7 === 0) {
        b.box('concrete', [0.5, 0.2, half * 1.7], [post.x, post.y - 0.22, post.z], '#c4bfb2', { turn: [0, turn, 0] });
        b.box('concrete', [0.42, post.y - 0.3, 0.9], [post.x, (post.y - 0.3) / 2, post.z], '#c4bfb2', { r: 0.12, turn: [0, turn, 0] });
      }
      if (way.middle > 1 && i % 5 === 0) b.group([post.x, post.y, post.z], turn, () => planter(b, [0, 0, 0], [5.4, 0.1, way.middle - 0.42], { pot: '#d8d2c4', plant: 0.13 }));
      else if (way.middle && way.middle < 1 && i % 2 === 0) b.box('concrete', [2.46, 0.17, 0.1], [post.x, post.y + 0.08, post.z], '#d3cec1', { r: 0.02, turn: [0, turn, 0] });
    });
    if (name === 'main') [0.36, 0.44, 0.55, 0.63].forEach((t) => gantry(b, posts[Math.round(count * t)], half));
  });
}

/** Steel over the whole road, with blue boards for each direction. The words on them are in ROAD_SIGNS. */
function gantry(b, post, half) {
  b.group([post.x, 0, post.z], Math.atan2(-post.az, post.ax), () => {
    [-1, 1].forEach((side) => b.box('metal', [0.14, 2, 0.14], [0, 1, side * (half + 0.4)], '#b9c0c3'));
    [1.75, 1.98].forEach((y) => b.box('metal', [0.09, 0.05, half * 2 + 0.8], [0, y, 0], '#b9c0c3'));
    for (let z = -half; z < half; z += 0.55) b.box('metal', [0.04, 0.3, 0.03], [0, 1.86, z + 0.27], '#b9c0c3', { turn: [0.9, 0, 0] });
    [-1, 1].forEach((side) => b.box('satin', [0.05, 0.86, half * 0.82], [side * -0.09, 1.72, side * half * 0.5], '#0d4f9c', { r: 0.015 }));
  });
}
const BOARDS = [['Marina', 'Old Town'], ['City Centre', 'Beach Road'], ['Harbour Mall', 'Airport'], ['Marina', 'Lake Park']];
/** The letters on the gantries, as signs for <Sign>: each faces the cars that drive towards it. */
export const roadSigns = () => once('road-signs', () => [0.36, 0.44, 0.55, 0.63].flatMap((t, n) => {
  const { posts, count } = postsOf('main');
  const post = posts[Math.round(count * t)];
  const half = wideOf(WAYS.main) / 2;
  const turn = Math.atan2(-post.az, post.ax);
  return [-1, 1].map((side) => {
    const [x, , z] = beside(post, side * half * 0.5);
    return { id: `road-sign-${n}${side}`, w: half * 0.8, h: 0.82, at: [x - post.ax * side * 0.125, 1.72, z - post.az * side * 0.125], turn: turn - side * (Math.PI / 2), board: '#0d4f9c', parts: [{ text: BOARDS[n][side > 0 ? 0 : 1], y: 0.36, size: 0.36 }, { text: side > 0 ? '↑  ↑' : '↑  exit 2 km', y: 0.76, size: 0.24, weight: 600 }] };
  });
}));

/** Painted lines: solid at the edges, dashed between the lanes, worn a little by the traffic. */
const lines = (lanes, middle) => {
  const wide = lanes * LANE + middle + 0.8;
  const texture = new CanvasTexture(page(256, 1024, (pen, w, h) => {
    const random = seeded(lanes * 91);
    const line = (off, dashed, color = '#f4f4ef') => {
      const y = (0.5 + off / wide) * h;
      const thick = (0.055 / wide) * h;
      pen.fillStyle = color;
      pen.fillRect(0, y - thick / 2, dashed ? w * 0.42 : w, thick);
    };
    const side = lanes / 2;
    [-1, 1].forEach((half) => {
      for (let n = 1; n < side; n += 1) line(half * (middle / 2 + n * LANE), true);
      line(half * (middle / 2 + side * LANE), false);
      if (middle) line(half * (middle / 2 + 0.03), false, '#f0c63c');
    });
    if (!middle) line(0, true);
    pen.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 900; i += 1) { pen.globalAlpha = 0.25 + random() * 0.4; pen.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 2); }
  }));
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(1 / 2.6, 1);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 16;
  return new MeshStandardMaterial({ map: texture, transparent: true, depthWrite: false, roughness: 0.65, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
};
/** Warm light lying on the tarmac, stronger under each pair of lamps. */
const shine = () => {
  const texture = new CanvasTexture(page(256, 128, (pen, w, h) => {
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, w, h);
    const pool = pen.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.52);
    pool.addColorStop(0, '#ffd9a8');
    pool.addColorStop(0.55, '#7d5836');
    pool.addColorStop(1, '#2c1d12');
    pen.fillStyle = pool;
    pen.fillRect(0, 0, w, h);
  }));
  texture.wrapS = RepeatWrapping;
  texture.repeat.set(1 / 6, 1);
  texture.colorSpace = SRGBColorSpace;
  return new MeshBasicMaterial({ map: texture, transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
};

export const RoadPaint = ({ night }) => NAMES.map((name) => {
  const { lanes, middle } = WAYS[name];
  const half = wideOf(WAYS[name]) / 2;
  const strip = once(`paint:${name}`, () => ribbon(name, -half, half, 0.004));
  return (
    <group key={name}>
      <mesh geometry={strip} material={once(`lines:${lanes},${middle}`, () => lines(lanes, middle))} renderOrder={1} receiveShadow />
      {night && <mesh geometry={strip} material={once('road-shine', shine)} renderOrder={2} />}
    </group>
  );
});

/** Tall lamps with two arms, down the middle: [x, z, turn, size, height]. */
export const roadLamps = () => once('road-lamps', () => NAMES.flatMap((name) => {
  const { posts } = postsOf(name);
  const off = WAYS[name].middle ? 0 : wideOf(WAYS[name]) / 2 + 0.16;
  return posts.filter((post, i) => i % 5 === 2 && Math.abs(post.x) < 135 && post.z > -140).map((post) => {
    const [x, y, z] = beside(post, off);
    return [x, z, Math.atan2(-post.az, post.ax), 1, y];
  });
}));
export function mast(b) {
  b.cyl('frame', 0.05, 0.12, [0, 0.06, 0], '#8d969a', { n: 10 });
  b.cyl('frame', 0.026, 2.7, [0, 1.35, 0], '#8d969a', { top: 0.016, n: 8 });
  [-1, 1].forEach((side) => {
    b.tube('frame', [[0, 2.62, 0], [0, 2.76, side * 0.2], [0, 2.78, side * 0.62]], 0.013, '#8d969a', { n: 8, sides: 5 });
    b.box('frame', [0.09, 0.03, 0.26], [0, 2.78, side * 0.74], '#8d969a');
    b.box('lamp', [0.07, 0.012, 0.22], [0, 2.76, side * 0.74], '#ffb869');
  });
}

/** Everyone on the motorways: { kind, paint, at(time) => [x, y, z, turn, climb] }. Trucks and buses keep to the slow lanes. */
export const motorists = () => once('motorists', () => {
  const random = seeded(311);
  const paints = ['white', 'white', 'white', 'silver', 'silver', 'black', 'black', 'grey', 'gold', 'blue', 'red', 'taxi', 'taxi'];
  return NAMES.flatMap((name) => {
    const { lanes, middle, oneWay } = WAYS[name];
    const { posts, count, long } = postsOf(name);
    const side = lanes / 2;
    return Array.from({ length: lanes }, (_, lane) => {
      const forward = oneWay || lane >= side;
      const place = lane >= side ? lane - side : side - 1 - lane; // Counted from the middle of the road.
      const off = (lane >= side ? 1 : -1) * (middle / 2 + (place + 0.5) * LANE);
      const slow = place === side - 1;
      const speed = (slow ? 3 : 3.9 + (side - place) * 0.28) * (oneWay ? 0.7 : 1);
      // Everyone in a lane goes at the same speed, so nobody ever drives through the car in front.
      const gaps = [];
      for (let s = random() * 6; s < long - 4; s += 4.2 + random() ** 2 * 13) gaps.push(s);
      return gaps.map((from) => {
        const pick = random();
        const kind = slow && pick < 0.24 ? 'truck' : slow && pick < 0.36 ? 'bus' : 'car';
        return {
          kind,
          paint: paints[Math.floor(random() * paints.length)],
          at: (time) => {
            let s = (from + time * speed) % long;
            if (!forward) s = long - s;
            const spot = Math.min(count - 0.001, (s / long) * count);
            const [post, next, part] = [posts[Math.floor(spot)], posts[Math.floor(spot) + 1], spot % 1];
            const [ax, az] = [post.ax + (next.ax - post.ax) * part, post.az + (next.az - post.az) * part];
            return [post.x + (next.x - post.x) * part - az * off, post.y + (next.y - post.y) * part, post.z + (next.z - post.z) * part + ax * off, Math.atan2(-az, ax) + (forward ? 0 : Math.PI), forward ? post.rise : -post.rise];
          },
        };
      });
    }).flat();
  });
});

/** Whether a spot lies on a motorway, so that nothing is built there. */
export const onRoad = (x, z, room = 1.5) => NAMES.some((name) => { const near = room + wideOf(WAYS[name]) / 2 + 0.6; return postsOf(name).posts.some((post) => Math.abs(post.x - x) < near && Math.abs(post.z - z) < near && Math.hypot(post.x - x, post.z - z) < near); });
