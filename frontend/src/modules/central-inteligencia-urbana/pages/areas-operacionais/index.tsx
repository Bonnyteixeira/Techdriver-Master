import React from "react";
import UrbanZoneList from "../../components/UrbanZoneList";

const AreasOperacionais: React.FC = () => (
  <UrbanZoneList
    categoriaUrbana="AREA_OPERACIONAL"
    titulo="Áreas Operacionais"
    subtitulo="Áreas com impacto real em tarifa e distribuição de corridas (Premium, Restrita, Embarque, Alta Demanda, Corporativa)."
    basePath="/central-inteligencia-urbana/areas-operacionais"
  />
);

export default AreasOperacionais;
