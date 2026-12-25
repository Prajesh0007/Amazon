import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { LIMITS, doorOf, heightAt } from './Town';

const START = { eye: [9, 16.5, 47], aim: [1, 14.8, -14] };
const PHONE = { eye: [5, 19, 62], aim: [2, 16.5, -14] };
const KEYS = {
  ArrowUp: 'north', w: 'north', ArrowDown: 'south', s: 'south', ArrowLeft: 'west', a: 'west', ArrowRight: 'east', d: 'east',
  q: 'left', e: 'right', t: 'tiltup', g: 'tiltdown', r: 'higher', f: 'lower', PageUp: 'higher', PageDown: 'lower', '+': 'in', '=': 'in', '-': 'out',
};
const REACH = 150; // The furthest ground a drag can take hold of.
const UP = new Vector3(0, 1, 0);

const yawOf = ([ex, , ez], [ax, , az]) => Math.atan2(ex - ax, ez - az);
const pitchOf = ([ex, ey, ez], [ax, ay, az]) => Math.atan2(ay - ey, Math.hypot(ax - ex, az - ez));

/**
 * A camera that can go anywhere and look at anything, like a drone. It goes the way you drag, by as much ground as the
 * pointer crossed, or looks that way when "look around" is on. The right button and two fingers always turn it. Scrolling
 * travels the way it scrolls, and a pinch flies towards whatever is under it. `goal` is where it should be, and the camera glides after it.
 */
