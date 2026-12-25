import { use } from 'react';
import { Forecourt } from './street';
import { cityKit } from './kit';
import { Crowd, LANDMARKS, Landmark } from './landmarks';

/** How much a building of the city shrinks to stand at the top of its page. */
const scaleOf = ({ reach, tall }) => Math.min(3.3 / reach[0], 2.9 / tall);
/** The width and height it then takes up. */
export const citySize = (id) => { const one = LANDMARKS[id]; return one && [one.reach[0] * scaleOf(one), one.tall * scaleOf(one)]; };

/** The very building that stands in the city, with its people. */
export default function CityShop({ id }) {
  use(cityKit());
  const one = LANDMARKS[id];
  const scale = scaleOf(one);
  return (
    <>
      <Forecourt kerb={(one.reach[1] * scale) / 2 + 0.55} reach={2.6} />
      <group scale={scale} position={[0, 0.004, -0.1]}><Landmark id={id} /><Crowd id={id} /></group>
    </>
  );
}
