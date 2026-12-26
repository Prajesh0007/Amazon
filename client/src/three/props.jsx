import { Contact, Model, Sign } from './Model';
import { LightPool } from './street';

/* ---------- Delivery box ---------- */

const carton = (open) => (b) => {
  const kraft = '#ffffff';
  const t = 0.012;
  [-1, 1].forEach((side) => {
    b.box('card', [1, 0.66, t], [0, 0.33, side * (0.36 - t / 2)], kraft, { r: 0.004 });
    b.box('card', [t, 0.66, 0.72], [side * (0.5 - t / 2), 0.33, 0], kraft, { r: 0.004 });
  });
  b.box('card', [1, t, 0.72], [0, t / 2, 0], '#d8c8b4');
  if (open) {
    // Flaps folded back, crumpled paper inside.
    [-1, 1].forEach((side) => {
      b.box('card', [0.98, t * 0.8, 0.355], [0, 0.6, side * 0.49], kraft, { turn: [side * 0.72, 0, 0], r: 0.003 });
      b.box('card', [0.355, t * 0.8, 0.7], [side * 0.62, 0.57, 0], kraft, { turn: [0, 0, side * -0.88], r: 0.003 });
    });
    for (let i = 0; i < 46; i += 1) b.box('fabric', [0.2, 0.003, 0.16], [(b.random() - 0.5) * 0.74, 0.18 + b.random() * 0.17, (b.random() - 0.5) * 0.48], i % 3 ? '#c9a878' : '#b8935f', { turn: [b.random() * 2 - 1, b.random() * 6, b.random() * 2 - 1] });
    return;
  }
  [-1, 1].forEach((side) => b.box('card', [0.998, t, 0.3585], [0, 0.66, side * 0.1805], kraft, { r: 0.003 }));
  b.box('satin', [1.004, 0.003, 0.105], [0, 0.668, 0], '#b98d56');
  [-1, 1].forEach((side) => b.box('satin', [0.003, 0.16, 0.105], [side * 0.502, 0.588, 0], '#b98d56'));
};

const LABEL = {
  id: 'parcel-label', w: 0.36, h: 0.25, board: '#f7f6f2', glow: false,
  parts: [
    { text: 'DELIVER TO', x: 0.06, y: 0.12, size: 0.085, ink: '#4a4a48', align: 'left', spacing: 0.06 },
    { text: 'Your front door', x: 0.06, y: 0.27, size: 0.15, ink: '#17191b', align: 'left' },
    { text: 'Mumbai 400 001', x: 0.06, y: 0.42, size: 0.11, ink: '#17191b', align: 'left', weight: 600 },
    { text: '|| ||| | |||| || | ||| || |||| | || |||', y: 0.7, size: 0.3, ink: '#17191b' },
    { text: 'TC 2041 7730 118', y: 0.91, size: 0.09, ink: '#17191b', weight: 600 },
  ],
};

export const Parcel = ({ open = false, ...rest }) => (
  <group {...rest}>
    <Contact size={[1.45, 1.15]} strength={0.7} />
    <Model id={open ? 'carton-open' : 'carton'} make={carton(open)} />
    <Sign {...LABEL} at={[-0.22, 0.4, 0.3612]} />
    {!open && <Sign id="this-side-up" w={0.16} h={0.2} at={[0.33, 0.38, 0.3612]} glow={false} parts={[{ text: '↑↑', y: 0.32, size: 0.5, ink: '#5b3a1c' }, { text: 'THIS WAY UP', y: 0.78, size: 0.13, ink: '#5b3a1c' }]} />}
  </group>
);

/* ---------- A house front, for the sign-in page ---------- */

