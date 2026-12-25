import { Component, Suspense, lazy, useEffect } from 'react';
import useAppStore from '../store/useAppStore';

// three.js is only downloaded by pages that show a model, after the text is already readable.
// One retry covers a connection that dropped for a moment.
const load = async () => {
  const [stage, { fontsReady }] = await Promise.all([import('./Stage'), import('./materials')]);
  await fontsReady(); // Shop signs are painted once, in the site's fonts.
  return stage;
};
const Stage = lazy(() => load().catch(() => new Promise((again) => setTimeout(again, 1500)).then(load)));

let supported;
const canDraw = () => {
  if (supported === undefined) {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      supported = Boolean(gl);
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      supported = false;
    }
  }
  return supported;
};

/** If the model cannot load or draw, the page simply goes on without it. */
class Quietly extends Component {
  state = { failed: false };
  componentDidCatch() {
    this.props.fallen?.();
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * A 3D model. It is decoration for assistive technology: everything it does is also
 * available as ordinary links and text next to it.
 */
export default function Scene({ scene = 'hub', id, className = '', fallback = null, fallen, sky }) {
  const dark = useAppStore((state) => state.theme === 'dark');
  const drawn = canDraw();
  useEffect(() => { if (!drawn) fallen?.(); }); // Lets the page take away what it shows while waiting.
  if (!drawn) return fallback;
  return (
    <Quietly fallback={fallback} fallen={fallen}>
      <div className={className} aria-hidden="true">
        <Suspense fallback={null}>
          <Stage scene={scene} id={id} sky={sky || (dark ? 'night' : 'day')} />
        </Suspense>
      </div>
    </Quietly>
  );
}
