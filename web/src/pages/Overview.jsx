import { Activity, Bell, Brain, Radio } from "lucide-react";
import { Link } from "react-router-dom";

import StationMap from "../components/StationMap.jsx";
import {
  Card, CategoryTag, Disclaimer, ErrorBox, Loading, PageHeader, SEVERITY, SeverityBadge, StatCard,
  Table,
} from "../components/ui.jsx";
import { api } from "../lib/api.js";
import { ago, CATEGORY_LABEL, fmtNum, fmtPct } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";

export default function Overview() {
  const summary = usePoll(api.summary);
  const stations = usePoll(api.stations);
  const alerts = usePoll(() => api.alerts({ status: "open", limit: 6 }));
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="Vue d'ensemble"
        subtitle={s ? `Dernière mesure ${ago(s.latest_measurement_at)} · actualisation toutes les 5 s` : ""}
      />
      <ErrorBox error={summary.error} />
      {summary.loading && !s ? <Loading /> : s && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Stations en ligne"
              icon={Radio}
              value={`${s.stations_online} / ${s.stations_total}`}
              hint={`${s.stations_offline} hors ligne · ${s.gateways_total} passerelles`}
            />
            <StatCard label="Mesures (1 h)" icon={Activity} value={fmtNum(s.measurements_last_hour, 0)} />
            <StatCard
              label="Alertes ouvertes"
              icon={Bell}
              value={s.open_alerts}
              hint={Object.entries(s.open_alerts_by_severity)
                .map(([k, v]) => `${SEVERITY[k]?.label ?? k} ${v}`).join(" · ") || "aucune"}
            />
            <StatCard
              label="Potabilité moyenne estimée (1 h)"
              icon={Brain}
              value={fmtPct(s.avg_potability_last_hour)}
              hint={`Taux d'anomalies : ${fmtPct(s.anomaly_rate_last_hour, 1)}`}
            />
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card title="Carte des stations" className="lg:col-span-2">
              {stations.data ? <StationMap stations={stations.data} height={360} /> : <Loading />}
            </Card>
            <Card title="Alertes ouvertes par catégorie">
              <Table
                rowKey={(r) => r[0]}
                rows={Object.entries(s.open_alerts_by_category)}
                empty="Aucune alerte ouverte."
                columns={[
                  { key: "c", label: "Catégorie", render: (r) => CATEGORY_LABEL[r[0]] ?? r[0] },
                  { key: "n", label: "Nombre", right: true, render: (r) => r[1] },
                ]}
              />
            </Card>
          </div>

          <Card
            title="Dernières alertes ouvertes"
            className="mt-6"
            action={<Link to="/alerts" className="text-sm text-series-1 underline">Toutes les alertes</Link>}
          >
            <Table
              rowKey={(r) => r.id}
              rows={alerts.data}
              empty="Aucune alerte ouverte."
              columns={[
                { key: "severity", label: "Gravité", render: (r) => <SeverityBadge severity={r.severity} /> },
                { key: "title", label: "Alerte" },
                { key: "category", label: "Catégorie", render: (r) => <CategoryTag category={r.category} /> },
                { key: "station", label: "Station", render: (r) => `${r.station_id} · ${r.zone}` },
                { key: "last_seen", label: "Dernière occurrence", render: (r) => ago(r.last_seen) },
              ]}
            />
          </Card>
          <div className="mt-6"><Disclaimer text={s.disclaimer} /></div>
        </>
      )}
    </>
  );
}
