import { Command } from "lucide-react";
import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";

import { api } from "../lib/api.js";
import { NAV } from "../lib/nav.js";
import { usePoll } from "../lib/usePoll.js";
import CommandPalette from "./CommandPalette.jsx";
import Logo from "./Logo.jsx";
import { LiveDot } from "./ui.jsx";


function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <span className="tabular font-mono text-xs text-ink-2">
      {now.toLocaleDateString("fr-FR", { weekday: "short", day: "2-digit", month: "short" })} ·{" "}
      {now.toLocaleTimeString("fr-FR")}
    </span>
  );
}

/** Vagues décoratives en bas de la barre latérale */
function SideWaves() {
  return (
    <svg className="pointer-events-none absolute -bottom-4 left-0 w-[200%] animate-wave opacity-30" style={{ animationDuration: "14s" }}
      viewBox="0 0 800 160" preserveAspectRatio="none" height="160" aria-hidden>
      <path d="M0 60 Q 50 30 100 60 T 200 60 T 300 60 T 400 60 T 500 60 T 600 60 T 700 60 T 800 60 V160 H0Z" fill="#2bb5a5" />
      <path d="M0 95 Q 50 70 100 95 T 200 95 T 300 95 T 400 95 T 500 95 T 600 95 T 700 95 T 800 95 V160 H0Z" fill="#ffffff" opacity="0.5" />
    </svg>
  );
}

export default function Layout() {
  const [palette, setPalette] = useState(false);
  const health = usePoll(api.health, [], 10000);
  const summary = usePoll(api.summary, [], 10000);
  const location = useLocation();
  const ok = health.data?.status === "ok";
  const openAlerts = summary.data?.open_alerts ?? 0;

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="relative flex h-full">
      <aside className="relative z-10 hidden w-64 shrink-0 flex-col overflow-hidden bg-gradient-to-b from-aqua to-aqua-deep text-white md:flex">
        <SideWaves />
        <div className="relative px-5 pb-7 pt-6">
          <Logo light />
        </div>
        <nav className="relative flex flex-1 flex-col gap-1 px-3" aria-label="Navigation principale">
          {NAV.map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${
                  isActive
                    ? "bg-white font-semibold text-aqua shadow-[0_8px_20px_-10px_rgb(0_0_0/0.4)]"
                    : "text-white/80 hover:bg-white/10 hover:text-white"
                }`
              }
            >
              {() => (
                <>
                  <Icon size={18} aria-hidden />
                  <span className="flex-1">{label}</span>
                  {badge && openAlerts > 0 && (
                    <span className="tabular rounded-full bg-critical px-2 py-0.5 text-[11px] font-bold text-white">
                      {openAlerts}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="relative m-3 rounded-xl bg-white/10 p-3 text-xs backdrop-blur">
          <div className="flex items-center gap-2">
            <LiveDot ok={ok} />
            <span className="font-medium">{ok ? "Système opérationnel" : "API injoignable"}</span>
          </div>
          <p className="mt-1.5 font-mono text-[11px] text-white/70">
            modèle {health.data?.checks?.model ?? "—"}
          </p>
        </div>
        <p className="relative px-5 pb-5 text-[11px] text-white/60">Projet MLOps 5IIR · données simulées</p>
      </aside>

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line bg-white/80 px-6 py-3 backdrop-blur-xl">
          <div className="md:hidden"><Logo compact /></div>
          <button
            type="button"
            onClick={() => setPalette(true)}
            className="group flex w-full max-w-md items-center gap-3 rounded-xl border border-line bg-mist px-3 py-2 text-left text-sm text-ink-3 transition hover:border-aqua/50"
          >
            <Command size={15} aria-hidden />
            <span className="flex-1">Rechercher une station, une page…</span>
            <kbd className="rounded-md border border-line px-1.5 py-0.5 font-mono text-[10px] text-ink-2">Ctrl K</kbd>
          </button>
          <div className="hidden items-center gap-4 lg:flex">
            <span className="flex items-center gap-2 text-xs text-ink-2">
              <LiveDot ok={ok} /> Flux temps réel
            </span>
            <Clock />
          </div>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div key={location.pathname} className="mx-auto max-w-[1440px] px-6 py-8">
            <Outlet />
          </div>
        </main>
      </div>

      {palette && <CommandPalette onClose={() => setPalette(false)} />}
    </div>
  );
}
