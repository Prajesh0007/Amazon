import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, Color, ShaderMaterial, SphereGeometry } from 'three';
import { once } from './materials';

const DAY = { high: '#2b6cab', mid: '#7fb0d6', low: '#d3dee4', cloud: '#ffffff', shade: '#b4c3cf', glow: '#fff1cf' };
const DARK = { high: '#040812', mid: '#0b1428', low: '#2c2f45', cloud: '#232b42', shade: '#0f1626', glow: '#a9c0ee' };

/** A sky with drifting clouds, a sun or moon, and stars. All of it is worked out on the graphics card. */
export function Sky({ night }) {
  const dome = useRef();
  const material = useMemo(() => {
    const paint = night ? DARK : DAY;
    return new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { time: { value: 0 }, night: { value: night ? 1 : 0 }, ...Object.fromEntries(Object.entries(paint).map(([name, color]) => [name, { value: new Color(color) }])) },
      vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 way;
        uniform float time, night;
        uniform vec3 high, mid, low, cloud, shade, glow;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float puffs(vec2 p) { float sum = 0.0, part = 0.5; for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.0; part *= 0.5; } return sum; }
        void main() {
          vec3 w = normalize(way);
          float up = max(w.y, 0.0);
          vec3 color = mix(low, mid, smoothstep(0.0, 0.22, up));
          color = mix(color, high, smoothstep(0.16, 0.75, up));
          float toSun = max(dot(w, normalize(vec3(-0.55, 0.42, -0.72))), 0.0);
          color += glow * (pow(toSun, 900.0) * 2.0 + pow(toSun, 24.0) * 0.16 * (1.0 - night * 0.5));
          vec2 at = w.xz / (up + 0.16) * 1.15 + time * vec2(0.006, 0.002);
          float thick = smoothstep(0.52, 0.86, puffs(at));
          float under = smoothstep(0.4, 0.9, puffs(at + vec2(0.09, 0.12)));
          color = mix(color, mix(cloud, shade, under * 0.75), thick * smoothstep(0.02, 0.2, up) * 0.92);
          vec2 cell = floor(w.xy / max(0.2, abs(w.z)) * 420.0);
          color += night * step(0.9988, hash(cell)) * (1.0 - thick) * smoothstep(0.08, 0.3, up) * 0.8;
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }, [night]);
  useFrame(({ camera }, dt) => { dome.current.position.copy(camera.position); dome.current.material.uniforms.time.value += Math.min(dt, 0.1); });
  return <mesh ref={dome} geometry={once('sky-dome', () => new SphereGeometry(300, 40, 24))} material={material} renderOrder={-10} />;
}
