import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { skin } from './Builder';
import { Contact, Model } from './Model';

/*
 * People, 1.7 m tall, which is 0.425 here. They face +z. The clothes change, the body is the same.
 */
const HIP = 0.205;
const KNEE = 0.1;
const LOOKS = [
  { top: '#54708a', bottom: '#2b3138', skin: '#a9744f', hair: '#1d1714' },
  { top: '#e8e2d4', bottom: '#e8e2d4', skin: '#8f5f3f', hair: '#17120f', hem: 0.12 },
  { top: '#9c4a3f', bottom: '#9c4a3f', skin: '#b98360', hair: '#1a1412', hem: 0.018, bun: true, sash: '#d6b565' },
  { top: '#c9a04a', bottom: '#3c4650', skin: '#7d5135', hair: '#120e0c' },
  { top: '#4a6a3b', bottom: '#4a6a3b', skin: '#c08b67', hair: '#241a15', hem: 0.05, bun: true },
  { top: '#e2701b', bottom: '#27343f', skin: '#96663f', hair: '#15110f', cap: '#e2701b' },
  { top: '#f7f9f8', bottom: '#3d608b', skin: '#ad7a56', hair: '#1c1613' },
  { top: '#2f3438', bottom: '#2f3438', skin: '#8a5a3c', hair: '#15110e', cap: '#8a6a34' },
];

const ring = ([y, wide, deep]) => Array.from({ length: 17 }, (_, i) => [Math.cos((i / 16) * Math.PI * 2) * wide, y, Math.sin((i / 16) * Math.PI * 2) * deep]);

const body = (look) => (b) => {
  const { top, bottom, hem } = look;
  // Longer clothes start at the hem and widen towards it.
  const skirt = hem === undefined ? [] : [[hem, 0.05 + (HIP - hem) * 0.09, 0.042 + (HIP - hem) * 0.08], [(hem + HIP) / 2, 0.045, 0.036]];
  b.add('fabric', skin([...skirt, [HIP - 0.012, 0.037, 0.028], [0.25, 0.031, 0.024], [0.3, 0.039, 0.028], [0.335, 0.043, 0.024], [0.349, 0.03, 0.019], [0.356, 0.013, 0.013]].map(ring)), undefined, top);
  if (hem === undefined) b.cyl('matte', 0.033, 0.03, [0, HIP + 0.004, 0], bottom, { top: 0.032, n: 18 });
  if (look.sash) b.tube('fabric', [[-0.036, 0.215, 0.022], [0.004, 0.29, 0.031], [0.036, 0.345, 0.012], [0.034, 0.3, -0.026], [0.03, 0.17, -0.036]], 0.0085, look.sash, { n: 18, sides: 6 });
  b.cyl('matte', 0.0115, 0.03, [0, 0.366, 0], look.skin, { n: 12 });
  b.ball('matte', 0.0235, [0, 0.397, 0.002], look.skin, { scale: [0.88, 1.12, 0.98], n: 18 });
  b.ball('matte', 0.004, [0, 0.395, 0.026], look.skin, { n: 8 });
  b.ball('matte', 0.0252, [0, 0.404, -0.004], look.hair, { scale: [0.93, 1, 0.98], n: 18 });
  if (look.bun) b.ball('matte', 0.012, [0, 0.404, -0.031], look.hair, { n: 12 });
  if (look.cap) {
    b.ball('fabric', 0.0265, [0, 0.411, -0.001], look.cap, { scale: [0.94, 0.82, 1], n: 18 });
    b.box('fabric', [0.036, 0.003, 0.026], [0, 0.413, 0.031], look.cap, { r: 0.001 });
  }
};
const thigh = (look) => (b) => {
  b.cyl('fabric', 0.0125, HIP - KNEE, [0, -(HIP - KNEE) / 2, 0], look.bottom, { top: 0.0175, n: 12 });
  b.ball('fabric', 0.013, [0, -(HIP - KNEE), 0], look.bottom, { n: 10 });
};
const shin = (look) => (b) => {
  b.cyl('fabric', 0.0095, KNEE - 0.014, [0, -(KNEE - 0.014) / 2, 0], look.bottom, { top: 0.0125, n: 12 });
  b.box('satin', [0.021, 0.014, 0.046], [0, -KNEE + 0.007, 0.01], '#26221f', { r: 0.005 });
};
const arm = (look) => (b) => {
  b.tube('fabric', [[0, 0, 0], [0, -0.045, 0.002], [0, -0.078, 0.006]], 0.0095, look.top, { n: 8, sides: 9 });
  b.tube('matte', [[0, -0.074, 0.005], [0, -0.11, 0.013], [0, -0.138, 0.022]], 0.0068, look.skin, { n: 8, sides: 8 });
  b.ball('matte', 0.0095, [0, -0.146, 0.025], look.skin, { n: 10 });
};

