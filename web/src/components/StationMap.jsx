import L from "leaflet";
import { MapContainer, Marker, Popup, TileLayer, Tooltip } from "react-leaflet";
import { Link } from "react-router-dom";

import { SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { C, StatusBadge } from "./ui.jsx";

export function stateOf(s) {
  if (s.status === "offline") return { color: C.critical, label: "Hors ligne", pulse: false };
  if (s.open_alerts > 0) return { color: C.serious, label: "Alerte ouverte", pulse: true };
  if (s.status === "online") return { color: C.good, label: "En ligne", pulse: false };
  return { color: C.ink2, label: "État inconnu", pulse: false };
}

const SHAPE = { quality: "◆", leak: "▲", level: "■" };

function icon(s) {
  const st = stateOf(s);
  return L.divIcon({
    className: "",
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `<div class="marker-pulse">
      ${st.pulse ? `<span class="ring" style="background:${st.color}"></span>` : ""}
      <span class="dot" style="background:${st.color};box-shadow:0 0 12px ${st.color}"></span>
    </div>`,
  });
}

export default function StationMap({ stations, height = 420, onSelect }) {
  const located = (stations ?? []).filter((s) => s.lat != null && s.lon != null);
  if (!located.length) return null;
  const center = [
    located.reduce((a, s) => a + s.lat, 0) / located.length,
    located.reduce((a, s) => a + s.lon, 0) / located.length,
  ];
  return (
    <div className="relative overflow-hidden rounded-xl">
      <MapContainer center={center} zoom={14} style={{ height }} scrollWheelZoom zoomControl>
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          className="soft-tiles"
        />
        {located.map((s) => (
          <Marker key={s.station_id} position={[s.lat, s.lon]} icon={icon(s)}
            eventHandlers={onSelect ? { click: () => onSelect(s) } : undefined}>
            <Tooltip direction="top" offset={[0, -10]}>
              {SHAPE[s.station_type]} {s.station_id} · {stateOf(s).label}
            </Tooltip>
            {!onSelect && (
              <Popup>
                <div className="space-y-1.5 text-sm">
                  <p className="font-semibold">{s.station_id} — {s.station_name}</p>
                  <p className="text-xs opacity-70">{TYPE_LABEL[s.station_type]} · zone {s.zone} · {s.gateway_id}</p>
                  <StatusBadge status={s.status} />
                  <p className="text-xs">Scénario : {SCENARIO_LABEL[s.scenario] ?? s.scenario ?? "—"} · alertes : {s.open_alerts}</p>
                  <Link to={`/stations/${s.station_id}`} style={{ color: "#1b7fcc" }}>Ouvrir la station →</Link>
                </div>
              </Popup>
            )}
          </Marker>
        ))}
      </MapContainer>
      <ul className="glass absolute bottom-3 left-3 z-[500] space-y-1 rounded-xl px-3 py-2 text-[11px] text-ink-2"
        aria-label="Légende de la carte">
        {[[C.good, "En ligne"], [C.serious, "Alerte ouverte (pulsation)"], [C.critical, "Hors ligne"], [C.ink2, "Inconnu"]].map(([c, l]) => (
          <li key={l} className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: c, boxShadow: `0 0 8px ${c}` }} />{l}
          </li>
        ))}
      </ul>
    </div>
  );
}
