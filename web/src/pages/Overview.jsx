import { Activity, ArrowUpRight, Bell, Brain, Gauge as GaugeIcon, Radio, Workflow } from "lucide-react";
import { Link } from "react-router-dom";

import StationMap from "../components/StationMap.jsx";
import {
  C, CategoryTag, CountUp, Disclaimer, ErrorBox, Kpi, Loading, Panel, SEVERITY, SeverityBadge,
} from "../components/ui.jsx";
import { PipelineFlow, Ring, Splash, Tank, WaveBand } from "../components/viz.jsx";
import { api } from "../lib/api.js";
import { ago, CATEGORY_LABEL } from "../lib/format.js";
import { useLatest } from "../lib/hooks.js";
import { usePoll } from "../lib/usePoll.js";

function AlertFeed({ alerts }) {
  if (!alerts?.length) {
    return <p className="py-8 text-center text-sm text-ink-3">Aucune alerte ouverte — réseau nominal.</p>;
  }
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[7px] before:top-2 before:w-px before:bg-mist-2">
      {alerts.map((a) => {
        const s = SEVERITY[a.severity];
        return (
          <li key={a.id} className="relative pl-7">
            <span className="absolute left-0 top-1 h-[15px] w-[15px] rounded-full border-2 border-white"
              style={{ background: s.color, boxShadow: `0 0 10px ${s.color}` }} />
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={a.severity} />
              <span className="text-xs text-ink-3">{ago(a.last_seen)}</span>
            </div>
            <p className="mt-1 text-sm font-medium">{a.title}</p>
            <p className="text-xs text-ink-2">
              {a.station_id} · {a.zone} · <CategoryTag category={a.category} />
            </p>
          </li>
        );
      })}
    </ol>
  );
}