const SIT = -Math.PI / 2;

/** Standing still or sitting. `limbs` hands the arms and legs to Walker. */
export function Person({ look = 0, sit, limbs, ...rest }) {
  const clothes = LOOKS[look];
  const keep = (name) => (node) => {
    if (limbs) limbs.current[name] = node;
  };
  const covered = clothes.hem < 0.06; // Legs do not show under a long dress.
  return (
    <group {...rest}>
      {!sit && <Contact size={[0.13, 0.11]} strength={0.5} />}
      <Model id={`person-${look}`} make={body(clothes)} />
      {[-1, 1].map((side) => (
        <group key={side}>
          {!(covered && sit) && (
            <group ref={keep(`leg${side}`)} position={[side * 0.0175, HIP, 0]} rotation={[sit ? SIT : 0, 0, 0]}>
              {!covered && <Model id={`thigh-${look}`} make={thigh(clothes)} />}
              <group ref={keep(`knee${side}`)} position={[0, KNEE - HIP, 0]} rotation={[sit ? -SIT : 0, 0, 0]}><Model id={`shin-${look}`} make={shin(clothes)} /></group>
            </group>
          )}
          <group ref={keep(`arm${side}`)} position={[side * 0.044, 0.336, 0]} rotation={[sit ? -0.7 : 0, 0, side * 0.1]}><Model id={`arm-${look}`} make={arm(clothes)} /></group>
        </group>
      ))}
    </group>
  );
}

const STRIDE = 0.2; // How far one step of each foot takes them.

/** Walks along the pavement to `reach` on either side, turns round and comes back. */
export function Walker({ look, z, reach = 1.7, pace = 0.17, start = 0 }) {
  const place = useRef();
  const limbs = useRef({});
  const gone = useRef(start);
  useFrame((_, dt) => {
    gone.current += Math.min(dt, 0.1) * pace;
    const lap = gone.current % (reach * 4);
    const there = lap < reach * 2;
    const { position, rotation } = place.current;
    position.x = there ? lap - reach : reach * 3 - lap;
    rotation.y += ((there ? 1 : -1) * (Math.PI / 2) - rotation.y) * (1 - Math.exp(-6 * dt));
    const phase = (gone.current / STRIDE) * Math.PI * 2;
    position.y = Math.abs(Math.sin(phase)) * 0.004;
    [-1, 1].forEach((side) => {
      const { [`leg${side}`]: leg, [`knee${side}`]: knee, [`arm${side}`]: hand } = limbs.current;
      const swing = Math.sin(phase) * side;
      leg.rotation.x = swing * 0.5;
      // The knee bends while its foot is off the ground and coming forward.
      knee.rotation.x = Math.max(0, -Math.cos(phase) * side) * 0.75;
      hand.rotation.x = -swing * 0.42;
    });
  });
  return <group ref={place} position={[-reach, 0, z]} rotation={[0, Math.PI / 2, 0]}><Person look={look} limbs={limbs} /></group>;
}
