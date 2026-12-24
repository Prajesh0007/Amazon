import { useEffect } from 'react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { inr } from '../lib/format';
import { useGo } from './Link';

const tag = (text) => L.divIcon({ className: '', html: `<span class="map-price">${text}</span>`, iconSize: [76, 30], iconAnchor: [38, 15] });

function Fit({ spots }) {
  const map = useMap();
  const key = spots.map(({ at }) => `${at.lat},${at.lng}`).join();
  useEffect(() => {
    if (spots.length) map.fitBounds(spots.map(({ at }) => [at.lat, at.lng]), { padding: [60, 60], maxZoom: 11, animate: false });
    // Only when the places change, so moving the map by hand is never undone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

function Taps({ onPick }) {
  useMapEvents({ click: ({ latlng }) => onPick?.({ lat: Number(latlng.lat.toFixed(4)), lng: Number(latlng.lng.toFixed(4)) }) });
  return null;
}

/** Stays at about where they are, each with its price. With onPick, a host sets their own place. */
export default function StayMap({ stays, query, onPick }) {
  const go = useGo();
  const spots = stays.filter(({ at }) => at);
  return (
    <MapContainer center={[20.6, 78.9]} zoom={4} scrollWheelZoom={false} className="h-full w-full">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {spots.map((stay) => <Marker key={stay._id || 'mine'} position={[stay.at.lat, stay.at.lng]} icon={tag(inr(stay.price))} title={stay.name} alt={stay.name} eventHandlers={onPick ? undefined : { click: () => go(`/product/${stay._id}?${query}`) }} />)}
      <Fit spots={spots} />
      <Taps onPick={onPick} />
    </MapContainer>
  );
}