export default function Overview() {
  const summary = usePoll(api.summary);
  const stations = usePoll(api.stations);
  const health = usePoll(api.health, [], 10000);
  const alerts = usePoll(() => api.alerts({ status: "open", limit: 6 }));
  const levelIds = (stations.data ?? []).filter((s) => s.station_type === "level").map((s) => s.station_id);
  const latest = useLatest(levelIds);
  const s = summary.data;

  const lastMs = s?.latest_measurement_at ? Date.now() - new Date(s.latest_measurement_at).getTime() : Infinity;
  const flowing = lastMs < 60_000;
  const netHealth = s ? s.stations_online / Math.max(1, s.stations_total) : 0;

  return (
    <>
      <ErrorBox error={summary.error} />

      {/* ------------------------------------------------ Hero */}
      <section className="glass animate-rise relative mb-6 grid overflow-hidden rounded-3xl lg:grid-cols-[1.35fr_1fr]">
        {/* gauche : blanc, titre en deux tons */}
        <div className="relative p-8 md:p-10">
          <Splash className="pointer-events-none absolute -right-6 top-0 hidden h-full w-[40%] opacity-80 xl:block" />
          <div className="relative max-w-xl">
            <p className={`mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] ${flowing ? "bg-teal/15 text-aqua-deep" : "bg-mist text-ink-3"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${flowing ? "animate-pulse bg-teal" : "bg-ink-3"}`} />
              {flowing ? "Flux en direct" : `Flux interrompu · dernière mesure ${ago(s?.latest_measurement_at)}`}
            </p>
            <h1 className="text-5xl uppercase leading-[0.95] tracking-tight text-aqua md:text-6xl">
              <span className="font-light">Surveiller</span>
              <br /><span className="font-extrabold">chaque goutte</span>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-ink-2">
              Qualité, fuites et niveaux : {s?.stations_total ?? "…"} capteurs et {s?.gateways_total ?? "…"} passerelles,
              une chaîne MQTT → Kafka → IA → API surveillée de bout en bout.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link to="/live" className="inline-flex items-center gap-1.5 rounded-md bg-aqua px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-white shadow-[0_8px_20px_-10px_rgb(27_127_204/0.8)] hover:bg-aqua-deep">
                Temps réel <ArrowUpRight size={15} />
              </Link>
              <Link to="/alerts" className="inline-flex items-center gap-1.5 rounded-md border-2 border-aqua/70 px-5 py-2 text-xs font-bold uppercase tracking-wide text-aqua hover:bg-aqua hover:text-white">
                {s?.open_alerts ?? 0} alertes
              </Link>
            </div>
          </div>
        </div>
        {/* droite : panneau bleu, disponibilité */}
        <div className="relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-aqua to-aqua-deep p-8 text-white">
          <WaveBand className="opacity-90" />
          <div className="relative flex flex-col items-center gap-3">
            <Ring value={netHealth} size={190} stroke={12} color="#ffffff" track="rgb(255 255 255 / 0.2)">
              <div>
                <p className="tabular text-5xl font-extrabold">
                  <CountUp value={s ? Math.round(netHealth * 100) : null} suffix="%" />
                </p>
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/80">disponibilité</p>
              </div>
            </Ring>
            <p className="text-sm text-white/85"><b className="text-white">{s?.stations_online ?? "–"}</b> stations en ligne sur {s?.stations_total ?? "–"}</p>
          </div>
        </div>
      </section>

      {summary.loading && !s ? <Loading /> : s && (
        <>
          {/* ------------------------------------------------ KPI */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Kpi delay={50} label="Stations en ligne" icon={Radio} accent={C.good}
              value={<CountUp value={s.stations_online} />} unit={`/ ${s.stations_total}`}
              hint={`${s.stations_offline} hors ligne · ${s.gateways_total} passerelles`} />
            <Kpi delay={100} label="Mesures · 1 h" icon={Activity} accent={C.s1}
              value={<CountUp value={s.measurements_last_hour} />}
              hint={`≈ ${Math.round(s.measurements_last_hour / 60)} / min`} />
            <Kpi delay={150} label="Alertes ouvertes" icon={Bell} accent={C.critical}
              value={<CountUp value={s.open_alerts} />}
              hint={Object.entries(s.open_alerts_by_severity).map(([k, v]) => `${SEVERITY[k]?.label ?? k} ${v}`).join(" · ") || "aucune"} />
            <Kpi delay={200} label="Potabilité estimée · 1 h" icon={Brain} accent={C.s3}
              value={<CountUp value={s.avg_potability_last_hour != null ? s.avg_potability_last_hour * 100 : null} />}
              unit="%" hint={`Taux d'anomalies ${((s.anomaly_rate_last_hour ?? 0) * 100).toFixed(1)} %`} />
          </div>

          {/* ------------------------------------------------ Pipeline */}
          <Panel title="Chaîne de données en direct" icon={Workflow} className="mt-6" delay={250}
            action={<span className="text-xs text-ink-3">{flowing ? "les particules montrent le flux réel" : "aucun flux depuis 1 min"}</span>}>
            <PipelineFlow
              health={health.data?.checks}
              stats={{
                flowing,
                iot: `${s.stations_online} actifs`,
                gw: `${s.gateways_total}`,
                kafka: `${s.measurements_last_hour}/h`,
                proc: `${((s.anomaly_rate_last_hour ?? 0) * 100).toFixed(1)} % anom.`,
                db: health.data?.checks?.database ?? "—",
                api: health.data?.checks?.model?.replace("ok ", "") ?? "—",
              }}
            />
          </Panel>

          {/* ------------------------------------------------ Carte + alertes */}
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Panel title="Carte du réseau" icon={Radio} className="xl:col-span-2" delay={300}
              action={<Link to="/stations" className="text-xs text-aqua">Réseau IoT →</Link>}>
              {stations.data ? <StationMap stations={stations.data} height={470} /> : <Loading />}
            </Panel>
            <Panel title="Fil des alertes" icon={Bell} delay={350}
              action={<Link to="/alerts" className="text-xs text-aqua">Tout voir →</Link>}>
              <AlertFeed alerts={alerts.data} />
            </Panel>
          </div>

          {/* ------------------------------------------------ Réservoirs + catégories */}
          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Panel title="Réservoirs" icon={GaugeIcon} className="xl:col-span-2" delay={400}
              action={<span className="text-xs text-ink-3">seuils 10 % et 95 % en pointillés</span>}>
              <div className="flex flex-wrap justify-around gap-6">
                {(stations.data ?? []).filter((x) => x.station_type === "level").map((st) => (
                  <Link key={st.station_id} to={`/stations/${st.station_id}`} className="transition hover:-translate-y-1">
                    <Tank id={st.station_id} name={st.station_name}
                      level={latest.data?.[st.station_id]?.values?.level_pct}
                      volume={latest.data?.[st.station_id]?.values?.volume_m3} />
                  </Link>
                ))}
              </div>
            </Panel>
            <Panel title="Alertes ouvertes par catégorie" icon={Bell} delay={450}>
              <ul className="space-y-3">
                {Object.entries(CATEGORY_LABEL).map(([k, label]) => {
                  const n = s.open_alerts_by_category[k] ?? 0;
                  const max = Math.max(1, ...Object.values(s.open_alerts_by_category));
                  return (
                    <li key={k}>
                      <div className="mb-1 flex justify-between text-sm">
                        <span className="text-ink-2">{label}</span>
                        <span className="tabular font-medium">{n}</span>
                      </div>
                      <div className="h-2 rounded-full bg-mist">
                        <div className="h-2 rounded-full bg-gradient-to-r from-series-1 to-aqua transition-all duration-700"
                          style={{ width: `${(n / max) * 100}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          </div>
          <div className="mt-6"><Disclaimer text={s.disclaimer} /></div>
        </>
      )}
    </>
  );
}
