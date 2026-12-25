import { Color, MeshStandardMaterial } from 'three';
import { asTexture, once, page, seeded } from './materials';

/*
 * Fronts for the ordinary buildings of the city. One picture holds six by six windows, no two alike:
 * its colour, its relief, how glossy each part is, and which rooms have a light on after dark.
 */
export const BAY = 0.7;
export const FLOOR = 0.62;
export const GRID = 6;
const SIZE = 1024;
const CELL = SIZE / GRID;

const STYLES = {
  render: { wall: '#ece7dc', frame: '#f3efe6', window: [0.2, 0.17, 0.6, 0.6], shade: true, stain: 0.5 },
  brickwork: { wall: '#8d4a38', frame: '#ece4d4', window: [0.22, 0.16, 0.56, 0.64], shade: false, stain: 0.25 },
  office: { wall: '#c3c9cb', frame: '#2b3338', window: [0.045, 0.16, 0.91, 0.76], shade: false, stain: 0 },
  tower: { wall: '#d9d6ce', frame: '#59646a', window: [0.08, 0.14, 0.84, 0.7], shade: false, stain: 0.3 },
};
export const FACADES = Object.keys(STYLES).map((name) => `front-${name}`);

function paint(name) {
  const { wall, frame, window: [wx, wy, ww, wh], shade, stain } = STYLES[name];
  const random = seeded(name.length * 977 + 13);
  const office = name === 'office';
  let relief;
  let gloss;
  let lights;
  const layer = (style) => page(SIZE, SIZE, (pen) => { pen.fillStyle = style; pen.fillRect(0, 0, SIZE, SIZE); });
  const color = page(SIZE, SIZE, (pen) => {
    pen.fillStyle = wall;
    pen.fillRect(0, 0, SIZE, SIZE);
    const [bump, shine, glow] = ['rgb(150 150 150)', 'rgb(0 215 0)', '#000'].map(layer);
    [relief, gloss, lights] = [bump, shine, glow];
    const [r, g, l] = [bump, shine, glow].map((canvas) => canvas.getContext('2d'));
    if (name === 'brickwork') {
      const h = CELL / 20;
      for (let row = 0; row < 20 * GRID; row += 1) for (let n = -1; n < 10 * GRID; n += 1) {
        const tone = random();
        const [x, w] = [(n + (row % 2) / 2) * (CELL / 10), CELL / 10];
        pen.fillStyle = `rgb(${128 + tone * 44} ${62 + tone * 26} ${46 + tone * 20})`;
        pen.fillRect(x + 1, row * h + 1, w - 2, h - 2);
        r.fillStyle = 'rgb(175 175 175)';
        r.fillRect(x + 1, row * h + 1, w - 2, h - 2);
      }
    } else for (let i = 0; i < 140; i += 1) {
      const [x, y, size] = [random() * SIZE, random() * SIZE, 30 + random() * 120];
      const spot = pen.createRadialGradient(x, y, 0, x, y, size);
      const light = random() > 0.5;
      spot.addColorStop(0, light ? 'rgb(255 255 255 / 0.08)' : 'rgb(70 62 50 / 0.06)');
      spot.addColorStop(1, light ? 'rgb(255 255 255 / 0)' : 'rgb(70 62 50 / 0)');
      pen.fillStyle = spot;
      pen.fillRect(x - size, y - size, size * 2, size * 2);
    }
    for (let cell = 0; cell < GRID * GRID; cell += 1) {
      const [cx, cy] = [(cell % GRID) * CELL, Math.floor(cell / GRID) * CELL];
      const [x, y, w, h] = [cx + wx * CELL, cy + wy * CELL, ww * CELL, wh * CELL];
      const lit = random() > (office ? 0.55 : 0.5);
      // The wall gets darker under every ledge, and rain runs down from the sills.
      const under = pen.createLinearGradient(0, cy, 0, cy + CELL * 0.2);
      under.addColorStop(0, 'rgb(20 22 26 / 0.34)');
      under.addColorStop(1, 'rgb(20 22 26 / 0)');
      pen.fillStyle = under;
      pen.fillRect(cx, cy, CELL, CELL * 0.2);
      if (random() < stain) {
        const run = pen.createLinearGradient(0, y + h, 0, cy + CELL);
        run.addColorStop(0, 'rgb(60 52 42 / 0.3)');
        run.addColorStop(1, 'rgb(60 52 42 / 0)');
        pen.fillStyle = run;
        [0, w - 9].forEach((side) => pen.fillRect(x + side + random() * 4, y + h, 5 + random() * 9, CELL * 0.22));
      }
      // The opening: a pale surround, then a deep frame.
      pen.fillStyle = frame;
      pen.fillRect(x - 9, y - 9, w + 18, h + 18);
      r.fillStyle = 'rgb(205 205 205)';
      r.fillRect(x - 9, y - 9, w + 18, h + 18);
      r.fillStyle = 'rgb(40 40 40)';
      r.fillRect(x, y, w, h);
      // Glass, with the sky in its upper part.
      const sky = pen.createLinearGradient(x, y, x + w * 0.35, y + h);
      const cool = random() * 22;
      sky.addColorStop(0, `rgb(${96 + cool} ${124 + cool} ${142 + cool})`);
      sky.addColorStop(0.42, `rgb(${50 + cool} ${68 + cool} ${80 + cool})`);
      sky.addColorStop(1, `rgb(${24 + cool} ${32 + cool} ${38 + cool})`);
      pen.fillStyle = sky;
      pen.fillRect(x, y, w, h);
      g.fillStyle = 'rgb(0 26 165)';
      g.fillRect(x, y, w, h);
      if (lit) {
        const room = l.createLinearGradient(0, y, 0, y + h);
        const warm = random();
        const [bright, dim] = office ? ['#dfe9f2', '#7d8d9b'] : warm > 0.85 ? ['#a9c4ee', '#3c5377'] : warm > 0.4 ? ['#ffd08a', '#8d5a26'] : ['#ffb45e', '#6b3a14'];
        room.addColorStop(0, bright);
        room.addColorStop(1, dim);
        l.globalAlpha = 0.45 + random() * 0.55;
        l.fillStyle = room;
        l.fillRect(x, y, w, h);
        l.globalAlpha = 1;
        // Somebody's furniture.
        l.fillStyle = 'rgb(20 12 6 / 0.75)';
        if (random() > 0.35) l.fillRect(x + random() * w * 0.6, y + h * (0.66 + random() * 0.15), w * (0.2 + random() * 0.25), h * 0.4);
      }
      if (!office && random() > 0.3) {
        const cloth = ['#e8dfcd', '#d5bfa0', '#c4d0d2', '#dfc6bb', '#b9c4a4'][Math.floor(random() * 5)];
        const width = w * (0.12 + random() * 0.24);
        [x, x + w - width].forEach((at) => {
          for (let fold = 0; fold < 5; fold += 1) {
            pen.fillStyle = cloth;
            pen.globalAlpha = 0.62 + (fold % 2) * 0.24;
            pen.fillRect(at + (fold * width) / 5, y, width / 5 + 0.5, h);
            if (lit) { l.fillStyle = 'rgb(40 22 8 / 0.42)'; l.fillRect(at + (fold * width) / 5, y, width / 10, h); }
          }
          pen.globalAlpha = 1;
          g.fillStyle = 'rgb(0 120 40)';
          g.fillRect(at, y, width, h);
        });
      }
      if (office && random() > 0.55) {
        pen.fillStyle = 'rgb(222 224 220 / 0.7)';
        const drop = h * (0.15 + random() * 0.4);
        pen.fillRect(x, y, w, drop);
      }
      // Bars across the glass.
      const bars = office ? [0.333, 0.667] : [0.5];
      [pen, r, g, l].forEach((target, i) => {
        target.fillStyle = [frame, 'rgb(170 170 170)', 'rgb(0 150 20)', '#000'][i];
        bars.forEach((part) => target.fillRect(x + w * part - 4, y, 8, h));
        target.fillRect(x, y + h * (office ? 0.26 : 0.7) - 3, w, 6);
      });
      // Depth: the head and one side of the opening throw a shadow on the glass.
      const head = pen.createLinearGradient(0, y, 0, y + 34);
      head.addColorStop(0, 'rgb(8 10 14 / 0.72)');
      head.addColorStop(1, 'rgb(8 10 14 / 0)');
      pen.fillStyle = head;
      pen.fillRect(x, y, w, 34);
      pen.fillStyle = 'rgb(8 10 14 / 0.4)';
      pen.fillRect(x, y, 9, h);
      if (!office) {
        pen.fillStyle = '#f4f0e6';
        pen.fillRect(x - 16, y + h + 8, w + 32, 11);
        pen.fillStyle = 'rgb(20 20 22 / 0.4)';
        pen.fillRect(x - 16, y + h + 19, w + 32, 9);
        r.fillStyle = 'rgb(240 240 240)';
        r.fillRect(x - 16, y + h + 8, w + 32, 11);
      }
      if (shade) {
        pen.fillStyle = '#d9d3c5';
        pen.fillRect(x - 20, y - 26, w + 40, 14);
        pen.fillStyle = 'rgb(16 18 22 / 0.42)';
        pen.fillRect(x - 20, y - 12, w + 40, 13);
        r.fillStyle = 'rgb(250 250 250)';
        r.fillRect(x - 20, y - 26, w + 40, 14);
      }
    }
  });
  const flat = { color: false };
  return { map: asTexture(color), bumpMap: asTexture(relief, flat), shine: asTexture(gloss, flat), emissiveMap: asTexture(lights) };
}

export const facadeMaterial = (name) => once(`facade:${name}`, () => {
  const { map, bumpMap, shine, emissiveMap } = paint(name.slice(6));
  return new MeshStandardMaterial({ vertexColors: true, map, bumpMap, bumpScale: 2.4, roughnessMap: shine, metalnessMap: shine, roughness: 1, metalness: 1, emissive: new Color('#ffffff'), emissiveMap, emissiveIntensity: 0, envMapIntensity: 1.15 });
});
