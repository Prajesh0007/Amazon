import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { DoubleSide, MeshStandardMaterial, PlaneGeometry } from 'three';
import { asTexture, once, page } from './materials';

/** The flag of India as its code describes it: three equal bands, and a navy wheel of 24 spokes in the white one. */
const cloth = () => once('flag', () => asTexture(page(768, 512, (pen, w, h) => {
  ['#ff9933', '#ffffff', '#138808'].forEach((color, i) => { pen.fillStyle = color; pen.fillRect(0, (h / 3) * i, w, h / 3 + 1); });
  const r = (h / 3) * 0.46;
  pen.translate(w / 2, h / 2);
  pen.strokeStyle = '#000080';
  pen.fillStyle = '#000080';
  pen.lineWidth = r * 0.12;
  pen.beginPath(); pen.arc(0, 0, r * 0.93, 0, Math.PI * 2); pen.stroke();
  pen.beginPath(); pen.arc(0, 0, r * 0.18, 0, Math.PI * 2); pen.fill();
  pen.lineWidth = r * 0.045;
  for (let i = 0; i < 24; i += 1) {
    const a = (i / 24) * Math.PI * 2;
    pen.beginPath(); pen.moveTo(0, 0); pen.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); pen.stroke();
    const dot = a + Math.PI / 24;
    pen.beginPath(); pen.arc(Math.cos(dot) * r * 0.86, Math.sin(dot) * r * 0.86, r * 0.045, 0, Math.PI * 2); pen.fill();
  }
}), { repeat: false }));

const [WIDE, HIGH] = [5.4, 3.6];
/** Flies from its pole at `position`, the top corner of the cloth. After dark it is lit, as the code asks. */
export function Flag({ position, night }) {
  const mesh = useRef();
  const geometry = once('flag-cloth', () => new PlaneGeometry(WIDE, HIGH, 26, 8).translate(WIDE / 2, -HIGH / 2, 0));
  const material = once('flag-material', () => new MeshStandardMaterial({ map: cloth(), emissiveMap: cloth(), emissive: '#ffffff', roughness: 0.8, side: DoubleSide }));
  useFrame(({ clock }) => {
    const { position: spots } = mesh.current.geometry.attributes;
    const time = clock.elapsedTime;
    for (let i = 0; i < spots.count; i += 1) {
      const x = spots.getX(i);
      const free = x / WIDE; // Held at the pole, loosest at the far edge.
      spots.setZ(i, free * (0.42 * Math.sin(x * 1.7 - time * 4.2) + 0.16 * Math.sin(x * 3.6 + spots.getY(i) * 0.8 - time * 6.1)));
    }
    spots.needsUpdate = true;
    mesh.current.geometry.computeVertexNormals();
    mesh.current.material.emissiveIntensity = night ? 0.55 : 0.12;
  });
  return <mesh ref={mesh} name="flag" geometry={geometry} material={material} position={position} rotation={[0, 0.12, 0]} frustumCulled={false} />;
}
