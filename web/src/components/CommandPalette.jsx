import { CornerDownLeft, MapPin, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import { api } from "../lib/api.js";
import { NAV } from "../lib/nav.js";
import { TYPE_LABEL } from "../lib/format.js";
import { usePoll } from "../lib/usePoll.js";
import { STATUS } from "./ui.jsx";

/** Palette de commandes (Ctrl+K) : navigation clavier vers pages et stations */
export default function CommandPalette({ onClose }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const input = useRef(null);
  const navigate = useNavigate();
  const stations = usePoll(api.stations, [], 0);

  const items = useMemo(() => {
    const pages = NAV.map((n) => ({ id: n.to, label: n.label, hint: "Page", icon: n.icon, to: n.to }));
    const sts = (stations.data ?? []).map((s) => ({
      id: s.station_id,
      label: `${s.station_id} — ${s.station_name}`,
      hint: `${TYPE_LABEL[s.station_type]} · ${s.zone}`,
      icon: MapPin,
      color: STATUS[s.status]?.color,
      to: `/stations/${s.station_id}`,
    }));
    const needle = q.trim().toLowerCase();
    return [...pages, ...sts].filter((i) => !needle || `${i.label} ${i.hint}`.toLowerCase().includes(needle));
  }, [q, stations.data]);

  useEffect(() => input.current?.focus(), []);

  function go(item) {
    if (!item) return;
    navigate(item.to);
    onClose();
  }

  function onKey(e) {
    if (e.key === "Escape") onClose();
    else if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") go(items[idx]);
  }

  return (
    <div className="fixed inset-0 z-[2000] flex items-start justify-center bg-ink/30 p-4 pt-[12vh] backdrop-blur-sm"
      onMouseDown={onClose} role="dialog" aria-modal="true" aria-label="Palette de commandes">
      <div className="glass animate-rise w-full max-w-xl overflow-hidden rounded-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-3 border-b border-line px-4 py-3">
          <Search size={18} className="text-aqua" aria-hidden />
          <input
            ref={input}
            value={q}
            onChange={(e) => { setQ(e.target.value); setIdx(0); }}
            onKeyDown={onKey}
            placeholder="Aller à… (station, page)"
            className="flex-1 bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
          />
          <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-3">Échap</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {items.map((it, i) => {
            const Icon = it.icon;
            return (
              <li key={it.id} role="option" aria-selected={i === idx}>
                <button
                  type="button"
                  onMouseEnter={() => setIdx(i)}
                  onClick={() => go(it)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm ${
                    i === idx ? "bg-aqua/10 text-ink" : "text-ink-2"
                  }`}
                >
                  <Icon size={16} style={{ color: it.color ?? "#1b7fcc" }} aria-hidden />
                  <span className="flex-1">{it.label}</span>
                  <span className="text-xs text-ink-3">{it.hint}</span>
                  {i === idx && <CornerDownLeft size={14} className="text-ink-3" aria-hidden />}
                </button>
              </li>
            );
          })}
          {!items.length && <li className="px-3 py-6 text-center text-sm text-ink-3">Aucun résultat</li>}
        </ul>
      </div>
    </div>
  );
}
