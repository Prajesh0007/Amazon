import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { DepthTexture, HalfFloatType, Vector2, WebGLRenderTarget } from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/** How much of the sky each spot can see, from the depth of what is around it. Kept next to the colour until it is smoothed. */
const SHADE = {
  uniforms: { tDiffuse: { value: null }, depth: { value: null }, size: { value: null }, unproject: { value: null }, project: { value: null } },
  vertexShader,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse, depth;
    uniform vec2 size;
    uniform mat4 unproject, project;
    const float REACH = 0.42;
    vec3 seen(vec2 at) { vec4 spot = unproject * vec4(vec3(at, texture2D(depth, at).r) * 2.0 - 1.0, 1.0); return spot.xyz / spot.w; }
    void main() {
      vec4 color = texture2D(tDiffuse, vUv);
      float light = 1.0;
      if (texture2D(depth, vUv).r < 0.9999) {
        vec3 here = seen(vUv);
        vec2 dot1 = 1.0 / size;
        // The nearer neighbour on each side, so an edge does not bend the surface.
        vec3 r = seen(vUv + vec2(dot1.x, 0.0)) - here, l = here - seen(vUv - vec2(dot1.x, 0.0));
        vec3 u = seen(vUv + vec2(0.0, dot1.y)) - here, d = here - seen(vUv - vec2(0.0, dot1.y));
        vec3 normal = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        vec2 cell = mod(gl_FragCoord.xy, 4.0);
        float turn = (cell.x * 4.0 + cell.y) * 2.4;
        float wide = REACH * project[1][1] / -here.z * 0.5;
        float blocked = 0.0;
        for (int i = 0; i < 14; i++) {
          float part = (float(i) + 0.5) / 14.0, angle = float(i) * 2.39996 + turn;
          vec3 to = seen(vUv + vec2(cos(angle) * size.y / size.x, sin(angle)) * part * wide) - here;
          float far = length(to);
          blocked += max(0.0, dot(normal, to / max(far, 1e-4)) - 0.08) * smoothstep(REACH * 1.6, REACH * 0.2, far);
        }
        light = clamp(1.0 - blocked / 14.0 * 2.1, 0.25, 1.0);
        light = mix(light, 1.0, smoothstep(45.0, 80.0, -here.z));
      }
      gl_FragColor = vec4(color.rgb, light);
    }`,
};
/** Smooths the shade over the 4 by 4 pattern it was sampled in, then lays it on the picture. */
const LAY = {
  uniforms: { tDiffuse: { value: null }, size: { value: null } },
  vertexShader,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform vec2 size;
    void main() {
      float light = 0.0;
      for (int x = -2; x < 2; x++) for (int y = -2; y < 2; y++) light += texture2D(tDiffuse, vUv + (vec2(x, y) + 0.5) / size).a;
      gl_FragColor = vec4(texture2D(tDiffuse, vUv).rgb * (light / 16.0), 1.0);
    }`,
};

/** What the scene is drawn into before the effects. Materials are made ready for exactly that. */
const picture = { current: null };

/** Gets every material ready on the graphics card side by side, so the page never freezes. Nothing is drawn until then. */
export function Prepare({ wait, onReady }) {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let gone = false;
    const done = () => { if (!gone) onReady(); };
    // With the light it will be seen in, or every material would have to be made ready twice.
    wait.catch(() => {}).then(() => {
      const before = gl.getRenderTarget();
      gl.setRenderTarget(picture.current);
      const work = gl.compileAsync(scene, camera);
      gl.setRenderTarget(before);
      return work;
    }).then(done, done);
    return () => { gone = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}

/** Soft shade where surfaces meet, and a glow round lamps at night. `onSlow` is called once if the graphics card cannot keep up, and
 * `light` then leaves out the shade. The rest stays: drawing straight to the page would mean making every material again. */
export default function Effects({ night, light, onSlow }) {
  const composer = useRef(null);
  const timing = useRef({ frames: 0, spent: 0 });
  const { gl, scene, camera, size, viewport } = useThree();
  useEffect(() => {
    const area = new Vector2(Math.round(size.width * viewport.dpr), Math.round(size.height * viewport.dpr));
    const chain = new EffectComposer(gl, new WebGLRenderTarget(area.x, area.y, { type: HalfFloatType, samples: 4, depthTexture: new DepthTexture(area.x, area.y) }));
    chain.addPass(new RenderPass(scene, camera));
    const shade = new ShaderPass(SHADE);
    shade.uniforms.size.value = area;
    shade.uniforms.project.value = camera.projectionMatrix;
    shade.uniforms.unproject.value = camera.projectionMatrixInverse;
    const draw = shade.render.bind(shade);
    shade.render = (renderer, to, from) => {
      shade.uniforms.depth.value = from.depthTexture;
      draw(renderer, to, from);
    };
    const lay = new ShaderPass(LAY);
    lay.uniforms.size.value = area;
    if (!light) [shade, lay].forEach((pass) => chain.addPass(pass));
    if (night) chain.addPass(new UnrealBloomPass(area.clone(), 0.3, 0.45, 1.15));
    chain.addPass(new OutputPass());
    composer.current = chain;
    picture.current = chain.readBuffer;
    return () => {
      composer.current = null;
      picture.current = null;
      chain.passes.forEach((pass) => pass.dispose?.());
      chain.dispose();
    };
  }, [gl, scene, camera, size, viewport.dpr, night, light]);
  useFrame((_, dt) => {
    composer.current?.render(dt);
    const watch = timing.current;
    watch.frames += 1;
    if (watch.frames > 40 && watch.frames <= 100) watch.spent += dt; // The first frames are busy with loading.
    if (watch.frames === 100 && watch.spent / 60 > 1 / 28) onSlow();
  }, 1);
  return null;
}
