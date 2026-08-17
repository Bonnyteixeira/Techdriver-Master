import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { Circle, GoogleMap, InfoWindow, Marker, Polygon, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { CercaGeografica } from "../../../services/cercas-geograficas.service";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };

const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true,
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: true,
};

export interface CercasResumoMapProps {
  apiKey: string | null | undefined;
  cercas: CercaGeografica[];
}

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso quem chama o hook
// (CercasResumoMapCarregado) só é montado depois que a chave já saiu do
// estado "carregando" (undefined), nunca antes com "" pra só depois trocar.
const CercasResumoMap: React.FC<CercasResumoMapProps> = ({ apiKey, cercas }) => {
  const navigate = useNavigate();

  if (apiKey === undefined) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  }

  if (apiKey === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <AlertTriangle className="text-amber-400" size={28} />
        <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
        <button
          onClick={() => navigate("/plataforma-integracoes/google-maps")}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition"
        >
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }

  return <CercasResumoMapCarregado apiKey={apiKey} cercas={cercas} />;
};

const CercasResumoMapCarregado: React.FC<{ apiKey: string; cercas: CercaGeografica[] }> = ({ apiKey, cercas }) => {
  const navigate = useNavigate();
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });
  const [hovered, setHovered] = useState<CercaGeografica | null>(null);

  const centro = useMemo(() => {
    if (cercas.length === 0) return { lat: -22.4, lng: -48.8 };
    const lat = cercas.reduce((s, c) => s + c.centro.lat, 0) / cercas.length;
    const lng = cercas.reduce((s, c) => s + c.centro.lng, 0) / cercas.length;
    return { lat, lng };
  }, [cercas]);

  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={cercas.length > 0 ? 11 : 6} options={MAP_OPTIONS}>
      {cercas.map((cerca) => {
        const shapeOptions = { fillColor: cerca.cor, fillOpacity: cerca.transparencia / 100, strokeColor: cerca.cor, strokeWeight: 2, clickable: true };
        if (cerca.tipoCobertura === "CIDADE_INTEIRA") {
          return (
            <Marker
              key={cerca.id}
              position={cerca.centro}
              onMouseOver={() => setHovered(cerca)}
              onMouseOut={() => setHovered(null)}
              onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}
            />
          );
        }
        if (cerca.tipoDesenho === "POLIGONO" && cerca.poligono.length > 0) {
          return (
            <Polygon
              key={cerca.id}
              path={cerca.poligono}
              options={shapeOptions}
              onMouseOver={() => setHovered(cerca)}
              onMouseOut={() => setHovered(null)}
              onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}
            />
          );
        }
        if (cerca.tipoDesenho === "CIRCULO" && cerca.circuloCentro) {
          return (
            <Circle
              key={cerca.id}
              center={cerca.circuloCentro}
              radius={cerca.circuloRaioMetros}
              options={shapeOptions}
              onMouseOver={() => setHovered(cerca)}
              onMouseOut={() => setHovered(null)}
              onClick={() => navigate(`/cercas-geograficas/${cerca.id}`)}
            />
          );
        }
        return null;
      })}

      {hovered && (
        <InfoWindow position={hovered.centro} onCloseClick={() => setHovered(null)}>
          <div className="text-xs text-neutral-800 space-y-1 min-w-[140px]">
            <p className="font-bold text-sm">{hovered.nome}</p>
            <p>{hovered.cidadeNome}</p>
            <p>{hovered.status === "Ativa" ? "Ativa" : "Inativa"}</p>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default CercasResumoMap;
