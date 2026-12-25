import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useGo } from '../components/Link';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useInView, useReducedMotion } from 'framer-motion';
import { MathUtils, Vector3 } from 'three';
import Effects from './Effects';
import { Night } from './Model';
import { makeSky, setNight } from './materials';
import { Outlet } from './outlets';
import { Walker } from './people';
import { FrontDoor, Parcel } from './props';
import { Route } from './route';
import { Forecourt, LightPool, MovingRoad } from './street';
import { Town, angleOf, spotAt } from './Town';
import { Vehicle, sizeOf } from './vehicles';

/**
 * Keeps the subject in frame at any size, drifts slowly and leans a little towards the pointer.
 * `span` is how wide and tall the subject is, in scene units.
 */
function Rig({ from, look, span, sway, drift = 0, orbit = 0 }) {
  const direction = useRef(null);
  const target = useRef(new Vector3(...look));
  const lean = useRef([0, 0]);
  const walked = useRef(0);
  useFrame((state, dt) => {
    direction.current ??= new Vector3(...from).sub(target.current).normalize();
    const { camera, size, pointer, clock } = state;
    const half = Math.tan(MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(span[1] / 2 / half, span[0] / 2 / (half * (size.width / size.height)));
    const k = 1 - Math.exp(-3 * dt);
    lean.current[0] += (pointer.x * sway - lean.current[0]) * k;
    lean.current[1] += (pointer.y * sway * 0.35 - lean.current[1]) * k;
    walked.current += (Math.min(1, window.scrollY / (window.innerHeight * 0.75)) - walked.current) * (1 - Math.exp(-7 * dt));
    const along = walked.current * orbit;
    camera.position.copy(direction.current).multiplyScalar(distance).applyAxisAngle(camera.up, lean.current[0] + Math.sin(clock.elapsedTime * 0.22) * drift - along);
    camera.position.y += lean.current[1] * distance * 0.3 + Math.abs(along) * distance * 0.24;
    camera.position.add(target.current);
    camera.lookAt(target.current);
  });
  return null;
}

const EYE = [0, 2.35, 15.6];
/** Across the garden at eye level. Dragging looks along the street, and picking a building goes up to its door. */
function StreetRig({ still, going }) {
  const gl = useThree((state) => state.gl);
  const view = useRef({ turn: 0, to: 0, near: 0, intro: still ? 1 : 0 });
  useEffect(() => {
    let last = null;
    const down = (event) => { last = event.clientX; };
    const move = (event) => {
      if (last === null) return;
      const { camera } = view.current;
      const wide = Math.atan(Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect) * 2;
      const limit = Math.max(0.05, 0.62 - wide / 2);
      view.current.to = MathUtils.clamp(view.current.to - ((event.clientX - last) / window.innerWidth) * wide, -limit, limit);
      last = event.clientX;
    };
    const up = () => { last = null; };
    const box = gl.domElement;
    box.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => {
      box.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
  }, [gl]);
  useFrame(({ camera, pointer, clock }, step) => {
    const dt = Math.min(step, 0.05);
    const now = view.current;
    now.camera = camera;
    // Wide screens hold the whole street. Narrow ones show part of it, and the rest is a drag away.
    const fov = MathUtils.clamp(MathUtils.radToDeg(Math.atan(0.64 / camera.aspect)) * 2, 30, 40);
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    const lean = still ? 0 : pointer.x * 0.03 + Math.sin(clock.elapsedTime * 0.2) * 0.012;
    now.turn += (now.to + lean - now.turn) * (1 - Math.exp(-5 * dt));
    now.intro += (1 - now.intro) * (1 - Math.exp(-1.9 * dt));
    if (going) now.near = Math.min(1, now.near + dt / 0.75);
    const eased = now.near * now.near * (3 - 2 * now.near);
    const [away, high] = [(1 - now.intro) * 5, (1 - now.intro) * 6];
    camera.position.set(EYE[0] + Math.sin(-now.turn) * 1.2, EYE[1] + high, EYE[2] + away);
    const look = new Vector3(Math.sin(now.turn) * 17, 2.75 - high * 0.25, EYE[2] - Math.cos(now.turn) * 17);
    if (going) {
      const [x, , z] = spotAt(angleOf(going), 7.6);
      const [fx, , fz] = spotAt(angleOf(going), 12);
      camera.position.lerp(new Vector3(x, 0.85, z), eased);
      look.lerp(new Vector3(fx, 0.75, fz), eased);
    }
    camera.lookAt(look);
  });
  return null;
}

/** Sky reflections, sun or moon, and the day or night state of every lamp and window. */
function Weather({ night, size, detail, close }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene, invalidate } = get();
    const sky = makeSky(gl, night);
    scene.environment = sky.texture;
    scene.environmentIntensity = night ? (close ? 3 : 1.5) : 0.72;
    setNight(night);
    invalidate();
    return () => {
      scene.environment = null;
      sky.dispose();
    };
  }, [get, night, close]);
  return (
    <>
      {night && close && <pointLight position={[-size * 0.45, size * 0.55, size * 0.8]} color="#ffd2a0" intensity={size * size * 1.1} />}
      <directionalLight
        position={close ? [-7, 12, 9.5] : [-13, 12, 11]}
        intensity={night ? 1.1 : 3.1}
        color={night ? '#9db8e6' : '#ffeed6'}
        castShadow
        shadow-mapSize={[detail, detail]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.012}
        shadow-radius={2.5}
        shadow-camera-left={-size}
        shadow-camera-right={size}
        shadow-camera-top={size}
        shadow-camera-bottom={-size}
        shadow-camera-far={40}
      />
    </>
  );
}

