import {
  BackSide, BoxGeometry, CanvasTexture, Color, DataTexture, DoubleSide, LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, MeshStandardMaterial, PMREMGenerator, RepeatWrapping, RGBAFormat, Scene, SphereGeometry, SRGBColorSpace,
} from 'three';
import { FACADES, facadeMaterial } from './facades';

/**
 * Every surface in the 3D scenes. The textures are drawn in code the first time they are
 * needed, so nothing is downloaded and the strict content policy stays as it is.
 */
const cache = new Map();
export const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};

/** The same "random" numbers on every visit. */
export const seeded = (seed) => () => {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
};

export const page = (width, height, draw) => {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  return canvas;
};
export const asTexture = (canvas, { color = true, repeat = true } = {}) => {
  const texture = new CanvasTexture(canvas);
  if (color) texture.colorSpace = SRGBColorSpace;
  if (repeat) texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
};
const grey = (level, alpha = 1) => `rgb(${level} ${level} ${level} / ${alpha})`;

/** Soft specks that carry on over the edge, so the pattern repeats without a seam. */
const specks = (pen, size, random, count, [min, max], shade) => {
  for (let i = 0; i < count; i += 1) {
    const [x, y, r] = [random() * size, random() * size, min + random() * (max - min)];
    pen.fillStyle = shade(random());
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue;
        pen.beginPath();
        pen.arc(x + dx, y + dy, r, 0, 7);
        pen.fill();
      }
    }
  }
};

/** Draws colour and height together, so the light picks out exactly what the eye sees. */
const surface = (key, size, draw) => once(`surface:${key}`, () => {
  const random = seeded(key.length * 7919 + key.charCodeAt(0));
  let height;
  const color = page(size, size, (pen) => {
    height = page(size, size, (relief) => {
      relief.fillStyle = grey(128);
      relief.fillRect(0, 0, size, size);
      draw(pen, relief, random, size);
    });
  });
  return { map: asTexture(color), bumpMap: asTexture(height, { color: false }) };
});

const fill = (pen, style, size) => {
  pen.fillStyle = style;
  pen.fillRect(0, 0, size, size);
};

