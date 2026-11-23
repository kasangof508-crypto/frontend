import { MapContainer, TileLayer, Polygon, CircleMarker, Tooltip } from 'react-leaflet';

/** Zones (geofences), on-shift workers and machinery. Circle markers avoid Leaflet's icon-asset issues with bundlers. */
export default function MapView({ zones = [], workers = [], machines = [], height = 380 }) {
  const pts = [...zones.flatMap((z) => z.boundary), ...workers.map((w) => [w.latitude, w.longitude]), ...machines.filter((m) => m.latitude).map((m) => [m.latitude, m.longitude])];
  const center = pts.length ? [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length] : [-1.2, 36.8];
  const zoneColor = (z) => ({
    'Bull Pen': '#b3261e',
    'Dairy Pen': '#6b4f2a',
    'Goat Pen': '#7b5aa6',
    'Sheep Pen': '#c27c0e',
  }[z.zone_name] ?? (z.zone_type === 'field' ? '#3f8f4f' : z.zone_type === 'pen' ? '#6b4f2a' : '#2f6fa8'));
  return (
    <div className="map" style={{ height }}>
      <MapContainer center={center} zoom={16} style={{ height: '100%' }} scrollWheelZoom>
        <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {zones.map((z) => (
          <Polygon key={z.zone_id} positions={z.boundary} pathOptions={{ color: zoneColor(z), weight: z.zone_type === 'pen' ? 3 : 2, fillOpacity: z.zone_type === 'pen' ? 0.18 : 0.1 }}>
            <Tooltip sticky>{z.zone_name} ({z.zone_type})</Tooltip>
          </Polygon>
        ))}
        {workers.map((w) => (
          <CircleMarker key={w.user_id} center={[w.latitude, w.longitude]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: '#1f5a2d', fillOpacity: 1 }}>
            <Tooltip>{w.full_name}<br />worker</Tooltip>
          </CircleMarker>
        ))}
        {machines.filter((m) => m.latitude).map((m) => (
          <CircleMarker key={m.machine_id} center={[m.latitude, m.longitude]} radius={8} pathOptions={{ color: '#fff', weight: 2, fillColor: m.ignition_on ? '#c27c0e' : '#888', fillOpacity: 1 }}>
            <Tooltip>{m.name}<br />{m.ignition_on ? 'engine on' : 'engine off'} - fuel {m.fuel_level_pct ?? '?'}%</Tooltip>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
