import React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { GoogleMap, Marker, MarkerClustererF, Polygon, Circle, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { CercaGeografica } from "../../../services/cercas-geograficas.service";
import { CamadasState, MapCorrida, MapMotorista, MapPassageiro, SelecaoMapa, STATUS_CORRIDA_COR, STATUS_MOTORISTA_COR } from "./types";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
  styles: [{ elementType: "labels.icon", stylers: [{ visibility: "on" }] }],
};

// A Maps JavaScript API removeu de vez o HeatmapLayer (visualization) na v3.65
// (https://developers.google.com/maps/deprecations) — `new HeatmapLayer(...)`
// lança em runtime. Cada ponto vira um círculo translúcido; a densidade some da
// sobreposição visual, e o peso (1–3, ver hotspots.alta/media/baixa) escala a
// opacidade — ocorrências recentes/graves "esquentam" mais que as antigas.
const HEAT_POINT_RADIUS_METERS = 300;
const HEAT_POINT_COLOR = "#FF7A00";

const PASSAGEIRO_COR = "#3C82FF";

export interface CentralLiveMapProps {
  apiKey: string | null | undefined;
  motoristas: MapMotorista[];
  corridas: MapCorrida[];
  passageiros: MapPassageiro[];
  cercas: CercaGeografica[];
  cercasClassificadas: Map<string, boolean>;
  heatPoints: { lat: number; lng: number; weight: number }[];
  camadas: CamadasState;
  selecionado: SelecaoMapa;
  onSelect: (selecao: SelecaoMapa) => void;
}

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso o componente que
// chama o hook (CentralLiveMapCarregado) só é montado depois que a chave já
// saiu do estado "carregando" (undefined), nunca antes com "" pra só depois
// trocar pela chave real.
const CentralLiveMap: React.FC<CentralLiveMapProps> = (props) => {
  const navigate = useNavigate();
  if (props.apiKey === undefined) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  if (props.apiKey === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <AlertTriangle className="text-amber-400" size={28} />
        <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
        <button onClick={() => navigate("/plataforma-integracoes/google-maps")} className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }
  return <CentralLiveMapCarregado {...props} apiKey={props.apiKey} />;
};

const CentralLiveMapCarregado: React.FC<CentralLiveMapProps & { apiKey: string }> = ({
  apiKey, motoristas, corridas, passageiros, cercas, cercasClassificadas, heatPoints, camadas, selecionado, onSelect,
}) => {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });

  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;

  const centro = motoristas[0]?.posicao ?? corridas[0]?.posicao ?? { lat: -21.6, lng: -48.5 };

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={11} options={MAP_OPTIONS}>
      {camadas.hotspots.visivel && heatPoints.map((p, idx) => (
        <Circle
          key={idx}
          center={{ lat: p.lat, lng: p.lng }}
          radius={HEAT_POINT_RADIUS_METERS}
          options={{ fillColor: HEAT_POINT_COLOR, fillOpacity: 0.08 * p.weight, strokeOpacity: 0, clickable: false }}
        />
      ))}

      {camadas.cercas.visivel && cercas.map((cerca) => {
        if (cercasClassificadas.get(cerca.id) === false) return null;
        const opacity = (cerca.transparencia ?? 30) / 100;
        if (cerca.tipoDesenho === "CIRCULO" && cerca.circuloCentro) {
          return (
            <Circle
              key={cerca.id}
              center={cerca.circuloCentro}
              radius={cerca.circuloRaioMetros}
              options={{ fillColor: cerca.cor, fillOpacity: opacity, strokeColor: cerca.cor, strokeWeight: 2, clickable: false }}
            />
          );
        }
        if (cerca.poligono.length > 0) {
          return (
            <Polygon
              key={cerca.id}
              paths={cerca.poligono}
              options={{ fillColor: cerca.cor, fillOpacity: opacity, strokeColor: cerca.cor, strokeWeight: 2, clickable: false }}
            />
          );
        }
        return null;
      })}

      {camadas.motoristas.visivel && (
        <MarkerClustererF minimumClusterSize={4} gridSize={50}>
          {(clusterer) => (
            <>
              {motoristas.map((m) => (
                <Marker
                  key={m.id}
                  position={m.posicao}
                  clusterer={clusterer}
                  onClick={() => onSelect({ tipo: "motorista", dado: m })}
                  icon={{
                    path: google.maps.SymbolPath.CIRCLE,
                    scale: selecionado?.tipo === "motorista" && selecionado.dado.id === m.id ? 9 : 6,
                    fillColor: STATUS_MOTORISTA_COR[m.statusOnline],
                    fillOpacity: 1,
                    strokeColor: "#fff",
                    strokeWeight: selecionado?.tipo === "motorista" && selecionado.dado.id === m.id ? 3 : 1.5,
                  }}
                />
              ))}
            </>
          )}
        </MarkerClustererF>
      )}

      {camadas.corridas.visivel && corridas.map((c) => (
        <Marker
          key={c.id}
          position={c.posicao}
          onClick={() => onSelect({ tipo: "corrida", dado: c })}
          icon={{
            path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW,
            scale: selecionado?.tipo === "corrida" && selecionado.dado.id === c.id ? 7 : 5,
            fillColor: STATUS_CORRIDA_COR[c.status],
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 1.5,
            rotation: 0,
          }}
        />
      ))}

      {camadas.passageiros.visivel && passageiros.map((p) => (
        <Marker
          key={p.id}
          position={p.posicao}
          onClick={() => onSelect({ tipo: "passageiro", dado: p })}
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            scale: selecionado?.tipo === "passageiro" && selecionado.dado.id === p.id ? 8 : 5,
            fillColor: PASSAGEIRO_COR,
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: 1.5,
          }}
        />
      ))}
    </GoogleMap>
  );
};

export default CentralLiveMap;