const SURFACES = {
  plaster: (pen, relief, random, size) => {
    fill(pen, '#f4f2ee', size);
    specks(pen, size, random, 90, [18, 60], (n) => (n > 0.5 ? 'rgb(255 255 255 / 0.05)' : 'rgb(120 110 95 / 0.025)'));
    specks(relief, size, random, 2600, [0.6, 2], (n) => grey(n > 0.5 ? 150 : 106, 0.35));
  },
  concrete: (pen, relief, random, size) => {
    fill(pen, '#e9e8e5', size);
    specks(pen, size, random, 120, [14, 70], (n) => (n > 0.5 ? 'rgb(255 255 255 / 0.07)' : 'rgb(70 70 70 / 0.035)'));
    specks(pen, size, random, 1500, [0.4, 1.2], (n) => grey(n > 0.6 ? 255 : 90, 0.16));
    specks(relief, size, random, 1500, [0.6, 2.2], (n) => grey(n > 0.5 ? 160 : 90, 0.4));
  },
  /** Large honed slabs with thin dark joints. */
  stone: (pen, relief, random, size) => {
    fill(pen, '#efeae1', size);
    const [columns, rows] = [2, 4];
    const [w, h] = [size / columns, size / rows];
    for (let row = 0; row < rows; row += 1) {
      for (let column = -1; column < columns; column += 1) {
        const x = column * w + (row % 2 ? w / 2 : 0);
        pen.fillStyle = `rgb(${150 + random() * 60} ${130 + random() * 50} ${100 + random() * 40} / ${0.05 + random() * 0.09})`;
        pen.fillRect(x, row * h, w, h);
        for (const [target, shade] of [[pen, 'rgb(90 84 74 / 0.55)'], [relief, grey(40)]]) {
          target.fillStyle = shade;
          target.fillRect(x, row * h, 2.5, h);
          target.fillRect(x, row * h, w, 2.5);
        }
      }
    }
    specks(pen, size, random, 1200, [0.4, 1.6], (n) => (n > 0.5 ? 'rgb(255 255 255 / 0.16)' : 'rgb(120 100 70 / 0.12)'));
  },
  brick: (pen, relief, random, size) => {
    fill(pen, '#b9aea0', size);
    fill(relief, grey(70), size);
    const rows = 16;
    const h = size / rows;
    const w = size / 8;
    for (let row = 0; row < rows; row += 1) {
      for (let column = -1; column < 8; column += 1) {
        const x = column * w + (row % 2 ? w / 2 : 0);
        const tone = random();
        const color = `rgb(${132 + tone * 46} ${58 + tone * 30} ${42 + tone * 22})`;
        const draw = (left) => {
          pen.fillStyle = color;
          pen.fillRect(left + 1.6, row * h + 1.6, w - 3.2, h - 3.2);
          relief.fillStyle = grey(165 + tone * 40);
          relief.fillRect(left + 1.6, row * h + 1.6, w - 3.2, h - 3.2);
        };
        draw(x);
        if (x < 0) draw(x + size);
      }
    }
    specks(pen, size, random, 2400, [0.5, 1.8], (n) => (n > 0.5 ? 'rgb(255 210 180 / 0.12)' : 'rgb(40 16 10 / 0.16)'));
  },
  wood: (pen, relief, random, size) => {
    const boards = 6;
    const h = size / boards;
    for (let board = 0; board < boards; board += 1) {
      const tone = 205 + random() * 40;
      pen.fillStyle = `rgb(${tone} ${tone * 0.94} ${tone * 0.86})`;
      pen.fillRect(0, board * h, size, h);
      for (let line = 0; line < 26; line += 1) {
        const y = board * h + random() * h;
        const [wave, phase] = [1 + random() * 2.5, random() * 7];
        pen.strokeStyle = `rgb(90 56 28 / ${0.05 + random() * 0.14})`;
        pen.lineWidth = 0.6 + random() * 1.6;
        pen.beginPath();
        for (let x = 0; x <= size; x += 16) pen.lineTo(x, y + Math.sin((x / size) * Math.PI * 2 + phase) * wave);
        pen.stroke();
      }
      pen.fillStyle = 'rgb(40 22 10 / 0.75)';
      pen.fillRect(0, board * h, size, 2);
      relief.fillStyle = grey(30);
      relief.fillRect(0, board * h, size, 3);
    }
  },
  /** Square paving slabs. */
  pavers: (pen, relief, random, size) => {
    fill(pen, '#aaa59b', size);
    fill(relief, grey(60), size);
    const count = 8;
    const s = size / count;
    for (let i = 0; i < count * count; i += 1) {
      const tone = 214 + random() * 30;
      const [x, y] = [(i % count) * s, Math.floor(i / count) * s];
      pen.fillStyle = `rgb(${tone} ${tone * 0.98} ${tone * 0.945})`;
      pen.fillRect(x + 1.5, y + 1.5, s - 3, s - 3);
      relief.fillStyle = grey(165 + random() * 25);
      relief.fillRect(x + 1.5, y + 1.5, s - 3, s - 3);
    }
    specks(pen, size, random, 1500, [0.4, 1.4], (n) => (n > 0.5 ? 'rgb(255 255 255 / 0.2)' : 'rgb(50 45 40 / 0.14)'));
  },
  asphalt: (pen, relief, random, size) => {
    fill(pen, '#6a6d70', size);
    specks(pen, size, random, 60, [20, 70], (n) => (n > 0.5 ? 'rgb(255 255 255 / 0.03)' : 'rgb(0 0 0 / 0.05)'));
    specks(pen, size, random, 9000, [0.4, 1.3], (n) => (n > 0.62 ? grey(190, 0.3) : grey(20, 0.32)));
    specks(relief, size, random, 6000, [0.5, 1.5], (n) => grey(n > 0.5 ? 190 : 70, 0.55));
  },
  grass: (pen, relief, random, size) => {
    fill(pen, '#5f8241', size);
    specks(pen, size, random, 80, [16, 60], (n) => (n > 0.5 ? 'rgb(150 175 80 / 0.1)' : 'rgb(30 60 25 / 0.12)'));
    for (const target of [pen, relief]) {
      for (let i = 0; i < 7000; i += 1) {
        const [x, y, tone] = [random() * size, random() * size, random()];
        target.strokeStyle = target === pen ? `rgb(${60 + tone * 85} ${95 + tone * 75} ${38 + tone * 45} / 0.55)` : grey(60 + tone * 160, 0.5);
        target.lineWidth = 1;
        target.beginPath();
        target.moveTo(x, y);
        target.lineTo(x + (random() - 0.5) * 5, y - 2 - random() * 6);
        target.stroke();
      }
    }
  },
  /** Close-cut leaves, for hedges and planters. */
  hedge: (pen, relief, random, size) => {
    fill(pen, '#294a22', size);
    fill(relief, grey(30), size);
    for (let i = 0; i < 3600; i += 1) {
      const [x, y, turn, tone] = [random() * size, random() * size, random() * 7, random()];
      for (const target of [pen, relief]) {
        target.fillStyle = target === pen ? `rgb(${48 + tone * 62} ${88 + tone * 74} ${34 + tone * 38})` : grey(90 + tone * 160);
        target.beginPath();
        target.ellipse(x, y, 6, 3, turn, 0, 7);
        target.fill();
      }
    }
  },
  /** Folded steel sheet: roller shutters and cladding. */
  ribs: (pen, relief, random, size) => {
    const ribs = 8;
    const h = size / ribs;
    for (let i = 0; i < ribs; i += 1) {
      for (const [target, low, high] of [[pen, 196, 246], [relief, 20, 240]]) {
        const fade = target.createLinearGradient(0, i * h, 0, (i + 1) * h);
        fade.addColorStop(0, grey(low));
        fade.addColorStop(0.45, grey(high));
        fade.addColorStop(0.85, grey(high));
        fade.addColorStop(1, grey(low));
        target.fillStyle = fade;
        target.fillRect(0, i * h, size, h);
      }
    }
    specks(pen, size, random, 40, [10, 40], () => 'rgb(90 80 70 / 0.03)');
  },
  /** Glazed wall tiles. */
  tiles: (pen, relief, random, size) => {
    fill(pen, '#b9c0c0', size);
    fill(relief, grey(60), size);
    const [columns, rows] = [8, 16];
    const [w, h] = [size / columns, size / rows];
    for (let i = 0; i < columns * rows; i += 1) {
      const tone = 240 + random() * 14;
      const [x, y] = [(i % columns) * w, Math.floor(i / columns) * h];
      pen.fillStyle = grey(tone);
      pen.fillRect(x + 1, y + 1, w - 2, h - 2);
      relief.fillStyle = grey(190);
      relief.fillRect(x + 1.5, y + 1.5, w - 3, h - 3);
    }
  },
  card: (pen, relief, random, size) => {
    fill(pen, '#c79a67', size);
    for (let x = 0; x < size; x += 4) {
      pen.fillStyle = `rgb(120 80 40 / ${0.03 + random() * 0.05})`;
      pen.fillRect(x, 0, 2, size);
      relief.fillStyle = grey(x % 8 ? 116 : 140, 0.7);
      relief.fillRect(x, 0, 2, size);
    }
    specks(pen, size, random, 1500, [0.3, 1.4], (n) => (n > 0.5 ? 'rgb(255 235 205 / 0.22)' : 'rgb(80 45 15 / 0.16)'));
  },
};

