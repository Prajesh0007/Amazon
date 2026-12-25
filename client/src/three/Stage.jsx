import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useGo } from '../components/Link';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useInView, useReducedMotion } from 'framer-motion';
import { EquirectangularReflectionMapping, MathUtils, Vector3 } from 'three';
import { MapControls } from 'three/addons/controls/MapControls.js';
import Effects, { Prepare } from './Effects';
import { Night } from './Model';
import { skyFor } from './kit';
import { makeSky, setNight } from './materials';
import { Outlet } from './outlets';
import { Walker } from './people';
import { FrontDoor, Parcel } from './props';
import { Route } from './route';
import { Forecourt, LightPool, MovingRoad } from './street';
import { LIMITS, Town, doorOf, heightAt } from './Town';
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

const START = { target: [1, 10.5, -14], eye: [9, 16.5, 47] };
const PHONE = { target: [2, 11, -14], eye: [5, 19, 62] };
const KEYS = { ArrowUp: 'north', w: 'north', ArrowDown: 'south', s: 'south', ArrowLeft: 'west', a: 'west', ArrowRight: 'east', d: 'east', q: 'left', e: 'right', '+': 'in', '=': 'in', '-': 'out' };

/**
 * Takes the visitor anywhere in the city. Dragging moves over the ground, the right button or two fingers turn,
 * the wheel or a pinch goes nearer. Keys and the buttons on the page do the same.
 */
function CityRig({ going, small }) {
  const { gl, camera, set } = useThree();
  const controls = useRef(null);
  const moves = useRef(new Set());
  const state = useRef({ intro: 0, near: 0, from: null });
  useEffect(() => {
    const { target, eye } = small ? PHONE : START;
    camera.position.set(...eye);
    camera.layers.enable(1);
    const map = new MapControls(camera, gl.domElement);
    map.target.set(...target);
    Object.assign(map, { enableDamping: true, dampingFactor: 0.07, minDistance: 2.6, maxDistance: 85, minPolarAngle: 0.12, maxPolarAngle: 1.52, zoomToCursor: true, rotateSpeed: 0.55, zoomSpeed: 0.9 });
    controls.current = map;
    set({ controls: map });
    const stopIntro = () => { state.current.intro = 1; };
    map.addEventListener('start', stopIntro);
    const press = (on) => (event) => {
      if (event.target.closest?.('input, textarea, select, dialog') || event.metaKey || event.ctrlKey) return;
      const move = KEYS[event.key];
      if (move) { moves.current[on ? 'add' : 'delete'](move); stopIntro(); if (on && event.key.startsWith('Arrow')) event.preventDefault(); }
    };
    const [down, up] = [press(true), press(false)];
    const told = ({ detail: { move, on } }) => {
      stopIntro();
      if (move !== 'home') moves.current[on ? 'add' : 'delete'](move);
      else if (on) { map.target.set(...target); camera.position.set(...eye); }
    };
    const let_go = () => moves.current.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', let_go);
    window.addEventListener('city-move', told);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', let_go);
      window.removeEventListener('city-move', told);
      set({ controls: null });
      map.dispose();
    };
  }, [camera, gl, set, small]);
  useFrame((_, step) => {
    const dt = Math.min(step, 0.05);
    const map = controls.current;
    const now = state.current;
    if (!map) return;
    if (going) {
      // Down to the door of the building that was chosen.
      now.from ??= { eye: camera.position.clone(), target: map.target.clone() };
      map.enabled = false;
      now.near = Math.min(1, now.near + dt / 0.95);
      const eased = now.near * now.near * (3 - 2 * now.near);
      const [eye, aim] = doorOf(going);
      camera.position.lerpVectors(now.from.eye, new Vector3(...eye), eased);
      map.target.lerpVectors(now.from.target, new Vector3(...aim), eased);
      camera.lookAt(map.target);
      return;
    }
    const eye = camera.position;
    const away = eye.distanceTo(map.target);
    if (now.intro < 1) {
      now.intro = Math.min(1, now.intro + dt / 6);
      eye.sub(map.target).applyAxisAngle(camera.up, dt * 0.05 * (1 - now.intro)).add(map.target); // A slow first turn, until someone takes over.
    }
    const pressed = (name) => (moves.current.has(name) ? 1 : 0);
    const [along, across, turn, zoom] = [pressed('north') - pressed('south'), pressed('east') - pressed('west'), pressed('right') - pressed('left'), pressed('out') - pressed('in')];
    if (along || across) {
      const ahead = new Vector3().subVectors(map.target, eye).setY(0).normalize();
      const step3 = ahead.clone().multiplyScalar(along).add(ahead.cross(camera.up).multiplyScalar(across)).multiplyScalar(dt * Math.max(3, away * 0.75));
      map.target.add(step3);
      eye.add(step3);
    }
    if (turn) eye.sub(map.target).applyAxisAngle(camera.up, -turn * dt * 1.2).add(map.target);
    if (zoom) eye.sub(map.target).multiplyScalar(MathUtils.clamp((away * (1 + zoom * dt * 1.3)), map.minDistance, map.maxDistance) / away).add(map.target);
    // Inside the city, and never through a wall or a roof.
    const kept = map.target.clone();
    kept.set(MathUtils.clamp(kept.x, -LIMITS.x, LIMITS.x), MathUtils.clamp(kept.y, 0, 14), MathUtils.clamp(kept.z, LIMITS.north, LIMITS.south));
    eye.add(kept.clone().sub(map.target));
    map.target.copy(kept);
    map.update();
    const floor = heightAt(eye.x, eye.z);
    if (eye.y < floor) { eye.y += (floor - eye.y) * (1 - Math.exp(-14 * dt)); camera.lookAt(map.target); }
  });
  return null;
}