function frontage(b) {
  // Brick wall with an opening, stone surround. The brick ends inside the stone: level with its face, the two would flicker.
  [-1, 1].forEach((side) => b.box('brick', [0.8, 2.62, 0.2], [side * 0.95, 1.31, -0.16], '#ffffff'));
  b.box('brick', [1.1, 0.62, 0.2], [0, 2.31, -0.16], '#ffffff');
  b.box('concrete', [2.78, 0.09, 0.3], [0, 2.66, -0.12], '#eeeae1', { r: 0.008 });
  [-1, 1].forEach((side) => b.box('concrete', [0.11, 2.02, 0.26], [side * 0.565, 1.01, -0.13], '#f1ede4', { r: 0.008 }));
  b.box('concrete', [1.26, 0.13, 0.28], [0, 2.06, -0.12], '#f1ede4', { r: 0.008 });
  b.box('concrete', [0.16, 0.2, 0.3], [0, 2.09, -0.11], '#f6f3ec', { r: 0.01 });

  // Four-panel painted door under a fanlight.
  const paint = '#14506b';
  b.box('lamp', [0.96, 0.24, 0.01], [0, 1.86, -0.13], '#d9a65c');
  b.box('glass', [0.98, 0.26, 0.01], [0, 1.86, -0.08]);
  [-0.24, 0, 0.24].forEach((x) => b.box('satin', [0.018, 0.27, 0.03], [x, 1.86, -0.085], '#f1ede4'));
  b.box('satin', [1.04, 0.05, 0.08], [0, 1.715, -0.09], '#f1ede4', { r: 0.006 });
  b.box('paintwork', [0.98, 1.68, 0.05], [0, 0.86, -0.1], paint, { r: 0.004 });
  [-0.235, 0.235].forEach((x) => [[1.22, 0.7], [0.4, 0.56]].forEach(([y, h]) => {
    b.box('satin', [0.36, h, 0.008], [x, y, -0.0755], '#0d3a4e');
    [-1, 1].forEach((side) => {
      b.box('paintwork', [0.02, h, 0.018], [x + side * 0.18, y, -0.072], paint, { r: 0.006 });
      b.box('paintwork', [0.38, 0.02, 0.018], [x, y + side * (h / 2), -0.072], paint, { r: 0.006 });
    });
    b.box('paintwork', [0.29, h - 0.09, 0.02], [x, y, -0.074], paint, { r: 0.008 });
  }));
  // Brass furniture.
  const brass = '#d9b25a';
  b.box('metal', [0.24, 0.062, 0.012], [0, 0.79, -0.066], brass, { r: 0.005 });
  b.box('satin', [0.19, 0.02, 0.014], [0, 0.79, -0.064], '#33291a');
  b.cyl('metal', 0.034, 0.012, [0.41, 0.93, -0.068], brass, { turn: [Math.PI / 2, 0, 0], n: 26 });
  b.cyl('metal', 0.012, 0.05, [0.41, 0.93, -0.045], brass, { turn: [Math.PI / 2, 0, 0], n: 14 });
  b.ball('metal', 0.032, [0.41, 0.93, -0.012], brass, { scale: [1, 1, 0.75], n: 24 });
  b.cyl('metal', 0.02, 0.014, [0.41, 1.1, -0.068], brass, { turn: [Math.PI / 2, 0, 0], n: 20 });
  b.ring('metal', 0.055, 0.0105, [0, 1.42, -0.045], brass, { n: 34 });
  b.ball('metal', 0.022, [0, 1.485, -0.055], brass);

  // Steps, mat, planters, wall lamps, bell.
  b.box('stone', [1.5, 0.1, 0.62], [0, -0.03, 0.16], '#e4dfd5', { r: 0.01 });
  b.box('stone', [1.9, 0.1, 0.96], [0, -0.13, 0.26], '#e4dfd5', { r: 0.01 });
  b.box('fabric', [0.72, 0.014, 0.36], [0, 0.028, 0.18], '#6b4c30', { r: 0.005 });
  [-1, 1].forEach((side) => {
    b.box('frame', [0.07, 0.22, 0.02], [side * 0.86, 1.62, -0.05], '#1d2124', { r: 0.006 });
    b.tube('frame', [[side * 0.86, 1.66, -0.04], [side * 0.86, 1.73, 0.04], [side * 0.86, 1.7, 0.1]], 0.009, '#1d2124', { n: 14 });
    b.box('frame', [0.13, 0.014, 0.13], [side * 0.86, 1.685, 0.1], '#1d2124');
    b.cyl('frame', 0.075, 0.05, [side * 0.86, 1.715, 0.1], '#1d2124', { top: 0.012, n: 4, turn: [0, Math.PI / 4, 0] });
    b.box('lamp', [0.06, 0.13, 0.06], [side * 0.86, 1.6, 0.1], '#ffe3a8', { r: 0.01 });
    b.box('glass', [0.105, 0.16, 0.105], [side * 0.86, 1.6, 0.1]);
    b.box('frame', [0.12, 0.012, 0.12], [side * 0.86, 1.515, 0.1], '#1d2124');
    [-1, 1].forEach((x) => [-1, 1].forEach((z) => b.box('frame', [0.008, 0.17, 0.008], [side * 0.86 + x * 0.054, 1.6, 0.1 + z * 0.054], '#1d2124')));
    b.cyl('concrete', 0.13, 0.3, [side * 0.92, 0.01 - 0.03, 0.2], '#4d5254', { top: 0.17, n: 30 });
    b.cyl('matte', 0.155, 0.01, [side * 0.92, 0.125, 0.2], '#3b2d20', { n: 26 });
    b.cyl('bark', 0.012, 0.36, [side * 0.92, 0.28, 0.2], '#6f5d49', { n: 8 });
    b.ball('hedge', 0.22, [side * 0.92, 0.55, 0.2], '#ffffff', { n: 30 });
    b.ball('hedge', 0.14, [side * 0.92, 0.84, 0.2], '#ffffff', { n: 26 });
  });
  b.box('metal', [0.05, 0.09, 0.012], [0.72, 1.12, -0.052], brass, { r: 0.004 });
  b.cyl('lamp', 0.012, 0.016, [0.72, 1.12, -0.046], '#ffe3a8', { turn: [Math.PI / 2, 0, 0], n: 16 });
}

export const FrontDoor = () => (
  <group position={[0, 0.18, 0]}>
    <Contact size={[3.6, 2.2]} at={[0, -0.175, 0.2]} strength={0.55} />
    <Model id="front-door" make={frontage} />
    <Sign id="house-number" w={0.2} h={0.14} at={[-0.74, 1.12, -0.055]} board="#16405a" parts={[{ text: '27', size: 0.8, ink: '#f6f3ec', font: 'serif' }]} />
    <LightPool at={[0, 0.04, 0.35]} size={[2.6, 1.6]} strength={0.4} />
  </group>
);
