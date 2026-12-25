import { BufferAttribute, BufferGeometry, ClampToEdgeWrapping, Color, LinearFilter, MeshPhysicalMaterial, MeshStandardMaterial, RepeatWrapping, SRGBColorSpace, Texture } from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { addMaterials, once, ripples } from './materials';
import { frondMaterial } from './palms';
import { mirrored, setClouds } from './sky';
import { BLOCK, streetsGlow, streetsMap } from './streets';

/*
 * What the city is made of: photographed surfaces, skies and one car. Everything is on this site's own
 * server in /city. Where each file comes from is written in the README.
 */
const TOWERS = ['tower-blue', 'tower-band', 'tower-warm', 'tower-pale'];
const GROUNDS = { road: [2.4, 2.4], lawn: [2.6, 2.6], paving: [2.1, 2.1], sand: [3.2, 3.2], granite: [1.5, 1.5], travertine: [1.7, 1.7] };

/** Unpacked away from the page's own thread, which would otherwise stand still for seconds. */
const picture = async (name, color) => {
  const file = await fetch(`/city/${name}.webp`);
  if (!file.ok) throw new Error(`${name} did not arrive`);
  const texture = new Texture(await createImageBitmap(await file.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
  texture.flipY = false;
  texture.needsUpdate = true;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  if (color) texture.colorSpace = SRGBColorSpace;
  return texture;
};

/** The same square of grass forty times over looks like wallpaper, so a much larger patch of it shades the small one. */
const uneven = (material, strength) => {
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      vec3 wide = texture2D(map, vMapUv * 0.083 + 0.31).rgb * texture2D(map, vMapUv * 0.029).rgb;
      diffuseColor.rgb *= mix(1.0, clamp(0.35 + dot(wide, vec3(2.4)) * ${(1 / strength).toFixed(2)}, 0.55, 1.5), 0.6);`);
  };
  material.customProgramCacheKey = () => `uneven${strength}`;
  return material;
};

async function carParts(name) {
  const [parts, bytes] = await Promise.all([fetch(`/city/${name}.json`).then((r) => r.json()), fetch(`/city/${name}.bin`).then((r) => r.arrayBuffer())]);
  return parts.map(({ name: part, count, tri, pos, nor, idx }) => {
    const geometry = new BufferGeometry();
    const near = new Int16Array(bytes, pos, count * 3);
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(near, (v) => v / 32000), 3));
    const way = new Int8Array(bytes, nor, count * 4);
    geometry.setAttribute('normal', new BufferAttribute(Float32Array.from({ length: count * 3 }, (_, i) => way[Math.floor(i / 3) * 4 + (i % 3)] / 127), 3));
    geometry.setIndex(new BufferAttribute(new Uint16Array(bytes, idx, tri * 3), 1));
    return [part, geometry];
  });
}

/** Clouds modelled in three dimensions and lit once, ahead of time. The picture is the whole upper half of the sky. */
const cloudsMap = async () => {
  const texture = await picture('clouds', true);
  texture.wrapT = ClampToEdgeWrapping;
  texture.generateMipmaps = false;
  texture.minFilter = LinearFilter;
  setClouds(texture);
};

/** The sky that lights everything and shows in every window, with its clouds. Only the one in use is fetched. */
export const skyFor = (time) => once(`hdr:${time}`, async () => (time === 'day' ? Promise.all([new HDRLoader().loadAsync('/city/day.hdr'), cloudsMap()]) : [mirrored(time)]));

export const cityKit = () => once('kit', async () => {
  const sets = [...TOWERS, ...Object.keys(GROUNDS)];
  const names = sets.flatMap((name) => [name, `${name}-n`, `${name}-r`, ...(TOWERS.includes(name) ? [`${name}-e`] : [])]);
  const [pictures, far, tiny] = await Promise.all([Promise.all(names.map((name) => picture(name, !/-[nr]$/.test(name)))), carParts('car-far'), carParts('car-tiny')]);
  const get = Object.fromEntries(names.map((name, i) => [name, pictures[i]]));
  const tower = (name, options) => () => new MeshStandardMaterial({ vertexColors: true, map: get[name], normalMap: get[`${name}-n`], roughnessMap: get[`${name}-r`], metalnessMap: get[`${name}-r`], metalness: 1, emissive: new Color('#ffffff'), emissiveMap: get[`${name}-e`], emissiveIntensity: 0, ...options });
  const ground = (name, options) => () => uneven(new MeshStandardMaterial({ vertexColors: true, map: get[name], normalMap: get[`${name}-n`], roughnessMap: get[`${name}-r`], ...options }), name === 'lawn' ? 0.35 : 1);
  addMaterials({
    'tower-blue': tower('tower-blue', { roughness: 0.3, envMapIntensity: 6.5 }),
    'tower-band': tower('tower-band', { roughness: 0.45, envMapIntensity: 5 }),
    'tower-warm': tower('tower-warm', { metalness: 0, roughness: 0.7 }),
    'tower-pale': tower('tower-pale', { metalness: 0, roughness: 0.7 }),
    road: ground('road'),
    lawn: ground('lawn', { roughness: 1 }),
    paving: ground('paving'),
    streets: () => uneven(new MeshStandardMaterial({ vertexColors: true, map: streetsMap(), roughness: 0.92, emissive: new Color('#ffffff'), emissiveMap: streetsGlow(), emissiveIntensity: 0 }), 1.6),
    sand: ground('sand'),
    granite: ground('granite', { roughness: 0.55 }),
    travertine: ground('travertine', { roughness: 0.75 }),
    frond: frondMaterial,
    pearl: () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, metalness: 0.08, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    clear: () => new MeshStandardMaterial({ vertexColors: true, color: '#e4f3f6', roughness: 0.03, metalness: 0.9, transparent: true, opacity: 0.24, depthWrite: false, envMapIntensity: 3 }),
    pool: () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.04, metalness: 0, normalMap: ripples(), normalScale: { x: 0.16, y: 0.16 }, clearcoat: 1, envMapIntensity: 2, emissive: new Color('#1fb6c4'), emissiveIntensity: 0 }),
  }, { ...GROUNDS, pool: [1.6, 1.6], streets: BLOCK }, { 'tower-blue': [0, 4.2], 'tower-band': [0, 3.4], 'tower-warm': [0, 2.1], 'tower-pale': [0, 1.9], pool: [0.04, 0.55], streets: [0, 0.5] });
  return { car: { far, tiny } };
});
