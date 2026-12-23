import { Component, Suspense, lazy } from 'react';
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
export default function Scene({ scene = 'hub', id, className = '', fallback = null }) {
  const night = useAppStore((state) => state.theme === 'dark');
  if (!canDraw()) return fallback;
  return (
    <Quietly fallback={fallback}>
      <div className={className} aria-hidden="true">
        <Suspense fallback={null}>
          <Stage scene={scene} id={id} night={night} />
        </Suspense>
      </div>
    </Quietly>
  );
}
