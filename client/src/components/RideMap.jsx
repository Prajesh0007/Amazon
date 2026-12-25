import { useEffect } from 'react';
import { MapContainer, Marker, Polyline, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = (letter, kind) => L.divIcon({ className: '', html: `<div class="map-pin ${kind}"><span>${letter}</span></div>`, iconSize: [34, 34], iconAnchor: [17, 41] });
const PINS = { pickup: pin('A', ''), drop: pin('B', 'drop') };
// It glides from one place to the next instead of jumping.
const CAR = L.divIcon({ className: 'map-glide', html: '<div class="map-car"></div>', iconSize: [22, 22], iconAnchor: [11, 11] });
const WAITING = L.divIcon({ className: '', html: '<div class="map-car waiting"></div>', iconSize: [16, 16], iconAnchor: [8, 8] });

function Frame({ pickup, drop, stops, car }) {
  const map = useMap();
  const key = `${pickup?.lat},${pickup?.lng},${drop?.lat},${drop?.lng},${stops.map((stop) => stop.lat)},${Boolean(car)}`;
  useEffect(() => {
    const points = [pickup, ...stops, drop, car].filter(Boolean).map(({ lat, lng }) => [lat, lng]);
    if (points.length > 1) map.fitBounds(points, { padding: [56, 56], maxZoom: 14, animate: false });
    else if (points.length === 1) map.setView(points[0], 13, { animate: false }); // Leaflet drops a new view that arrives during an animation.
    // Only when a place changes, so moving the map by hand is never undone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function Taps({ onPick }) {
  useMapEvents({ click: ({ latlng }) => onPick?.({ lat: Number(latlng.lat.toFixed(5)), lng: Number(latlng.lng.toFixed(5)) }) });
  return null;
}

export default function RideMap({ pickup, drop, stops = [], car, carName = 'Your captain', others = [], words = ['Pickup', 'Drop-off'], onPick }) {
  return (
    <MapContainer center={[19.05, 72.86]} zoom={11} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {pickup && drop && <Polyline positions={[pickup, ...stops, drop].map(({ lat, lng }) => [lat, lng])} pathOptions={{ color: '#1f6fb5', weight: 5, dashArray: '2 11', lineCap: 'round' }} />}
      {pickup && <Marker position={[pickup.lat, pickup.lng]} icon={PINS.pickup} alt={`${words[0]}: ${pickup.address}`} />}
      {drop && <Marker position={[drop.lat, drop.lng]} icon={PINS.drop} alt={`${words[1]}: ${drop.address}`} />}
      {stops.map((stop, i) => <Marker key={i} position={[stop.lat, stop.lng]} icon={pin(i + 1, 'stop')} alt={`Stop: ${stop.address}`} />)}
      {others.map((other, i) => <Marker key={i} position={[other.lat, other.lng]} icon={WAITING} alt="A captain nearby" interactive={false} />)}
      {car && <Marker position={[car.lat, car.lng]} icon={CAR} alt={carName} zIndexOffset={500} />}
      <Frame pickup={pickup} drop={drop} stops={stops} car={car} />
      <Taps onPick={onPick} />
    </MapContainer>
  );
}