/** Rolls in from the left and comes to rest over the road that keeps moving. */
function DriveIn({ children, still }) {
  const ref = useRef();
  const x = useRef(still ? 0 : -1.5);
  useFrame(({ clock }, dt) => {
    x.current += (0 - x.current) * (1 - Math.exp(-3.2 * Math.min(dt, 0.05)));
    ref.current.position.x = x.current;
    // A vehicle at speed is never completely still on its springs.
    if (!still) ref.current.position.y = Math.sin(clock.elapsedTime * 9) * 0.0012;
  });
  return <group ref={ref}>{children}</group>;
}

function SetDown({ children, still }) {
  const ref = useRef();
  const y = useRef(still ? 0 : 0.9);
  useFrame((_, dt) => {
    y.current += (0 - y.current) * (1 - Math.exp(-4.5 * Math.min(dt, 0.05)));
    ref.current.position.y = y.current;
  });
  return <group ref={ref}>{children}</group>;
}

const SCENES = {
  town: { from: EYE, light: 11, fov: 34 },
  hub: { from: [2.7, 1.75, 6.6], look: [0, 0.8, 0.1], span: [3.25, 2.5], sway: 0.26, drift: 0.08, orbit: 0.85, light: 3.4, fov: 26 },
  vehicle: { from: [2.6, 1.25, 4.4], look: [0, 0.17, 0], span: [1.35, 0.72], sway: 0.4, drift: 0.12, orbit: 1.1, light: 1.5, fov: 18 },
  parcel: { from: [2.2, 1.7, 4.4], look: [0, 0.32, 0], span: [2.1, 1.5], sway: 0.35, drift: 0.12, orbit: 0.9, light: 2.8, fov: 26 },
  route: { from: [0.5, 2.3, 8], look: [0, 0.62, 0], span: [6.7, 2.25], sway: 0.16, drift: 0.02, orbit: 0.2, light: 5, fov: 24 },
  door: { from: [1.6, 1.2, 6.4], look: [0, 1.38, 0], span: [3, 3.15], sway: 0.24, drift: 0.07, orbit: 0.4, light: 3.2, fov: 26 },
};

/** How tall each outlet is, so that it stands in the middle of the picture. */
const HEIGHTS = { Shopping: 2.02, Food: 1.5, Grocery: 1.32, Pharmacy: 1.98, Stay: 3.15, Ride: 1.45, HomeService: 1.9, Villa: 1.5, Cabin: 1.62, Houseboat: 1.05 };
/** What each place stands on, when that is not a pavement. */
const GROUND = { Cabin: 'grass', Houseboat: 'water' };
/** Passers-by keep clear of what stands on the pavement: [look, distance from the front, pace, start]. */
const PASSERS = {
  Shopping: [[1, 1.02, 0.17, 0.4], [3, 1.1, 0.15, 4.4]], Food: [[1, 1.1, 0.16, 5]], Grocery: [[0, 1.08, 0.17, 4.6]],
  Pharmacy: [[2, 1.06, 0.15, 1], [3, 1.12, 0.18, 5]], Stay: [[1, 1.1, 0.15, 5.4]], Ride: [[4, 1.1, 0.16, 5]],
};
/** Every vehicle fills the same space, so a motorcycle is not a speck next to an SUV. */
const scaleOf = (kind) => 1 / Math.max(0.72, sizeOf(kind)[0]);
const framing = (scene, id) => {
  const setup = SCENES[scene];
  if (scene === 'vehicle') {
    const height = sizeOf(id)[1] * scaleOf(id);
    return { ...setup, look: [0.02, height / 2 - 0.07, 0], span: [setup.span[0], height + 0.36] };
  }
  const height = scene === 'hub' && HEIGHTS[id];
  return height ? { ...setup, look: [0, height / 2 - 0.06, 0.1], span: [setup.span[0], height + 0.62] } : setup;
};

