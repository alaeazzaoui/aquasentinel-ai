import { Send } from "lucide-react";
import { useState } from "react";

import { api } from "../lib/api.js";
import { SCENARIO_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";
import { Button, Select } from "./ui.jsx";

/** Envoie une commande MQTT à une station via l'API (changer de scénario, activer, désactiver). */
export default function CommandForm({ station, onSent }) {
  const scenarios = usePoll(api.scenarios, [], 0);
  const [scenario, setScenario] = useState("leak");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = scenarios.data?.[station.station_type] ?? [];
  const current = list.includes(scenario) ? scenario : list[0];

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
    return <p className="text-sm text-ink-2">Station ESP32 (Wokwi) : pilotée par ses potentiomètres et boutons.</p>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-2">
        <Select
          label="Scénario à injecter"
          value={current ?? ""}
          onChange={setScenario}
          options={list.map((s) => ({ value: s, label: SCENARIO_LABEL[s] ?? s }))}
        />
        <Button disabled={busy || !current} onClick={() => send({ action: "set_scenario", scenario: current })}>
          <Send size={14} aria-hidden /> Appliquer
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => send({ action: "activate" })}>Activer</Button>
        <Button variant="secondary" disabled={busy} onClick={() => send({ action: "deactivate" })}>Désactiver</Button>
      </div>
      {msg && (
        <p role="status" className={`text-sm ${msg.ok ? "text-ink-2" : "text-critical"}`}>{msg.text}</p>
      )}
    </div>
  );
}
