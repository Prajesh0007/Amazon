import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { BackSide, CanvasTexture, Color, ShaderMaterial, SphereGeometry, SRGBColorSpace } from 'three';
import { once, page } from './materials';

// Late afternoon, the blue hour just after sunset, and deep night. `ember` is where the sun went down.
const PAINT = {
  day: { high: '#2c6cb0', mid: '#6aa9da', low: '#c3dcea', ember: '#dfe6e4', cloud: '#ffffff', shade: '#bccad4', glow: '#fff1cf' },
  evening: { high: '#071a45', mid: '#1c4386', low: '#8b7d99', ember: '#ee9a66', cloud: '#5d6f9a', shade: '#2a3c68', glow: '#ffb27a' },
  // Never quite black at the edge: a big city lights its own haze.
  night: { high: '#02040b', mid: '#060c1c', low: '#1c2338', ember: '#2e2a38', cloud: '#141b2e', shade: '#080d1a', glow: '#22305a' },
};
/** Far things fade into this, and so does the sky where it meets the ground. */
export const HAZE = { day: '#cbd9e2', evening: '#8d6f82', night: '#161c2e' };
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

// The picture of the day's clouds, once it has arrived.
const clouds = { value: null };
export const setClouds = (texture) => { clouds.value = texture; };