/** A block of flats, one window per cell. The second picture is which of them are lit at night. */
const flats = () => once('flats', () => {
  const random = seeded(4711);
  const size = 512;
  const cell = size / 8;
  const lights = [];
  const map = page(size, size, (pen) => {
    fill(pen, '#efece6', size);
    for (let i = 0; i < 64; i += 1) {
      const [x, y] = [(i % 8) * cell, Math.floor(i / 8) * cell];
      pen.fillStyle = 'rgb(60 56 50 / 0.2)';
      pen.fillRect(x, y + cell - 5, cell, 3);
      pen.fillStyle = ['#50626d', '#5d717c', '#46565f', '#6b7f88'][Math.floor(random() * 4)];
      pen.fillRect(x + 13, y + 13, cell - 26, cell - 30);
      pen.fillStyle = 'rgb(240 240 235 / 0.9)';
      pen.fillRect(x + cell / 2 - 1.5, y + 13, 3, cell - 30);
      if (random() > 0.5) {
        pen.fillStyle = 'rgb(225 215 195 / 0.75)';
        pen.fillRect(x + 13, y + 13, 9, cell - 30);
      }
      if (random() > 0.78) {
        pen.fillStyle = '#c9cbc9';
        pen.fillRect(x + 20, y + cell - 17, 22, 11);
      }
      if (random() > 0.56) lights.push([x + 13, y + 13, random()]);
    }
  });
  const lit = page(size, size, (pen) => {
    fill(pen, '#000', size);
    lights.forEach(([x, y, tone]) => {
      pen.fillStyle = tone > 0.7 ? '#bcd4ff' : '#ffcf8a';
      pen.globalAlpha = 0.45 + tone * 0.55;
      pen.fillRect(x, y, cell - 26, cell - 30);
    });
  });
  return { map: asTexture(map), emissiveMap: asTexture(lit) };
});

