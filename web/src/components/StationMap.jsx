import { CircleMarker, MapContainer, Popup, TileLayer, Tooltip } from "react-leaflet";
import { Link } from "react-router-dom";

import { SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { StatusBadge } from "./ui.jsx";

// Couleur = état (réservée), complétée par le libellé dans l'infobulle et la légende
function colorOf(s) {
  if (s.status === "offline") return "#dc3c3d";
  if (s.open_alerts > 0) return "#f18a59";
  if (s.status === "online") return "#0aac23";
  return "#666666";
}

export default function StationMap({ stations, height = 420 }) {
  const located = (stations ?? []).filter((s) => s.lat != null && s.lon != null);
  if (!located.length) return null;
  const center = [
    located.reduce((a, s) => a + s.lat, 0) / located.length,
    located.reduce((a, s) => a + s.lon, 0) / located.length,
  ];
  return (
    <div>
      <MapContainer center={center} zoom={14} style={{ height, borderRadius: 8 }} scrollWheelZoom>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        {located.map((s) => (
          <CircleMarker
            key={s.station_id}
            center={[s.lat, s.lon]}
            radius={10}
            pathOptions={{ color: "#ffffff", weight: 2, fillColor: colorOf(s), fillOpacity: 1 }}
          >
            <Tooltip>{s.station_id} — {s.station_name}</Tooltip>
            <Popup>
              <div className="space-y-1 text-sm">
                <p className="font-semibold">{s.station_id} — {s.station_name}</p>
                <p>{TYPE_LABEL[s.station_type]} · zone {s.zone} · {s.gateway_id}</p>
                <StatusBadge status={s.status} />
                <p>Scénario : {SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"}</p>
                <p>Alertes ouvertes : {s.open_alerts}</p>
                <Link to={`/stations/${s.station_id}`} className="text-series-1 underline">
                  Voir le détail
                </Link>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
      <ul className="mt-2 flex flex-wrap gap-4 text-xs text-ink-2" aria-label="Légende de la carte">
        {[
          ["#0aac23", "En ligne, sans alerte"],
          ["#f18a59", "Alerte ouverte"],
          ["#dc3c3d", "Hors ligne"],
          ["#666666", "État inconnu"],
        ].map(([c, l]) => (
          <li key={l} className="flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full" style={{ background: c }} />
            {l}
          </li>
        ))}
      </ul>
    </div>
  );
}