/** A sky with drifting clouds, a sun or moon, and stars. All of it is worked out on the graphics card. */
export function Sky({ time }) {
  const dome = useRef();
  const material = useMemo(() => {
    const paint = PAINT[time];
    return new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { clouds, time: { value: 0 }, night: { value: time === 'day' ? 0 : 1 }, stars: { value: time === 'night' ? 1 : 0.3 }, moonlight: { value: { day: 0, evening: 0.75, night: 1 }[time] }, haze: { value: new Color(HAZE[time]) }, ...Object.fromEntries(Object.entries(paint).map(([name, color]) => [name, { value: new Color(color) }])) },
      vertexShader: 'varying vec3 way; void main() { way = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `
        varying vec3 way;
        uniform float time, night, stars, moonlight;
        uniform sampler2D clouds;
        // Where the dark seas lie on a full moon that has just risen, as wide as they are and as dark: x, y, size, darkness.
        const vec4 SEAS[14] = vec4[14](vec4(-0.3, 0.82, 0.115, 1.0), vec4(0.1, 0.74, 0.19, 0.9), vec4(-0.17, 0.5, 0.25, 1.0), vec4(-0.5, 0.33, 0.18, 0.95), vec4(0.2, 0.5, 0.11, 0.9), vec4(-0.36, 0.06, 0.17, 0.8), vec4(-0.68, 0.02, 0.12, 0.8), vec4(-0.6, -0.24, 0.26, 1.0), vec4(-0.38, -0.5, 0.25, 0.95), vec4(-0.04, -0.4, 0.24, 1.0), vec4(0.2, -0.28, 0.18, 0.95), vec4(0.3, -0.57, 0.12, 0.95), vec4(-0.1, -0.74, 0.17, 0.75), vec4(0.0, -0.94, 0.05, 0.8));
        const vec3 moon = vec3(0.1086, 0.1392, -0.9843);
        uniform vec3 high, mid, low, ember, cloud, shade, glow, haze;
        float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
        float puffs(vec2 p) { float sum = 0.0, part = 0.5; for (int i = 0; i < 5; i++) { sum += part * noise(p); p = p * 2.03 + 17.0; part *= 0.5; } return sum; }
        /** How much of a sea there is at a spot: its edges are bays and capes, and lava fills it unevenly. */
        float seasAt(vec2 p) {
          vec2 bent = p + (vec2(puffs(p * 4.0 + 3.1), puffs(p * 4.0 + 11.7)) - 0.48) * 0.36 + (vec2(puffs(p * 14.0 + 5.0), puffs(p * 14.0 + 17.0)) - 0.48) * 0.15;
          float dry = 1.0;
          for (int i = 0; i < 14; i++) dry *= 1.0 - SEAS[i].w * (1.0 - smoothstep(SEAS[i].z * 0.62, SEAS[i].z * 1.14, distance(bent, SEAS[i].xy)));
          return clamp((1.0 - dry) * (0.78 + 0.45 * puffs(p * 7.0 + 31.0)), 0.0, 1.0);
        }
        /** A young crater: a bright spot with streaks of dust thrown out round it. */
        float splash(vec2 p, vec2 at, float size, float streaks) {
          vec2 away = p - at;
          float far = length(away);
          float turn = atan(away.y, away.x);
          float ray = pow(noise(vec2(turn * 7.0, 2.0)), 2.4) + 0.7 * pow(noise(vec2(turn * 17.0, 9.0)), 3.0);
          return exp(-pow(far / size, 2.0)) + streaks * ray * (0.55 + 0.9 * noise(away * 24.0)) * exp(-far / (size * 11.0)) * smoothstep(size * 0.4, size * 1.6, far);
        }
        /** Haze near the ground. Drawn straight to the screen, as on phones, three.js lays its fog over the finished colours, so the sky does too. */
        void finish(vec3 color, float clear) {
          #ifdef TONE_MAPPING
            gl_FragColor = vec4(color, 1.0);
          #else
            gl_FragColor = vec4(mix(haze, color, clear), 1.0);
          #endif
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #ifdef TONE_MAPPING
            gl_FragColor.rgb = mix(linearToOutputTexel(vec4(haze, 1.0)).rgb, gl_FragColor.rgb, clear);
          #endif
        }
        void main() {
          vec3 w = normalize(way);
          float up = max(w.y, 0.0);
          float west = pow(max(dot(normalize(w.xz + 1e-4), normalize(vec2(-0.75, -0.66))), 0.0), 1.6);
          vec3 color = mix(mix(low, ember, west), mid, smoothstep(0.0, mix(0.17, 0.15, night), up));
          color = mix(color, high, smoothstep(mix(0.1, 0.06, night), mix(0.6, 0.55, night), up));
          float toSun = max(dot(w, normalize(vec3(-0.75, mix(0.3, 0.0, night), -0.66))), 0.0);
          color += glow * pow(toSun, 14.0) * 0.14;
          if (night < 0.5) {
            // The clouds sail round with the wind, and their edges slowly boil and change as they go.
            vec2 bend = vec2(noise(w.xz * 9.0 / (up + 0.3) + time * 0.05), noise(w.zx * 9.0 / (up + 0.3) - time * 0.045)) - 0.5;
            bend += 0.45 * (vec2(noise(w.xz * 26.0 / (up + 0.3) - time * 0.09), noise(w.zx * 26.0 / (up + 0.3) + time * 0.08)) - 0.5);
            vec2 spot = vec2(atan(w.z, w.x) / 6.2831853 + 0.5 + time * 0.0008, asin(up) / 1.5707963) + bend * vec2(0.0016, 0.0064);
            vec4 puff = texture2D(clouds, spot);
            color = mix(color, puff.rgb * 1.55, puff.a);
            // The sun itself, too bright to look at, veiled where a cloud is in front.
            float disc = max(dot(w, normalize(vec3(-0.75, 0.62, -0.66))), 0.0);
            color += vec3(1.0, 0.95, 0.85) * (smoothstep(0.99955, 0.9998, disc) * 6.0 + pow(disc, 900.0) * 0.9 + pow(disc, 60.0) * 0.16) * (1.0 - puff.a * 0.85);
            finish(color, smoothstep(-0.01, 0.075, w.y));
            return;
          }
          vec2 at = w.xz / (up + 0.16) * 1.15 + time * vec2(0.006, 0.002);
          float thick = smoothstep(0.52, 0.86, puffs(at)) * mix(1.0, 0.45, night);
          float under = smoothstep(0.4, 0.9, puffs(at + vec2(0.09, 0.12)));
          color = mix(color, mix(cloud, shade, under * 0.75), thick * smoothstep(0.02, 0.2, up) * 0.92);
          float clear = (1.0 - thick) * smoothstep(0.04, 0.32, up) * night * stars;
          // Three layers of stars: many faint ones, fewer bright ones. Each sits anywhere in its own cell, never in a row.
          for (int layer = 0; layer < 3; layer++) {
            float size = layer == 0 ? 95.0 : layer == 1 ? 58.0 : 30.0;
            vec3 cell = floor(w * size);
            vec3 pick = hash3(cell + float(layer) * 71.0);
            if (pick.z > (layer == 0 ? 0.36 : layer == 1 ? 0.2 : 0.1)) continue;
            vec3 star = normalize(cell + 0.2 + 0.6 * hash3(cell + 19.7));
            float bright = pow(pick.x, 3.0) * 0.9 + 0.12;
            float wide = (layer == 2 ? 0.0021 : layer == 1 ? 0.0014 : 0.00095) * (0.7 + 0.5 * pick.y);
            float glint = 1.0 - smoothstep(wide * 0.25, wide, length(w - star));
            float twinkle = 0.78 + 0.22 * sin(time * (1.5 + pick.y * 3.0) + pick.x * 40.0);
            color += mix(vec3(1.0, 0.86, 0.7), vec3(0.75, 0.86, 1.0), pick.y) * glint * bright * twinkle * clear * (layer == 2 ? 2.6 : 1.5);
          }
          // The band of the Milky Way.
          float band = exp(-pow(dot(w, normalize(vec3(0.52, 0.42, -0.74))) * 5.2, 2.0));
          color += vec3(0.055, 0.062, 0.1) * band * (0.35 + 0.9 * puffs(w.xy * 5.0 + w.z * 3.0)) * clear;
          // A full moon, as it looks through a long lens. With the sun behind us there are no shadows on it, only bright and dark ground.
          vec3 side = normalize(cross(moon, vec3(0.0, 1.0, 0.0)));
          vec2 disc = vec2(dot(w, side), dot(w, cross(side, moon))) / 0.043;
          float far = length(disc);
          float facing = step(0.0, dot(w, moon)) * moonlight;
          if (far < 1.0 && facing > 0.0) {
            float deep = sqrt(1.0 - far * far);
            vec2 spot = disc * (1.0 + 0.16 * far * far); // The ground turns away near the edge.
            float dark = seasAt(spot);
            float soil = 0.62 + 0.42 * (puffs(spot * 6.0 + 20.0) - 0.48) + 0.5 * (puffs(spot * 17.0 + 4.0) - 0.48) + 0.13 * smoothstep(-0.2, 0.9, spot.x);
            // Pale rings and specks where smaller things have struck.
            for (int k = 0; k < 3; k++) {
              float grid = k == 0 ? 6.0 : k == 1 ? 11.0 : 18.0;
              vec2 cell = floor(spot * grid);
              vec3 pick = hash3(vec3(cell, float(k) * 7.0 + 2.0));
              float d = length(spot * grid - cell - 0.3 - 0.4 * pick.xy) / (0.1 + 0.15 * pick.x);
              if (pick.z < 0.5) soil += (exp(-pow((d - 1.0) * 3.0, 2.0)) * 0.1 - 0.05 * (1.0 - smoothstep(0.3, 0.9, d))) * (1.0 - dark * 0.7);
            }
            soil = mix(soil, 0.25 + 0.26 * (puffs(spot * 9.0 + 40.0) - 0.4), dark * 0.93);
            soil += 0.42 * splash(spot, vec2(0.61, -0.2), 0.045, 1.15) * (1.0 - dark * 0.45);
            soil += 0.4 * splash(spot, vec2(-0.32, -0.32), 0.03, 0.5) + 0.3 * splash(spot, vec2(-0.6, -0.02), 0.024, 0.5) + 0.62 * splash(spot, vec2(-0.55, -0.68), 0.022, 0.35) + 0.22 * splash(spot, vec2(0.03, 0.3), 0.022, 0.4) + 0.2 * splash(spot, vec2(0.36, 0.66), 0.022, 0.5);
            vec3 surface = vec3(0.985, 0.97, 0.935) * pow(clamp(soil * 1.02, 0.12, 1.08), 2.3) * (0.7 + 0.3 * pow(deep, 0.5)) * 0.95; // Raised to the depth of a photograph.
            color = mix(color, surface, smoothstep(1.0, 0.972, far) * facing * (1.0 - thick * 0.55));
          }
          // A little light caught in damp air, never over the disc itself.
          color += vec3(0.32, 0.35, 0.42) * facing * smoothstep(0.985, 1.0, far) * (exp(-(far - 1.0) * 2.6) * 0.07 + exp(-far * 0.24) * 0.04);
          finish(color, smoothstep(-0.01, 0.1, w.y));
        }`,
    });
  }, [time]);
  useFrame(({ camera }, dt) => { dome.current.position.copy(camera.position); dome.current.material.uniforms.time.value += Math.min(dt, 0.1); });
  return <mesh ref={dome} name="sky" geometry={once('sky-dome', () => new SphereGeometry(300, 40, 24))} material={material} renderOrder={-10} />;
}