const leafCluster = () => once('leaf-cluster', () => {
  const random = seeded(99);
  return asTexture(page(256, 256, (pen) => {
    for (let i = 0; i < 74; i += 1) {
      const [angle, reach] = [random() * 7, Math.sqrt(random()) * 98];
      const tone = random();
      pen.save();
      pen.translate(128 + Math.cos(angle) * reach, 128 + Math.sin(angle) * reach);
      pen.rotate(random() * 7);
      pen.fillStyle = `rgb(${178 + tone * 70} ${196 + tone * 58} ${150 + tone * 60})`;
      pen.beginPath();
      pen.ellipse(0, 0, 21, 9, 0, 0, 7);
      pen.fill();
      pen.strokeStyle = 'rgb(70 95 40 / 0.5)';
      pen.beginPath();
      pen.moveTo(-19, 0);
      pen.lineTo(19, 0);
      pen.stroke();
      pen.restore();
    }
  }), { repeat: false });
});

const palmLeaf = () => once('palm-leaf', () => asTexture(page(256, 128, (pen) => {
  pen.strokeStyle = '#e4efc0';
  pen.lineCap = 'round';
  for (let i = 0; i < 46; i += 1) {
    const x = 10 + i * 5.1;
    const reach = 56 * Math.sin(Math.min(1, (i + 6) / 22) * Math.PI * 0.5) * (1 - Math.max(0, i - 30) / 20);
    for (const side of [-1, 1]) {
      pen.lineWidth = 3.6;
      pen.beginPath();
      pen.moveTo(x, 64);
      pen.quadraticCurveTo(x + 12, 64 + side * reach * 0.6, x + 26, 64 + side * reach);
      pen.stroke();
    }
  }
  pen.lineWidth = 5;
  pen.strokeStyle = '#c3cf94';
  pen.beginPath();
  pen.moveTo(0, 64);
  pen.lineTo(250, 64);
  pen.stroke();
}), { repeat: false }));

/** Small ripples, worked out from a few waves so the pattern repeats. */
export const ripples = () => once('ripples', () => {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  const random = seeded(31);
  const waves = Array.from({ length: 16 }, () => [Math.round((random() - 0.5) * 18), Math.round((random() - 0.5) * 18) || 3, random() * 7, 0.4 + random() * 0.6]);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let [dx, dy] = [0, 0];
      for (const [fx, fy, phase, strength] of waves) {
        const slope = Math.cos(((fx * x + fy * y) / size) * Math.PI * 2 + phase) * strength;
        dx += slope * fx;
        dy += slope * fy;
      }
      const [nx, ny] = [-dx * 0.022, -dy * 0.022];
      const length = Math.hypot(nx, ny, 1);
      data.set([(nx / length) * 127 + 128, (ny / length) * 127 + 128, 127 / length + 128, 255], (y * size + x) * 4);
    }
  }
  const texture = new DataTexture(data, size, size, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
});

/** A soft round spot, used for the dark contact under cars and for light on the ground at night. */
export const softSpot = () => once('spot', () => asTexture(page(128, 128, (pen) => {
  const fade = pen.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgb(255 255 255 / 1)');
  fade.addColorStop(0.45, 'rgb(255 255 255 / 0.55)');
  fade.addColorStop(1, 'rgb(255 255 255 / 0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 128, 128);
}), { repeat: false }));

/** Light given off follows the surface's own colour, so a lit room still shows what is in it. */
const lit = (material, color = '#ffe6c2') => {
  material.emissive = new Color(color);
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= diffuseColor.rgb;');
  };
  return material;
};

/** Walls get darker towards the pavement, where less light reaches them. It is what makes them stand on it. */
const grounded = (material) => {
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStand;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvStand = vec2((modelMatrix * vec4(position, 1.0)).y, abs(normal.y));');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStand;').replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= mix(1.0, mix(0.58, 1.0, smoothstep(0.0, 0.26, vStand.x)), 1.0 - smoothstep(0.3, 0.7, vStand.y));');
  };
  return material;
};

const plain = (options) => new MeshStandardMaterial({ vertexColors: true, ...options });
const textured = (name, options = {}) => plain({ roughness: 0.9, bumpScale: 1.2, ...surface(name, 512, SURFACES[name]), ...options });

