import { Button } from '../components/ui';
import { useTitle } from '../lib/hooks';
import Scene from '../three/Scene';

export default function NotFound() {
  useTitle('Page not found');
  return (
    <div data-hue="Ride" className="wrap grid items-center gap-6 py-10 md:grid-cols-2">
      <div>
        <h1 className="text-5xl sm:text-6xl">This road ends here</h1>
        <p className="prose-width mb-6 mt-3 text-lg">There is no page at this address. It may have moved, or the link may be mistyped.</p>
        <div className="flex flex-wrap gap-3"><Button variant="primary" to="/">Go to the town</Button><Button to="/search">Search everything</Button></div>
      </div>
      <Scene scene="vehicle" id="Auto" className="h-64 md:h-96" />
    </div>
  );
}
