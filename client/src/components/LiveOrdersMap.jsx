import { useEffect } from 'react';
import { MapContainer, Marker, Polygon, TileLayer, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { serviceById } from '../lib/services';

const ME = L.divIcon({ className: 'map-glide', html: '<div class="map-car"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
const dot = (count) => L.divIcon({ className: '', html: `<div class="map-pin drop"><span>${count}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 41] });

function Frame({ points }) {
  const map = useMap();
  const key = points.map(([lat, lng]) => `${lat.toFixed(2)},${lng.toFixed(2)}`).join();
  useEffect(() => {
    if (points.length > 1) map.fitBounds(points, { padding: [44, 44], maxZoom: 14, animate: false });
    else if (points.length) map.setView(points[0], 13, { animate: false });
    // Only when something moved to another part of town, so moving the map by hand is not undone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** Live orders round this partner. Each hexagon is a piece of the town: the darker it is, the more orders start there. */
export default function LiveOrdersMap({ here, tickets }) {
  const cells = new Map();
  tickets.filter((ticket) => ticket.hex).forEach(({ cell, hex, at, service }) => { const old = cells.get(cell) || { hex, at, services: [] }; cells.set(cell, { ...old, services: [...old.services, service] }); });
  const busy = [...cells.entries()];
  if (!here && !busy.length) return null;
  return (
    <div className="block-card mb-5 h-80 overflow-hidden sm:h-96" role="group" aria-label="Map of live orders near you">
      <MapContainer center={here ? [here.lat, here.lng] : [19.05, 72.86]} zoom={13} scrollWheelZoom={false} className="h-full w-full">
        <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {here?.hex && <Polygon positions={here.hex} interactive={false} pathOptions={{ color: '#1f6fb5', weight: 2, fillOpacity: 0.08 }} />}
        {busy.map(([cell, { hex, at, services }]) => <Polygon key={cell} positions={hex} interactive={false} pathOptions={{ color: '#a03c2c', weight: 1.5, fillColor: '#d9502f', fillOpacity: Math.min(0.6, 0.18 + services.length * 0.12) }}>{at && <Marker position={[at.lat, at.lng]} icon={dot(services.length)} alt={[...new Set(services)].map((id) => serviceById(id).name).join(', ')} interactive={false} />}</Polygon>)}
        {here && <Marker position={[here.lat, here.lng]} icon={ME} alt="You" zIndexOffset={500} />}
        <Frame points={[...(here ? [[here.lat, here.lng]] : []), ...busy.map(([, { hex }]) => hex[0])]} />
      </MapContainer>
    </div>
  );
}