function Subject({ scene, id, onOpen, still, large, night }) {
  if (scene === 'town') return <Town onOpen={onOpen} large={large} night={night} />;
  if (scene === 'vehicle') {
    return <><MovingRoad speed={still ? 0 : 1.7} /><group key={id} dispose={null}><DriveIn still={still}><Vehicle kind={id} speed={still ? 0 : 16} scale={scaleOf(id)} /></DriveIn></group></>;
  }
  if (scene === 'route') return <Route status={id} still={still} />;
  if (scene === 'door') return <group dispose={null}><Forecourt kerb={1.9} reach={2.7} /><FrontDoor /></group>;
  if (scene === 'parcel') return <group dispose={null}><Forecourt kerb={9} reach={1.7} /><SetDown still={still}><Parcel open={id === 'open'} rotation={[0, 0.25, 0]} /></SetDown></group>;
  return <group key={id} dispose={null}><Forecourt ground={GROUND[id]} /><Outlet id={id} people />{PASSERS[id]?.map(([look, z, pace, start]) => <Walker key={look} look={look} z={z} pace={pace} start={start} />)}<LightPool at={[0, 0.012, 0.95]} size={[2.8, 1.5]} strength={0.5} /></group>;
}

/** A shop's opening picture stays in place while the page slides over it. Once it is covered, drawing stops. */
const onScroll = (changed) => {
  window.addEventListener('scroll', changed, { passive: true });
  return () => window.removeEventListener('scroll', changed);
};
const useCovered = (pinned) => useSyncExternalStore(onScroll, () => pinned && window.scrollY > window.innerHeight * 0.95);

const HAZE = { day: '#c6d9e6', night: '#1c2740' };

export default function Stage({ scene, id, night }) {
  const box = useRef(null);
  const visible = useInView(box, { margin: '80px' });
  const covered = useCovered(scene === 'hub');
  const still = useReducedMotion();
  const go = useGo();
  const setup = framing(scene, id);
  const small = window.innerWidth < 768;
  const town = scene === 'town';
  const [plain, setPlain] = useState(small); // Without the extra shading, for phones and slower computers.
  const [going, setGoing] = useState(null);
  const open = (service) => {
    if (going) return;
    if (still) { go(service.path); return; }
    setGoing(service.id);
    setTimeout(() => go(service.path), 720);
  };

  return (
    <div ref={box} className="h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, town ? (plain && !small ? 1 : 1.4) : small ? 1.5 : 1.75]}
        // Nothing is drawn while the scene is off screen, and only single frames for people who prefer less motion.
        frameloop={!visible || covered ? 'never' : still ? 'demand' : 'always'}
        camera={{ fov: setup.fov, near: 0.3, far: 160, position: setup.from }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMappingExposure: 0.95 }}
        style={{ touchAction: 'pan-y' }}
      >
        {town && <fog key={String(night)} attach="fog" args={[night ? HAZE.night : HAZE.day, 20, 58]} />}
        <Night.Provider value={night}>
          <Weather night={night} close={scene !== 'town'} size={setup.light} detail={small ? 1024 : town ? 4096 : 2048} />
          {town && !plain && !still && <Effects night={night} onSlow={() => setPlain(true)} />}
          {town ? <StreetRig still={still} going={going} /> : <Rig {...setup} sway={still ? 0 : setup.sway} drift={still ? 0 : setup.drift} orbit={still ? 0 : setup.orbit} />}
          <Subject scene={scene} id={id} still={still} large={small} night={night} onOpen={town ? open : undefined} />
        </Night.Provider>
      </Canvas>
    </div>
  );
}
