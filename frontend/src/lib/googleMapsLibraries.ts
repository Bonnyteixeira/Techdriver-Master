import type { Libraries } from "@react-google-maps/api";

// Compartilhado entre todos os módulos que carregam o Google Maps JS SDK
// (Mapa de Calor, Cercas Geográficas etc). O @react-google-maps/api mantém
// um único script/loader por sessão — chamar useJsApiLoader com listas de
// libraries diferentes em módulos distintos quebra o módulo carregado por
// último, então a lista precisa ser a união de tudo que qualquer módulo usa.
// "visualization" e "drawing" saíram da lista: a Maps JavaScript API removeu
// de vez o HeatmapLayer e o DrawingManager (únicos usos de cada lib) na
// v3.65 — ver comentários em HeatMapView.tsx/CentralLiveMap.tsx (heatmap →
// círculos) e CercaMapEditor.tsx/AreaRiscoMapEditor.tsx (drawing → clique
// manual no mapa) pelas substituições.
export const GOOGLE_MAPS_LIBRARIES: Libraries = ["geometry", "places"];
