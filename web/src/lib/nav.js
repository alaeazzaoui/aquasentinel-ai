import {
  Activity, Bell, Brain, FlaskConical, LayoutDashboard, MapPin, Server,
} from "lucide-react";

export const NAV = [
  { to: "/", label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  { to: "/live", label: "Temps réel", icon: Activity },
  { to: "/stations", label: "Réseau IoT", icon: MapPin },
  { to: "/predictions", label: "Prédictions IA", icon: Brain },
  { to: "/alerts", label: "Alertes", icon: Bell, badge: true },
  { to: "/mlops", label: "MLOps", icon: FlaskConical },
  { to: "/system", label: "Système", icon: Server },
];
