import { Power, PowerOff, Send, Zap } from "lucide-react";
import { useState } from "react";

import { api } from "../lib/api.js";
import { SCENARIO_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";
import { Button } from "./ui.jsx";

/** Injection de scénario / activation à distance via l'API → MQTT */
export default function CommandForm({ station, onSent }) {
  const scenarios = usePoll(api.scenarios, [], 0);
  const [scenario, setScenario] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = scenarios.data?.[station.station_type] ?? [];
  const current = scenario && list.includes(scenario) ? scenario : station.scenario;

  async function send(body) {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api.command(station.station_id, body);
      setMsg({ ok: true, text: `Commande publiée sur ${r.topic}` });
      onSent?.();
    } catch (e) {
      setMsg({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }

  if (station.source !== "python") {
    return (
      <p className="text-sm text-ink-2">
        Station ESP32 (Wokwi) : les mesures viennent des potentiomètres, du capteur à ultrasons et du bouton du circuit simulé.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-ink-3">Scénario à injecter</p>
        <div className="flex flex-wrap gap-2">
          {list.map((s) => (
            <button key={s} type="button" aria-pressed={current === s} onClick={() => setScenario(s)}
              className={`rounded-xl px-3 py-1.5 text-xs transition ${
                current === s ? "bg-aqua/15 text-aqua shadow-[inset_0_0_0_1px_rgb(27_127_204/0.5)]" : "bg-mist text-ink-2 hover:bg-mist-2"
              }`}>
              {s === station.scenario && <Zap size={11} className="mr-1 inline" aria-label="actif" />}
              {SCENARIO_LABEL[s] ?? s}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy || !current || current === station.scenario}
          onClick={() => send({ action: "set_scenario", scenario: current })}>
          <Send size={14} aria-hidden /> Appliquer
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => send({ action: "activate" })}>
          <Power size={14} aria-hidden /> Activer
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => send({ action: "deactivate" })}>
          <PowerOff size={14} aria-hidden /> Désactiver
        </Button>
      </div>
      {msg && (
        <p role="status" className={`font-mono text-xs ${msg.ok ? "text-aqua" : "text-critical"}`}>{msg.text}</p>
      )}
    </div>
  );
}
