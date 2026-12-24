import { useState } from "react";
import { Link } from "react-router-dom";

import StationMap from "../components/StationMap.jsx";
import { Card, ErrorBox, Loading, PageHeader, Select, StatusBadge, Table } from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, fmtNum, SCENARIO_LABEL, TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

export default function Stations() {
  const { data, error, loading } = usePoll(api.stations);
  const [type, setType] = useState("");
  const [zone, setZone] = useState("");
  const zones = [...new Set((data ?? []).map((s) => s.zone))];
  const rows = (data ?? []).filter((s) => (!type || s.station_type === type) && (!zone || s.zone === zone));

  return (
    <>
      <PageHeader title="Stations IoT" subtitle="Réseau simulé (Python) + ESP32 simulé (Wokwi)">
        <Select
          label="Type"
          value={type}
          onChange={setType}
          options={[{ value: "", label: "Tous" }, ...Object.entries(TYPE_LABEL).map(([v, l]) => ({ value: v, label: l }))]}
        />
        <Select
          label="Zone"
          value={zone}
          onChange={setZone}
          options={[{ value: "", label: "Toutes" }, ...zones.map((z) => ({ value: z, label: z }))]}
        />
      </PageHeader>
      <ErrorBox error={error} />
      {loading && !data ? <Loading /> : (
        <>
          <Card title="Carte"><StationMap stations={rows} /></Card>
          <Card title={`Stations (${rows.length})`} className="mt-6">
            <Table
              rowKey={(r) => r.station_id}
              rows={rows}
              columns={[
                {
                  key: "id", label: "Station",
                  render: (r) => (
                    <Link to={`/stations/${r.station_id}`} className="text-series-1 underline">
                      {r.station_id} — {r.station_name}
                    </Link>
                  ),
                },
                { key: "type", label: "Type", render: (r) => TYPE_LABEL[r.station_type] },
                { key: "zone", label: "Zone / passerelle", render: (r) => `${r.zone} · ${r.gateway_id}` },
                { key: "source", label: "Source", render: (r) => (r.source === "python" ? "Python" : "ESP32 Wokwi") },
                { key: "status", label: "État", render: (r) => <StatusBadge status={r.status} /> },
                { key: "scenario", label: "Scénario", render: (r) => SCENARIO_LABEL[r.scenario] ?? r.scenario ?? "—" },
                { key: "battery", label: "Batterie (%)", right: true, render: (r) => fmtNum(r.battery_pct, 0) },
                { key: "rssi", label: "RSSI (dBm)", right: true, render: (r) => fmtNum(r.rssi_dbm, 0) },
                { key: "alerts", label: "Alertes", right: true, render: (r) => r.open_alerts },
                { key: "seen", label: "Dernier message", render: (r) => ago(r.last_seen) },
              ]}
            />
          </Card>
        </>
      )}
    </>
  );
}
