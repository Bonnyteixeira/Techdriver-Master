import React from "react";
import UrbanZoneList from "../../components/UrbanZoneList";

const ZonasUrbanas: React.FC = () => (
  <UrbanZoneList
    categoriaUrbana="ZONA_URBANA"
    titulo="Zonas Urbanas"
    subtitulo="Regiões descritivas da cidade (Centro, Zona Norte, Distrito Industrial...) para relatórios e mapas."
    basePath="/central-inteligencia-urbana/zonas-urbanas"
  />
);

export default ZonasUrbanas;
