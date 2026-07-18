import type { Libraries } from "@react-google-maps/api";

// Compartilhado entre todos os módulos que carregam o Google Maps JS SDK
// (Mapa de Calor, Cercas Geográficas etc). O @react-google-maps/api mantém
// um único script/loader por sessão — chamar useJsApiLoader com listas de
// libraries diferentes em módulos distintos quebra o módulo carregado por
// último, então a lista precisa ser a união de tudo que qualquer módulo usa.
export const GOOGLE_MAPS_LIBRARIES: Libraries = ["visualization", "drawing", "geometry", "places"];
