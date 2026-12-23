import { createContext } from 'react';
import { MeshBasicMaterial, PlaneGeometry } from 'three';
import Builder from './Builder';
import { NO_SHADOW, materialFor, once, signMaterial, softSpot } from './materials';

export const Night = createContext(false);

/** Builds a model the first time it is shown and keeps it, so going back to a page is instant. */
export function Model({ id, make, ...rest }) {
  const meshes = once(`model:${id}`, () => {
    const builder = new Builder(id.length * 131 + id.charCodeAt(1));
    make(builder);
    return builder.finish();
  });
  return (
    <group {...rest}>
      {meshes.map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={materialFor(name)} castShadow={!NO_SHADOW.has(name)} receiveShadow={name !== 'lamp'} renderOrder={name === 'glass' ? 2 : 0} />
      ))}
    </group>
  );
}

export const flat = (w, h) => once(`plane:${w},${h}`, () => new PlaneGeometry(w, h));

export const Sign = ({ at, turn = 0, tilt = 0, ...sign }) => (
  <mesh geometry={flat(sign.w, sign.h)} material={signMaterial(sign)} position={at} rotation={[tilt, turn, 0]} renderOrder={1} />
);

/** The soft dark patch where something heavy meets the ground. */
export const Contact = ({ size, at = [0, 0.004, 0], strength = 0.6 }) => (
  <mesh
    geometry={flat(1, 1)}
    material={once(`contact:${strength}`, () => new MeshBasicMaterial({ color: '#000000', map: softSpot(), transparent: true, opacity: strength, depthWrite: false }))}
    position={at}
    rotation={[-Math.PI / 2, 0, 0]}
    scale={[size[0], size[1], 1]}
  />
);
