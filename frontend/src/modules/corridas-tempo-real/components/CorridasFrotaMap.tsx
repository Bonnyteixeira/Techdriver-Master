import React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { GoogleMap, Marker, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { Corrida } from "../../../services/corridas.service";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: true };

const STATUS_COLOR: Record<string, string> = {
  BUSCANDO_MOTORISTA: "#F59E0B",
  MOTORISTA_ACEITO: "#38BDF8",
  MOTORISTA_A_CAMINHO: "#38BDF8",
  MOTORISTA_CHEGOU: "#A855F7",
  EM_ANDAMENTO: "#0055FF",
};

export interface CorridasFrotaMapProps {
  apiKey: string | null | undefined;
  corridas: Corrida[];
  selecionadaId?: string | null;
  onSelect?: (corrida: Corrida) => void;
}

const CorridasFrotaMap: React.FC<CorridasFrotaMapProps> = ({ apiKey, corridas, selecionadaId, onSelect }) => {
  const navigate = useNavigate();
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey ?? "", libraries: GOOGLE_MAPS_LIBRARIES });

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

  const comCoordenadas = corridas.filter((c) => c.origemLat != null && c.origemLng != null);
  const centro = comCoordenadas.length > 0
    ? { lat: comCoordenadas.reduce((s, c) => s + (c.origemLat ?? 0), 0) / comCoordenadas.length, lng: comCoordenadas.reduce((s, c) => s + (c.origemLng ?? 0), 0) / comCoordenadas.length }
    : { lat: -22.4, lng: -48.8 };

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={comCoordenadas.length > 0 ? 12 : 6} options={MAP_OPTIONS}>
      {comCoordenadas.map((c) => (
        <Marker
          key={c.id}
          position={{ lat: c.origemLat as number, lng: c.origemLng as number }}
          onClick={() => onSelect?.(c)}
          icon={{
            path: google.maps.SymbolPath.CIRCLE,
            scale: c.id === selecionadaId ? 10 : 7,
            fillColor: STATUS_COLOR[c.status] ?? "#6B7280",
            fillOpacity: 1,
            strokeColor: "#fff",
            strokeWeight: c.id === selecionadaId ? 3 : 1.5,
          }}
        />
      ))}
    </GoogleMap>
  );
};

export default CorridasFrotaMap;