const MAKERS = {
  matte: () => plain({ roughness: 0.86 }),
  satin: () => plain({ roughness: 0.42 }),
  metal: () => plain({ roughness: 0.3, metalness: 1 }),
  frame: () => plain({ roughness: 0.4, metalness: 0.65 }),
  fabric: () => plain({ roughness: 0.96, side: DoubleSide }),
  plaster: () => grounded(textured('plaster')),
  concrete: () => textured('concrete'),
  stone: () => grounded(textured('stone', { roughness: 0.6 })),
  brick: () => grounded(textured('brick', { bumpScale: 2.2 })),
  wood: () => grounded(textured('wood', { roughness: 0.62 })),
  water: () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.08, metalness: 0.1, normalMap: ripples(), normalScale: { x: 0.22, y: 0.22 }, transparent: true, opacity: 0.82, envMapIntensity: 1.2 }),
  pavers: () => textured('pavers', { roughness: 0.82 }),
  asphalt: () => textured('asphalt', { roughness: 0.94 }),
  grass: () => textured('grass', { roughness: 1, bumpScale: 3 }),
  hedge: () => textured('hedge', { roughness: 0.9, bumpScale: 4 }),
  ribs: () => textured('ribs', { roughness: 0.5, metalness: 0.2, bumpScale: 1.6 }),
  tiles: () => grounded(textured('tiles', { roughness: 0.16 })),
  card: () => textured('card', { roughness: 0.88 }),
  flats: () => new MeshStandardMaterial({ vertexColors: true, roughness: 0.75, emissive: '#ffffff', ...flats() }),
  // Thin shop glass: mostly see-through, but it picks up the sky.
  glass: () => new MeshStandardMaterial({ vertexColors: true, color: '#dff0f2', roughness: 0.04, metalness: 0.95, transparent: true, opacity: 0.2, depthWrite: false, envMapIntensity: 1.5 }),
  // A window seen from outside by day: dark, with a strong reflection.
  window: () => lit(plain({ roughness: 0.07, metalness: 0.55, envMapIntensity: 1.25 })),
  inside: () => lit(plain({ roughness: 0.8, envMapIntensity: 0.8 })),
  lamp: () => lit(plain({ roughness: 0.5 }), '#fff3dc'),
  paintwork: () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05, side: DoubleSide }),
  carglass: () => new MeshPhysicalMaterial({ vertexColors: true, roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.35, side: DoubleSide }),
  rubber: () => plain({ roughness: 0.88 }),
  bark: () => textured('concrete', { roughness: 1, bumpScale: 4 }),
  leaves: () => plain({ roughness: 0.75, map: leafCluster(), alphaTest: 0.42, side: DoubleSide }),
  palm: () => plain({ roughness: 0.6, map: palmLeaf(), alphaTest: 0.35, side: DoubleSide }),
};

/** How much wall one repeat of the pattern covers. One unit is about four metres. */
export const TILE = {
  plaster: [1.1, 1.1], concrete: [0.9, 0.9], stone: [0.9, 0.72], brick: [0.52, 0.4], wood: [0.8, 0.34], pavers: [0.95, 0.95], asphalt: [0.9, 0.9],
  grass: [0.8, 0.8], hedge: [0.42, 0.42], ribs: [0.5, 0.42], tiles: [0.5, 0.5], card: [0.7, 0.7], flats: [1.7, 1.9], bark: [0.3, 0.6], water: [3, 3],
};
export const KEEPS_UV = new Set(['leaves', 'palm']);
export const NO_SHADOW = new Set(['glass', 'water', 'inside', 'lamp']);

export const materialFor = (name) => (name.startsWith('front-') ? facadeMaterial(name) : once(`material:${name}`, MAKERS[name]));

const FONTS = { plain: '"Mukta", Arial, sans-serif', round: '"Baloo 2 Variable", "Mukta", sans-serif', serif: '"Marcellus", Georgia, serif' };

/**
 * A printed or illuminated sign. `parts` are lines of text placed by fraction of the board.
 * Without a `board` colour the letters stand directly on the wall.
 */