/** The sun or the moon. Over the city its shadows follow the visitor, so they stay sharp everywhere. */
function Sun({ night, size, detail, follow }) {
  const light = useRef();
  const frames = useRef(0);
  const { controls, scene } = useThree();
  const drawn = useRef('');
  const [dx, dy, dz] = follow ? [-26, 30, 23] : [-7, 12, 9.5];
  useEffect(() => {
    const { target } = light.current;
    scene.add(target);
    return () => { scene.remove(target); };
  }, [scene]);
  useFrame(({ gl }) => {
    if (!follow || !controls) return;
    // Nothing that throws a shadow moves, so they are only drawn again after travelling a few steps.
    const [x, z] = [Math.round(controls.target.x / 6) * 6, Math.round(controls.target.z / 6) * 6];
    if (drawn.current === `${x},${z},${scene.children.length}` && frames.current > 90) return;
    frames.current += 1;
    drawn.current = `${x},${z},${scene.children.length}`;
    gl.shadowMap.autoUpdate = false;
    gl.shadowMap.needsUpdate = frames.current % 30 === 1 || frames.current > 90;
    light.current.position.set(x + dx, dy, z + dz);
    light.current.target.position.set(x, 0, z);
  });
  return (
    <directionalLight
      ref={light}
      position={[dx, dy, dz]}
      intensity={night ? (follow ? 0.45 : 1.1) : follow ? 4.6 : 3.1}
      color={night ? '#8fb0ea' : follow ? '#ffe9cc' : '#ffeed6'}
      castShadow
      shadow-mapSize={[detail, detail]}
      shadow-bias={-0.0003}
      shadow-normalBias={follow ? 0.03 : 0.012}
      shadow-radius={2.5}
      shadow-camera-left={-size}
      shadow-camera-right={size}
      shadow-camera-top={size}
      shadow-camera-bottom={-size}
      shadow-camera-far={follow ? 110 : 40}
    />
  );
}

/** Sky reflections, sun or moon, and the day or night state of every lamp and window. */
function Weather({ night, size, detail, close }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene, invalidate } = get();
    if (!close) {
      // Over the city a photographed sky does this, as soon as it has arrived.
      let gone = false;
      setNight(night);
      skyFor(night).then((sky) => {
        if (gone) return;
        sky.mapping = EquirectangularReflectionMapping;
        scene.environment = sky;
        scene.environmentIntensity = night ? 0.48 : 0.17;
      }, () => {});
      return () => { gone = true; };
    }
    const sky = makeSky(gl, night);
    scene.environment = sky.texture;
    scene.environmentIntensity = night ? 3 : 0.72;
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
      {!close && <hemisphereLight args={night ? ['#4a6aa8', '#94603c', 1.35] : ['#cfe3f5', '#c9b391', 0.75]} />}
      <Sun night={night} size={size} detail={detail} follow={!close} />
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
  town: { from: START.eye, light: 31, fov: 36 },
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

const HAZE = { day: '#d3dce0', night: '#6a6488' };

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
  const [ready, setReady] = useState(!town);
  const open = (service) => {
    if (going) return;
    if (still) { go(service.path); return; }
    setGoing(service.id);
    setTimeout(() => go(service.path), 900);
  };

  return (
    <div ref={box} className="h-full w-full">
      <Canvas
        shadows="percentage"
        dpr={[1, town ? (plain && !small ? 1 : 1.4) : small ? 1.5 : 1.75]}
        // Nothing is drawn while the scene is off screen, and only single frames for people who prefer less motion.
        frameloop={!ready || !visible || covered ? 'never' : still && !town ? 'demand' : 'always'}
        camera={{ fov: setup.fov, near: scene === 'town' ? 0.15 : 0.3, far: 420, position: setup.from }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMappingExposure: 0.95 }}
        style={{ touchAction: town ? 'none' : 'pan-y' }}
      >
        {town && <fog key={String(night)} attach="fog" args={[night ? HAZE.night : HAZE.day, 60, 250]} />}
        <Night.Provider value={night}>
          <Weather night={night} close={scene !== 'town'} size={setup.light} detail={small ? 1024 : town ? 4096 : 2048} />
          <Suspense fallback={null}>
            {town && !plain && !still && <Effects night={night} onSlow={() => setPlain(true)} />}
            {town && <Prepare wait={skyFor(night)} onReady={() => { setReady(true); window.dispatchEvent(new Event('city-ready')); }} />}
            {town ? <CityRig going={going} small={small} /> : <Rig {...setup} sway={still ? 0 : setup.sway} drift={still ? 0 : setup.drift} orbit={still ? 0 : setup.orbit} />}
            <Subject scene={scene} id={id} still={still} large={small} night={night} onOpen={town ? open : undefined} />
          </Suspense>
        </Night.Provider>
      </Canvas>
    </div>
  );
}
