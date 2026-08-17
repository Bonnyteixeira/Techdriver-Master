import React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { Circle, GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { AreaRisco, NivelRisco } from "../../../services/seguranca-risco-mock.service";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: false };

const NIVEL_COR: Record<NivelRisco, string> = { BAIXO: "#22C55E", MEDIO: "#F59E0B", ALTO: "#F97316", CRITICO: "#EF4444" };

export interface MapCorridaAtiva { id: string; lat: number; lng: number; label: string; }
export interface MapPanico { id: string; lat: number; lng: number; label: string; ativo: boolean; }
export interface MapOcorrencia { id: string; lat: number; lng: number; label: string; }

export interface RiscoMonitoramentoMapProps {
  apiKey: string | null | undefined;
  corridas: MapCorridaAtiva[];
  panicos: MapPanico[];
  ocorrencias: MapOcorrencia[];
  areasRisco: AreaRisco[];
  camadas: { corridas: boolean; panico: boolean; ocorrencias: boolean; areasRisco: boolean };
}

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso quem chama o hook
// (RiscoMonitoramentoMapCarregado) só é montado depois que a chave já saiu do
// estado "carregando" (undefined), nunca antes com "" pra só depois trocar.
const RiscoMonitoramentoMap: React.FC<RiscoMonitoramentoMapProps> = (props) => {
  const navigate = useNavigate();
  const { apiKey } = props;

  if (apiKey === undefined) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  if (apiKey === null) {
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
  return <RiscoMonitoramentoMapCarregado {...props} apiKey={apiKey} />;
};

const RiscoMonitoramentoMapCarregado: React.FC<Omit<RiscoMonitoramentoMapProps, "apiKey"> & { apiKey: string }> = ({ apiKey, corridas, panicos, ocorrencias, areasRisco, camadas }) => {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });

  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;

  const centro = panicos[0] ?? corridas[0] ?? ocorrencias[0] ?? { lat: -21.6, lng: -48.5 };

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={11} options={MAP_OPTIONS}>
      {camadas.areasRisco && areasRisco.map((a) => (
        <Circle key={a.id} center={{ lat: a.centroLat, lng: a.centroLng }} radius={a.raioMetros} options={{ fillColor: NIVEL_COR[a.nivel], fillOpacity: 0.18, strokeColor: NIVEL_COR[a.nivel], strokeWeight: 2, clickable: false }} />
      ))}

      {camadas.corridas && corridas.map((c) => (
        <Marker
          key={c.id}
          position={{ lat: c.lat, lng: c.lng }}
          title={c.label}
          icon={{ path: google.maps.SymbolPath.BACKWARD_CLOSED_ARROW, scale: 5, fillColor: "#0055FF", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1.5, rotation: 0 }}
        />
      ))}

      {camadas.ocorrencias && ocorrencias.map((o) => (
        <Marker
          key={o.id}
          position={{ lat: o.lat, lng: o.lng }}
          title={o.label}
          icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#A855F7", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1.5 }}
        />
      ))}

      {camadas.panico && panicos.map((p) => (
        <Marker
          key={p.id}
          position={{ lat: p.lat, lng: p.lng }}
          title={p.label}
          icon={{ path: google.maps.SymbolPath.CIRCLE, scale: p.ativo ? 9 : 6, fillColor: "#EF4444", fillOpacity: 1, strokeColor: "#fff", strokeWeight: p.ativo ? 3 : 1.5 }}
        />
      ))}
    </GoogleMap>
  );
};

export default RiscoMonitoramentoMap;
