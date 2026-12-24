import "@fontsource-variable/open-sans";
import "@fontsource/jetbrains-mono/400.css";
import "leaflet/dist/leaflet.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import Layout from "./components/Layout.jsx";
import "./index.css";
import Alerts from "./pages/Alerts.jsx";
import Live from "./pages/Live.jsx";
import Mlops from "./pages/Mlops.jsx";
import Overview from "./pages/Overview.jsx";
import Predictions from "./pages/Predictions.jsx";
import StationDetail from "./pages/StationDetail.jsx";
import Stations from "./pages/Stations.jsx";
import System from "./pages/System.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Overview />} />
          <Route path="live" element={<Live />} />
          <Route path="stations" element={<Stations />} />
          <Route path="stations/:id" element={<StationDetail />} />
          <Route path="predictions" element={<Predictions />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="mlops" element={<Mlops />} />
          <Route path="system" element={<System />} />
          <Route path="*" element={<p className="p-6">Page introuvable.</p>} />
        </Route>
      </Routes>
    </BrowserRouter>
  </StrictMode>,
);
