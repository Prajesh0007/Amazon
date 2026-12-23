import { useEffect } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = (letter, kind) => L.divIcon({ className: '', html: `<div class="map-pin ${kind}"><span>${letter}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 41] });
const PINS = { pickup: pin('A', ''), drop: pin('B', 'drop') };

function Frame({ pickup, drop }) {
  const map = useMap();
  const key = `${pickup?.lat},${pickup?.lng},${drop?.lat},${drop?.lng}`;
  useEffect(() => {
    const points = [pickup, drop].filter(Boolean).map(({ lat, lng }) => [lat, lng]);
    if (points.length === 2) map.fitBounds(points, { padding: [56, 56], maxZoom: 14 });
    else if (points.length === 1) map.setView(points[0], 13);
    // Only when a place changes, so moving the map by hand is never undone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function Taps({ onPick }) {
  useMapEvents({ click: ({ latlng }) => onPick?.({ lat: Number(latlng.lat.toFixed(5)), lng: Number(latlng.lng.toFixed(5)) }) });
  return null;
}

export default function RideMap({ pickup, drop, onPick }) {
  return (
    <MapContainer center={[19.05, 72.86]} zoom={11} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {pickup && drop && <Polyline positions={[[pickup.lat, pickup.lng], [drop.lat, drop.lng]]} pathOptions={{ color: '#1f6fb5', weight: 5, dashArray: '2 11', lineCap: 'round' }} />}
      {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={PINS.pickup} alt={`Pickup: ${pickup.address}`} />}
      {drop && <Marker position={[drop.lat, drop.lng]} icon={PINS.drop} alt={`Drop-off: ${drop.address}`} />}
      <Frame pickup={pickup} drop={drop} />
      <Taps onPick={onPick} />
    </MapContainer>
  );
}