export default function FlyRig({ going, small }) {
  const { gl, camera, set } = useThree();
  const start = small ? PHONE : START;
  const moves = useRef(new Set());
  const goal = useRef(null);
  const flight = useRef({ part: 0, from: null });
  const focus = useRef(new Vector3());

  useEffect(() => {
    const home = () => ({ at: new Vector3(...start.eye), yaw: yawOf(start.eye, start.aim), pitch: pitchOf(start.eye, start.aim), pace: 1.7 });
    goal.current = home();
    camera.layers.enable(1);
    camera.rotation.reorder('YXZ');
    camera.position.set(start.eye[0] + 6, start.eye[1] + 12, start.eye[2] + 26);
    camera.rotation.set(goal.current.pitch, goal.current.yaw, 0);
    set({ controls: { target: focus.current } }); // The sun keeps its shadows round this point.

    const box = gl.domElement;
    const ghost = new PerspectiveCamera();
    ghost.rotation.order = 'YXZ';
    const fingers = new Map();
    let mode = 'travel';
    let turning = false;
    let gap = 0;
    /** The direction from the camera, as it is going to be, through a point of the screen. */
    const ray = (x, y) => {
      const { at, yaw, pitch } = goal.current;
      const area = box.getBoundingClientRect();
      ghost.fov = camera.fov;
      ghost.aspect = camera.aspect;
      ghost.updateProjectionMatrix();
      ghost.position.copy(at);
      ghost.rotation.set(pitch, yaw, 0);
      ghost.updateMatrixWorld();
      return new Vector3(((x - area.left) / area.width) * 2 - 1, 1 - ((y - area.top) / area.height) * 2, 0.5).unproject(ghost).sub(at).normalize();
    };
    /** The ground under a point of the screen, or nothing if that is sky or too far away. */
    const ground = (x, y) => {
      const way = ray(x, y);
      const far = -goal.current.at.y / way.y;
      return way.y < -0.01 && far < REACH ? way.multiplyScalar(far).add(goal.current.at) : null;
    };
    const look = (dx, dy) => {
      const step = MathUtils.degToRad(camera.fov) / box.clientHeight;
      goal.current.yaw -= dx * step * 1.25;
      goal.current.pitch = MathUtils.clamp(goal.current.pitch - dy * step * 1.25, -1.5, 1.4);
    };
    const fly = (x, y, share) => {
      const way = ray(x, y);
      const far = way.y < -0.01 ? Math.min(90, -goal.current.at.y / way.y) : 40;
      go(goal.current, way.multiplyScalar(Math.sign(share) * Math.max(0.5, far * Math.abs(share))));
    };
    const middle = () => { const all = [...fingers.values()]; return [all.reduce((sum, [x]) => sum + x, 0) / all.length, all.reduce((sum, [, y]) => sum + y, 0) / all.length]; };
    const spread = () => { const [a, b] = [...fingers.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };

    const down = (event) => {
      fingers.set(event.pointerId, [event.clientX, event.clientY]);
      goal.current.pace = 9;
      turning = event.button > 0 || event.shiftKey || event.ctrlKey;
      if (fingers.size === 2) gap = spread();
    };
    const move = (event) => {
      const last = fingers.get(event.pointerId);
      if (!last || flight.current.from) return;
      const [x, y] = [event.clientX, event.clientY];
      if (fingers.size > 1) {
        const [mx, my] = middle();
        fingers.set(event.pointerId, [x, y]);
        const [nx, ny] = middle();
        look(nx - mx, ny - my);
        const now = spread();
        if (gap && now) fly(nx, ny, MathUtils.clamp(1 - gap / now, -0.35, 0.35));
        gap = now;
        return;
      }
      fingers.set(event.pointerId, [x, y]);
      const [held, there] = turning || mode === 'look' ? [] : [ground(...last), ground(x, y)];
      if (held && there) go(goal.current, there.sub(held).clampLength(0, Math.max(1.5, goal.current.at.y * 0.4)));
      else look(x - last[0], y - last[1]); // There is no ground to cross in the sky, so it turns instead.
    };
    const up = (event) => { fingers.delete(event.pointerId); gap = 0; };
    const wheel = (event) => {
      event.preventDefault();
      if (flight.current.from) return;
      goal.current.pace = 7;
      const [right, back] = [event.deltaX, event.deltaY].map((delta) => MathUtils.clamp(delta * (event.deltaMode ? 0.03 : 0.0011), -0.4, 0.4));
      if (event.ctrlKey) { fly(event.clientX, event.clientY, MathUtils.clamp(-event.deltaY * 0.01, -0.4, 0.4)); return; } // A pinch on a touchpad arrives like this.
      // The city moves like a page: scrolling up goes on, down comes back, and sideways goes sideways.
      const { yaw, at } = goal.current;
      const far = Math.max(6, at.y * 1.6);
      go(goal.current, new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).multiplyScalar(-back * far).add(new Vector3(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(right * far)));
    };
    const menu = (event) => event.preventDefault();
    const press = (on) => (event) => {
      if (event.target.closest?.('input, textarea, select, dialog') || event.metaKey || event.ctrlKey) return;
      const name = KEYS[event.key] || KEYS[event.key.toLowerCase()];
      if (!name) return;
      moves.current[on ? 'add' : 'delete'](name);
      if (on && /Arrow|Page/.test(event.key)) event.preventDefault();
    };
    const [keydown, keyup] = [press(true), press(false)];
    const told = ({ detail: { move: name, on } }) => {
      if (name === 'home') { if (on) goal.current = { ...home(), pace: 2.6 }; } else if (name === 'mode') mode = on;
      else moves.current[on ? 'add' : 'delete'](name);
    };
    const release = () => { moves.current.clear(); fingers.clear(); };
    const heard = [[box, 'pointerdown', down], [window, 'pointermove', move], [window, 'pointerup', up], [window, 'pointercancel', up], [box, 'contextmenu', menu], [window, 'keydown', keydown], [window, 'keyup', keyup], [window, 'blur', release], [window, 'city-move', told]];
    heard.forEach(([from, name, act]) => from.addEventListener(name, act));
    box.addEventListener('wheel', wheel, { passive: false });
    return () => {
      heard.forEach(([from, name, act]) => from.removeEventListener(name, act));
      box.removeEventListener('wheel', wheel);
      set({ controls: null });
    };
  }, [camera, gl, set, start]);

  useFrame((state, step) => {
    const dt = Math.min(step, 0.05);
    const { camera: eye } = state;
    const now = goal.current;
    if (!now) return;
    if (going) {
      // Down to the door of the building that was chosen.
      const trip = flight.current;
      if (!trip.from) {
        const [at, aim] = doorOf(going);
        const view = new PerspectiveCamera();
        view.position.set(...at);
        view.lookAt(...aim);
        Object.assign(trip, { from: eye.position.clone(), turn: eye.quaternion.clone(), to: view.position.clone(), face: new Quaternion().copy(view.quaternion) });
      }
      trip.part = Math.min(1, trip.part + dt / 0.95);
      const eased = trip.part * trip.part * (3 - 2 * trip.part);
      eye.position.lerpVectors(trip.from, trip.to, eased);
      eye.quaternion.slerpQuaternions(trip.turn, trip.face, eased);
      return;
    }
    const held = (name) => (moves.current.has(name) ? 1 : 0);
    const [along, across, rise, turn, tilt, near] = [held('north') - held('south'), held('east') - held('west'), held('higher') - held('lower'), held('left') - held('right'), held('tiltup') - held('tiltdown'), held('in') - held('out')];
    if (along || across || rise || turn || tilt || near) {
      now.pace = 9;
      const speed = dt * Math.max(3.2, now.at.y * 1.15);
      const ahead = new Vector3(-Math.sin(now.yaw), 0, -Math.cos(now.yaw));
      const side = ahead.clone().cross(UP);
      const facing = ahead.clone().multiplyScalar(Math.cos(now.pitch)).addScaledVector(UP, Math.sin(now.pitch));
      go(now, ahead.multiplyScalar(along * speed).addScaledVector(side, across * speed).addScaledVector(facing, near * speed * 1.4).addScaledVector(UP, rise * speed * 0.8));
      now.yaw += turn * dt * 1.15;
      now.pitch = MathUtils.clamp(now.pitch + tilt * dt * 0.95, -1.5, 1.4);
    }
    const k = 1 - Math.exp(-now.pace * dt);
    eye.position.lerp(now.at, k);
    eye.rotation.set(eye.rotation.x + (now.pitch - eye.rotation.x) * k, eye.rotation.y + (now.yaw - eye.rotation.y) * k, 0);
    // From above it sees like a long lens. Down in the street it opens up, like an eye does.
    const wide = MathUtils.lerp(56, 36, MathUtils.smoothstep(eye.position.y, 1, 15));
    if (Math.abs(eye.fov - wide) > 0.05) {
      eye.fov = wide;
      eye.updateProjectionMatrix();
    }
    const ahead = Math.min(26, eye.position.y * 1.6);
    focus.current.set(eye.position.x - Math.sin(eye.rotation.y) * ahead, 0, eye.position.z - Math.cos(eye.rotation.y) * ahead);
  });
  return null;
}

/** Moves the camera, but not out of the world, and not through a wall: it slides along it. */
function go(goal, step) {
  const { at } = goal;
  const y = MathUtils.clamp(at.y + step.y, 0.34, LIMITS.high);
  const x = MathUtils.clamp(at.x + step.x, -LIMITS.x, LIMITS.x);
  const z = MathUtils.clamp(at.z + step.z, LIMITS.north, LIMITS.south);
  const free = (px, pz) => heightAt(px, pz) <= Math.max(y, 0.34);
  if (free(x, z)) at.set(x, y, z);
  else if (free(x, at.z)) at.set(x, y, at.z);
  else if (free(at.x, z)) at.set(at.x, y, z);
  else at.y = Math.max(y, heightAt(at.x, at.z));
}
