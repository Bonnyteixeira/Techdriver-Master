import React, { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { GoogleMap, HeatmapLayer, Marker, MarkerClustererF, Polygon, Circle, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { CercaGeografica } from "../../../services/cercas-geograficas.service";
import { CamadasState, MapCorrida, MapMotorista, MapPassageiro, SelecaoMapa, STATUS_CORRIDA_COR, STATUS_MOTORISTA_COR } from "./types";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: false,
  styles: [{ elementType: "labels.icon", stylers: [{ visibility: "on" }] }],
};

const HEAT_GRADIENT = [
  "rgba(0, 85, 255, 0)", "rgba(0, 85, 255, 1)", "rgba(0, 200, 150, 1)",
  "rgba(255, 221, 0, 1)", "rgba(255, 140, 0, 1)", "rgba(255, 0, 0, 1)",
];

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

const CentralLiveMap: React.FC<CentralLiveMapProps> = ({
  apiKey, motoristas, corridas, passageiros, cercas, cercasClassificadas, heatPoints, camadas, selecionado, onSelect,
}) => {
  const navigate = useNavigate();
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey ?? "", libraries: GOOGLE_MAPS_LIBRARIES });

  const weightedData = useMemo(
    () => (isLoaded && camadas.hotspots.visivel ? heatPoints.map((p) => ({ location: new google.maps.LatLng(p.lat, p.lng), weight: p.weight })) : []),
    [isLoaded, camadas.hotspots.visivel, heatPoints]
  );

  if (apiKey === undefined) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  if (apiKey === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <AlertTriangle className="text-amber-400" size={28} />
        <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
        <button onClick={() => navigate("/sistema-configuracoes/configuracoes-globais/integracoes")} className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }
  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;

  const centro = motoristas[0]?.posicao ?? corridas[0]?.posicao ?? { lat: -21.6, lng: -48.5 };

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={11} options={MAP_OPTIONS}>
      {camadas.hotspots.visivel && (
        <HeatmapLayer data={weightedData} options={{ gradient: HEAT_GRADIENT, radius: 42, opacity: 0.65, dissipating: true }} />
      )}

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
