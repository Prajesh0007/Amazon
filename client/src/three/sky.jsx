import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, CanvasTexture, Color, ShaderMaterial, SphereGeometry, SRGBColorSpace } from 'three';
import { once, page } from './materials';

// Late afternoon, the blue hour just after sunset, and deep night. `ember` is where the sun went down.
const PAINT = {
  day: { high: '#1f7fc0', mid: '#6fbbe0', low: '#cfe0e4', ember: '#f1dcc4', cloud: '#ffffff', shade: '#bccad4', glow: '#fff1cf' },
  evening: { high: '#071a45', mid: '#1c4386', low: '#8b7d99', ember: '#ee9a66', cloud: '#5d6f9a', shade: '#2a3c68', glow: '#ffb27a' },
  // Never quite black at the edge: a big city lights its own haze.
  night: { high: '#02040b', mid: '#060c1c', low: '#1c2338', ember: '#2e2a38', cloud: '#141b2e', shade: '#080d1a', glow: '#22305a' },
};
/** Far things fade into this, and so does the sky where it meets the ground. */
export const HAZE = { day: '#d3dce0', evening: '#8d6f82', night: '#161c2e' };
const MIRROR = {
  evening: { up: ['#0b2354', '#1f4a90', '#6d7fae', '#b08e94'], ember: ['255 176 110', 0.95], ground: ['#2a2530', '#17161c'] },
  night: { up: ['#04070f', '#081020', '#141c30', '#2c2b38'], ember: ['120 96 90', 0.35], ground: ['#1a1518', '#0b0b0f'] },
};

/** What the towers mirror after sunset: the sky overhead, embers along one side of the horizon, lit streets below. */
export const mirrored = (time) => {
  const { up, ember: [tone, strength], ground } = MIRROR[time];
  const texture = new CanvasTexture(page(1024, 512, (pen, w, h) => {
    const fade = pen.createLinearGradient(0, 0, 0, h);
    [0, 0.3, 0.44, 0.5].forEach((at, n) => fade.addColorStop(at, up[n]));
    fade.addColorStop(0.515, ground[0]);
    fade.addColorStop(1, ground[1]);
    pen.fillStyle = fade;
    pen.fillRect(0, 0, w, h);
    const ember = pen.createRadialGradient(w * 0.12, h * 0.5, 0, w * 0.12, h * 0.5, w * 0.34);
    ember.addColorStop(0, `rgb(${tone} / ${strength})`);
    ember.addColorStop(1, `rgb(${tone} / 0)`);
    pen.fillStyle = ember;
    pen.fillRect(0, h * 0.24, w, h * 0.27);
    for (let i = 0; i < 260; i += 1) {
      pen.fillStyle = `rgb(255 ${150 + (i % 5) * 18} 80 / ${0.25 + (i % 4) * 0.15})`;
      pen.fillRect((i * 397) % w, h * 0.505 + ((i * 53) % 60), 5, 2);
    }
  }));
  texture.colorSpace = SRGBColorSpace;
  return texture;
};

/** A sky with drifting clouds, a sun or moon, and stars. All of it is worked out on the graphics card. */
export function Sky({ time }) {
  const dome = useRef();
  const material = useMemo(() => {
    const paint = PAINT[time];
    return new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { time: { value: 0 }, night: { value: time === 'day' ? 0 : 1 }, stars: { value: time === 'night' ? 1 : 0.4 }, haze: { value: new Color(HAZE[time]) }, ...Object.fromEntries(Object.entries(paint).map(([name, color]) => [name, { value: new Color(color) }])) },
      vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 way;
        uniform float time, night, stars;
        uniform vec3 high, mid, low, ember, cloud, shade, glow, haze;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float puffs(vec2 p) { float sum = 0.0, part = 0.5; for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.0; part *= 0.5; } return sum; }
        void main() {
          vec3 w = normalize(way);
          float up = max(w.y, 0.0);
          float west = pow(max(dot(normalize(w.xz + 1e-4), normalize(vec2(-0.75, -0.66))), 0.0), 1.6);
          vec3 color = mix(mix(low, ember, west), mid, smoothstep(0.0, mix(0.17, 0.15, night), up));
          color = mix(color, high, smoothstep(mix(0.1, 0.06, night), mix(0.6, 0.55, night), up));
          float toSun = max(dot(w, normalize(vec3(-0.75, mix(0.3, 0.0, night), -0.66))), 0.0);
          color += glow * pow(toSun, 14.0) * 0.14;
          vec2 at = w.xz / (up + 0.16) * 1.15 + time * vec2(0.006, 0.002);
          float thick = smoothstep(0.52, 0.86, puffs(at)) * mix(1.0, 0.45, night);
          float under = smoothstep(0.4, 0.9, puffs(at + vec2(0.09, 0.12)));
          color = mix(color, mix(cloud, shade, under * 0.75), thick * smoothstep(0.02, 0.2, up) * 0.92);
          vec2 cell = floor(w.xy / max(0.2, abs(w.z)) * 420.0);
          color += night * stars * step(0.9992, hash(cell)) * (1.0 - thick) * smoothstep(0.3, 0.6, up);
          gl_FragColor = vec4(mix(haze, color, smoothstep(-0.01, 0.1, w.y)), 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
  }, [time]);
  useFrame(({ camera }, dt) => { dome.current.position.copy(camera.position); dome.current.material.uniforms.time.value += Math.min(dt, 0.1); });
  return <mesh ref={dome} geometry={once('sky-dome', () => new SphereGeometry(300, 40, 24))} material={material} renderOrder={-10} />;
}
