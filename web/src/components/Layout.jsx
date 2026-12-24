import {
  Activity, Bell, Brain, Droplets, FlaskConical, LayoutDashboard, MapPin, Server,
} from "lucide-react";
import { NavLink, Outlet } from "react-router-dom";

const NAV = [
  { to: "/", label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  { to: "/live", label: "Monitoring temps réel", icon: Activity },
  { to: "/stations", label: "Stations IoT", icon: MapPin },
  { to: "/predictions", label: "Prédictions IA", icon: Brain },
  { to: "/alerts", label: "Centre d'alertes", icon: Bell },
  { to: "/mlops", label: "MLOps", icon: FlaskConical },
  { to: "/system", label: "Système", icon: Server },
];

export default function Layout() {
  return (
    <div className="flex h-full">
      <aside className="flex w-60 shrink-0 flex-col border-r border-grid bg-white">
        <div className="flex items-center gap-2 px-5 py-5">
          <Droplets className="text-series-1" size={26} aria-hidden />
          <div>
            <p className="font-semibold leading-tight">AquaSentinel AI</p>
            <p className="text-xs text-ink-2">Surveillance de l'eau</p>
          </div>
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3" aria-label="Navigation principale">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm ${
                  isActive ? "bg-series-1/10 font-medium text-series-1" : "text-ink-2 hover:bg-plane"
                }`
              }
            >
              <Icon size={18} aria-hidden />
              {label}
            </NavLink>
          ))}
        </nav>
        <p className="px-5 py-4 text-xs text-ink-2">Projet MLOps 5IIR — données simulées</p>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-7xl p-6">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
