import { use, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { cityKit } from './kit';
import { LANDMARKS, Landmark } from './landmarks';
import { Person } from './people';
import { FrontDoor, Parcel } from './props';
import { Forecourt, LampPost, LightPool, Tree } from './street';
import { Van } from './vehicles';

/** Where the van is for each step of an order. */
const STOPS = { Placed: -2.1, Packed: -1.5, 'Out for delivery': 0.35, Delivered: 1.45 };

function DeliveryVan({ status, still }) {
  const ref = useRef();
  const stop = STOPS[status];
  const rolling = status === 'Out for delivery' && !still;
  const x = useRef(still ? stop : -3.6);
  useFrame(({ clock }, dt) => {
    // On the road it moves back and forth a little with the traffic. At a stop it stands.
    const goal = rolling ? stop + Math.sin(clock.elapsedTime * 0.45) * 0.55 : stop;
    x.current += (goal - x.current) * (1 - Math.exp(-1.6 * Math.min(dt, 0.05)));
    ref.current.position.x = x.current;
  });
  return <group ref={ref} position={[0, -0.035, 1.12]}><Van delivery speed={rolling ? 9 : 0} /></group>;
}

/** The shop on the left, your door on the right, and the van in between. */
export function Route({ id, still }) {
  use(cityKit());
  const [status, service] = id.split('|');
  const { reach, tall } = LANDMARKS[service];
  return (
    <group dispose={null}>
      <Forecourt kerb={0.78} reach={4.6} />
      <group position={[-2.72, 0, -0.42]} scale={Math.min(2.5 / reach[0], 1.75 / tall)}><Landmark id={service} /></group>
      <group position={[2.6, 0, 0.02]} scale={0.56}><FrontDoor /></group>
      {[-1.35, -0.5, 0.45, 1.3].map((x, i) => <Tree key={x} at={[x, 0, -0.25]} k={1.05 + (i % 2) * 0.2} turn={i * 2} />)}
      {[-0.9, 0.9].map((x) => <LampPost key={x} at={[x, 0, 0.55]} />)}
      <DeliveryVan status={status} still={still} />
      {status === 'Placed' && <Person look={5} position={[-1.45, 0, 0.55]} rotation={[0, -1.2, 0]} />}
      {status === 'Delivered' && <><Person look={4} position={[2.36, 0, 0.62]} rotation={[0, -0.7, 0]} /><group position={[2.9, 0.02, 0.5]} scale={0.2}><Parcel /></group></>}
      <LightPool at={[2.6, 0.02, 0.4]} size={[1.7, 1]} strength={0.45} />
    </group>
  );
}
