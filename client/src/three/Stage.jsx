import { useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Canvas, useFrame } from '@react-three/fiber';
import { useInView, useReducedMotion } from 'framer-motion';
import { MathUtils, Vector3 } from 'three';
import { Building, FrontDoor, Parcel } from './buildings';
import { Ball, Box, Cyl, Night, PAINT as P } from './kit';
import { Town } from './Town';
import { Vehicle } from './vehicles';

/**
 * Keeps the model in frame at any size and leans the camera a little towards the pointer.
 * `span` is how wide and tall the subject is, in scene units.
 */
function Rig({ from, look, span, sway }) {
  const direction = useRef(null);
  const target = useRef(new Vector3(...look));
  const lean = useRef([0, 0]);
  useFrame((state, dt) => {
    direction.current ??= new Vector3(...from).sub(target.current).normalize();
    const { camera, size, pointer } = state;
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(span[1] / 2 / half, span[0] / 2 / (half * (size.width / size.height)));
    const k = 1 - Math.exp(-3 * dt);
    lean.current[0] += (pointer.x * sway - lean.current[0]) * k;
    lean.current[1] += (pointer.y * sway * 0.35 - lean.current[1]) * k;
    camera.position.copy(direction.current).multiplyScalar(distance).applyAxisAngle(camera.up, lean.current[0]);
    camera.position.y += lean.current[1] * distance * 0.4;
    camera.position.add(target.current);
    camera.lookAt(target.current);
  });
  return null;
}

const Lights = ({ night, size = 9 }) => (
  <>
    <hemisphereLight args={night ? ['#5f83ad', '#141f2e', 0.95] : ['#ffffff', '#cddbe0', 1.9]} />
    <directionalLight
      position={[-6, 11, 8]}
      intensity={night ? 0.75 : 2.1}
      color={night ? '#a9c6ec' : '#fff3df'}
      castShadow
      shadow-mapSize={[1536, 1536]}
      shadow-bias={-0.0004}
      shadow-normalBias={0.03}
      shadow-camera-left={-size}
      shadow-camera-right={size}
      shadow-camera-top={size}
      shadow-camera-bottom={-size}
      shadow-camera-far={32}
    />
  </>
);

/** Turns the model gently from side to side so its depth is visible. */
function Turntable({ children, still }) {
  const ref = useRef();
  useFrame(({ clock }) => {
    if (!still) ref.current.rotation.y = Math.sin(clock.elapsedTime * 0.45) * 0.32;
  });
  return <group ref={ref} dispose={null}>{children}</group>;
}

const Plinth = ({ color, r = 1.85 }) => (
  <>
    <Cyl a={r} b={r + 0.06} h={0.26} p={[0, -0.13, 0]} c={P.white} n={56} />
    <Cyl a={r - 0.14} h={0.05} p={[0, 0.005, 0]} c={color} n={56} />
  </>
);

const GROUND = { Shopping: '#9fd0d2', Food: '#f3b8a8', Grocery: '#b5d8a4', Pharmacy: '#b3d3ee', Stay: '#d9b9d8', Ride: '#ffdf8a', HomeService: '#f8cda1' };

/** The road slides back under a parked vehicle, so it looks as if it is driving. */
function Road() {
  const dashes = useRef();
  useFrame((_, dt) => {
    dashes.current.position.x = (dashes.current.position.x - dt * 1.7) % 0.8;
  });
  return (
    <>
      <Box s={[4.6, 0.22, 1.7]} p={[0, -0.11, 0]} c={P.road} r={0.08} />
      <Box s={[4.6, 0.26, 0.24]} p={[0, -0.09, -0.94]} c={P.steel} r={0.05} />
      <group ref={dashes}>
        {[-1.6, -0.8, 0, 0.8, 1.6].map((x) => <Box key={x} s={[0.4, 0.02, 0.06]} p={[x, 0.005, 0.58]} c={P.white} r={0.005} />)}
      </group>
    </>
  );
}

function Drop({ children }) {
  const ref = useRef();
  const fall = useRef({ y: 3.2, v: 0 });
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.04);
    const f = fall.current;
    f.v -= 14 * dt;
    f.y += f.v * dt;
    if (f.y < 0) {
      f.y = 0;
      f.v = Math.abs(f.v) > 0.8 ? -f.v * 0.42 : 0;
    }
    ref.current.position.y = f.y;
  });
  return <group ref={ref}>{children}</group>;
}

const SCENES = {
  town: { from: [0, 9.2, 15.5], look: [0, 0.85, -0.55], span: [15, 8.4], sway: 0.16, light: 9 },
  hub: { from: [3.4, 2.9, 6.4], look: [0, 1.12, 0], span: [4.1, 3.95], sway: 0.3, light: 3.6 },
  vehicle: { from: [2.6, 1.9, 4.6], look: [0, 0.45, 0], span: [3.3, 1.9], sway: 0.35, light: 3 },
  parcel: { from: [2.4, 2.1, 4.4], look: [0, 0.5, 0], span: [2.9, 2.5], sway: 0.35, light: 3 },
  door: { from: [2, 2, 6.2], look: [0, 1.4, 0], span: [3.7, 3.7], sway: 0.28, light: 3.6 },
};

function Subject({ scene, id, onOpen, still }) {
  if (scene === 'town') return <Town onOpen={onOpen} />;
  if (scene === 'vehicle') return <><Road /><group key={id} position={[0, 0.01, 0]}><Drop><Vehicle kind={id} speed={still ? 0 : 9} k={1.25} /></Drop></group></>;
  if (scene === 'door') return <Turntable still={still}><Plinth color="#b3d3ee" r={1.95} /><FrontDoor /></Turntable>;
  if (scene === 'parcel') {
    return (
      <Turntable still={still}>
        <Plinth color="#ffdf8a" r={1.15} />
        {id === 'open' ? <><Parcel open={1} /><Ball r={0.05} p={[0.75, 0.06, 0.55]} c={P.tape} /></> : <Drop><Parcel /></Drop>}
      </Turntable>
    );
  }
  return <Turntable still={still}><Plinth color={GROUND[id]} /><Building id={id} active={id === 'Food'} /></Turntable>;
}

export default function Stage({ scene, id, night }) {
  const box = useRef(null);
  const visible = useInView(box, { margin: '80px' });
  const still = useReducedMotion();
  const navigate = useNavigate();
  const setup = SCENES[scene];
  const small = window.innerWidth < 768;

  return (
    <div ref={box} className="h-full w-full">
      <Canvas
        flat
        shadows="percentage"
        dpr={[1, small ? 1.5 : 1.75]}
        // Nothing is drawn while the scene is off screen, and only one frame for people who prefer less motion.
        frameloop={!visible ? 'never' : still ? 'demand' : 'always'}
        camera={{ fov: 28, near: 0.5, far: 90, position: setup.from }}
        gl={{ antialias: true, alpha: true, powerPreference: 'low-power' }}
        style={{ touchAction: 'pan-y' }}
      >
        <Night.Provider value={night}>
          <Lights night={night} size={setup.light} />
          <Rig from={setup.from} look={setup.look} span={setup.span} sway={still ? 0 : setup.sway} />
          <Subject scene={scene} id={id} still={still} onOpen={scene === 'town' && id !== 'quiet' ? (service) => navigate(service.path) : undefined} />
        </Night.Provider>
      </Canvas>
    </div>
  );
}
