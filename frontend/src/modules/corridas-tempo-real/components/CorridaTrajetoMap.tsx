import React from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { GoogleMap, Marker, Polyline, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: true };

export interface CorridaTrajetoMapProps {
  apiKey: string | null | undefined;
  origem: { lat: number; lng: number } | null;
  destino: { lat: number; lng: number } | null;
}

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso quem chama o hook
// (CorridaTrajetoMapCarregado) só é montado depois que a chave já saiu do
// estado "carregando" (undefined), nunca antes com "" pra só depois trocar.
const CorridaTrajetoMap: React.FC<CorridaTrajetoMapProps> = ({ apiKey, origem, destino }) => {
  const navigate = useNavigate();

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
  return <CorridaTrajetoMapCarregado apiKey={apiKey} origem={origem} destino={destino} />;
};

const CorridaTrajetoMapCarregado: React.FC<{ apiKey: string; origem: { lat: number; lng: number } | null; destino: { lat: number; lng: number } | null }> = ({ apiKey, origem, destino }) => {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });

  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;
  if (!origem && !destino) return <div className="flex h-full items-center justify-center text-sm text-neutral-500">Coordenadas não disponíveis para esta corrida.</div>;

  const centro = origem ?? destino!;
  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={13} options={MAP_OPTIONS}>
      {origem && <Marker position={origem} label={{ text: "O", color: "#fff" }} />}
      {destino && <Marker position={destino} label={{ text: "D", color: "#fff" }} />}
      {origem && destino && <Polyline path={[origem, destino]} options={{ strokeColor: "#0055FF", strokeWeight: 3, strokeOpacity: 0.8 }} />}
    </GoogleMap>
  );
};

export default CorridaTrajetoMap;
