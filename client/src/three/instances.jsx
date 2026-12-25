import { useLayoutEffect, useRef } from 'react';
import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import Builder from './Builder';
import { NO_SHADOW, materialFor, once } from './materials';

/** One model drawn in many places at once: a whole city costs little more than one of each kind. */
export function Many({ id, make, spots, shadow = true }) {
  const meshes = once(`model:${id}`, () => {
    const builder = new Builder(id.length * 131 + id.charCodeAt(id.length - 1));
    make(builder);
    return builder.finish();
  });
  return meshes.map(([name, geometry]) => <Copies key={name} geometry={geometry} material={materialFor(name)} spots={spots} shadow={shadow && !NO_SHADOW.has(name)} glass={name === 'glass'} />);
}

/** `spots` are [x, z, turn, size, height]. */
export function Copies({ geometry, material, spots, shadow, glass, receive = true }) {
  const mesh = useRef();
  useLayoutEffect(() => {
    const [at, turn, size, matrix] = [new Vector3(), new Quaternion(), new Vector3(), new Matrix4()];
    spots.forEach(([x, z, angle = 0, k = 1, y = 0], i) => mesh.current.setMatrixAt(i, matrix.compose(at.set(x, y, z), turn.setFromEuler(new Euler(0, angle, 0)), size.setScalar(k))));
    mesh.current.instanceMatrix.needsUpdate = true;
    mesh.current.computeBoundingSphere();
  }, [spots]);
  return <instancedMesh ref={mesh} args={[geometry, material, spots.length]} castShadow={shadow} receiveShadow={receive} renderOrder={glass ? 2 : 0} />;
}