export function signMaterial({ id, w, h, board, parts, glow = true }) {
  return once(`sign:${id}`, () => {
    const k = Math.min(900, 1500 / w);
    const map = asTexture(page(Math.round(w * k), Math.round(h * k), (pen, width, height) => {
      if (board) {
        pen.fillStyle = board;
        pen.fillRect(0, 0, width, height);
      }
      for (const { text, x = 0.5, y = 0.5, size, ink = '#ffffff', font = 'plain', weight = 700, spacing = 0, align = 'center' } of parts) {
        pen.font = `${weight} ${size * height}px ${FONTS[font]}`;
        pen.letterSpacing = `${spacing * size * height}px`;
        pen.textAlign = align;
        pen.textBaseline = 'middle';
        if (!board) {
          pen.fillStyle = 'rgb(20 20 20 / 0.55)';
          pen.fillText(text, x * width + height * 0.02, y * height + height * 0.035, width * 0.96);
        }
        pen.fillStyle = ink;
        pen.fillText(text, x * width, y * height, width * 0.96);
      }
    }), { repeat: false });
    const material = new MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.1, roughness: 0.45, transparent: !board, alphaTest: board ? 0 : 0.05 });
    material.userData.glow = glow;
    SIGNS.add(material);
    return material;
  });
}
const SIGNS = new Set();

/** Switches every lamp, window and sign between day and night. */
export function setNight(night) {
  const level = (name, day, dark) => {
    materialFor(name).emissiveIntensity = night ? dark : day;
  };
  level('inside', 0.42, 1.25);
  level('lamp', 0.75, 3.4);
  level('window', 0, 1.5);
  level('flats', 0, 0.85);
  FACADES.forEach((name) => level(name, 0, 1.15));
  SIGNS.forEach((material) => {
    material.emissiveIntensity = night ? (material.userData.glow ? 0.95 : 0.12) : 0.1;
  });
}

/** The sky and surroundings that windows, chrome and car paint reflect. */
export function makeSky(gl, night) {
  const scene = new Scene();
  const dome = asTexture(page(16, 512, (pen, width, height) => {
    const fade = pen.createLinearGradient(0, 0, 0, height);
    const stops = night
      ? [[0, '#0b1626'], [0.42, '#1c314d'], [0.5, '#5b6076'], [0.52, '#1c2430'], [1, '#0d1219']]
      : [[0, '#3f7fc0'], [0.3, '#86b6dd'], [0.47, '#e6eef2'], [0.5, '#f4efe4'], [0.53, '#8c8a83'], [1, '#6d6a64']];
    stops.forEach(([at, color]) => fade.addColorStop(at, color));
    pen.fillStyle = fade;
    pen.fillRect(0, 0, width, height);
  }), { repeat: false });
  const add = (geometry, material, position) => {
    const mesh = new Mesh(geometry, material);
    if (position) mesh.position.set(...position);
    scene.add(mesh);
  };
  add(new SphereGeometry(60, 32, 24), new MeshBasicMaterial({ map: dome, side: BackSide }));
  const sun = new MeshBasicMaterial();
  sun.color.setRGB(...(night ? [1.6, 2, 2.8] : [34, 30, 24]));
  add(new SphereGeometry(night ? 3 : 4.5, 16, 12), sun, [-26, 34, 28]);
  // The other side of the street, so reflections have edges in them.
  const random = seeded(12);
  for (let i = 0; i < 16; i += 1) {
    const angle = (i / 16) * Math.PI * 2;
    const height = 5 + random() * 13;
    const tone = night ? 0.02 + random() * 0.05 : 0.22 + random() * 0.35;
    const block = new MeshBasicMaterial();
    block.color.setRGB(tone, tone * 0.98, tone * 0.93);
    add(new BoxGeometry(6 + random() * 6, height, 6), block, [Math.cos(angle) * 40, height / 2 - 1, Math.sin(angle) * 40]);
    if (night) {
      const glow = new MeshBasicMaterial();
      glow.color.setRGB(3.4, 2.3, 1.1);
      add(new BoxGeometry(1.6, 0.9, 1.6), glow, [Math.cos(angle + 0.1) * 34, 2 + random() * 5, Math.sin(angle + 0.1) * 34]);
    }
  }
  const generator = new PMREMGenerator(gl);
  const target = generator.fromScene(scene, 0.015);
  generator.dispose();
  scene.traverse((object) => {
    object.geometry?.dispose();
    object.material?.dispose();
  });
  dome.dispose();
  return target;
}

/** Signs are drawn once, so the shop fonts have to be there first. */
export const fontsReady = () => Promise.race([
  Promise.all([document.fonts.load('700 64px "Mukta"'), document.fonts.load('700 64px "Baloo 2 Variable"'), document.fonts.load('400 64px "Marcellus"')]),
  new Promise((carryOn) => setTimeout(carryOn, 2500)),
]).catch(() => {});
