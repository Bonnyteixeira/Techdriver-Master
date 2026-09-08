import React from "react";
import MapaCalor from "../../../mapa-calor/pages";
import { CiuTopNav } from "../../components/shared";

// Reusa a tela real de Mapa de Calor (GET /heatmap — HeatmapService Enterprise,
// mesmos snapshots/cache/RBAC/observabilidade do Painel Master) sem duplicar
// agregação/renderização — só acrescenta a navegação das 8 abas da Central de
// Inteligência Urbana por cima.
const MapaCalorUrbano: React.FC = () => (
  <div className="space-y-3 px-6 pt-6">
    <CiuTopNav />
    <div className="-mx-6">
      <MapaCalor />
    </div>
  </div>
);

export default MapaCalorUrbano;
