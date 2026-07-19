import React, { useEffect, useMemo, useState } from "react";
import { GoogleMap, Marker, DirectionsService, DirectionsRenderer } from "@react-google-maps/api";
import { EnderecoState } from "./types";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: false };

export interface RotaMapProps {
  isLoaded: boolean;
  origem: EnderecoState;
  destino: EnderecoState;
  onRotaCalculada: (distanciaKm: number, duracaoMinutos: number) => void;
}

const RotaMap: React.FC<RotaMapProps> = ({ isLoaded, origem, destino, onRotaCalculada }) => {
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const temAmbos = origem.lat != null && origem.lng != null && destino.lat != null && destino.lng != null;
  const chave = `${origem.lat},${origem.lng}-${destino.lat},${destino.lng}`;

  useEffect(() => { setDirections(null); }, [chave]);

  const options = useMemo(() => {
    if (!temAmbos || !isLoaded) return null;
    return {
      origin: { lat: origem.lat as number, lng: origem.lng as number },
      destination: { lat: destino.lat as number, lng: destino.lng as number },
      travelMode: google.maps.TravelMode.DRIVING,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, isLoaded]);

  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-500">Carregando mapa...</div>;

  if (!temAmbos) {
    return <div className="flex h-full items-center justify-center px-6 text-center text-sm text-neutral-500">Selecione origem e destino para visualizar a rota.</div>;
  }

  const centro = { lat: (origem.lat as number + (destino.lat as number)) / 2, lng: (origem.lng as number + (destino.lng as number)) / 2 };

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={12} options={MAP_OPTIONS}>
      {options && !directions && (
        <DirectionsService
          options={options}
          callback={(result, status) => {
            if (status === "OK" && result) {
              setDirections(result);
              const leg = result.routes[0]?.legs[0];
              if (leg) onRotaCalculada((leg.distance?.value ?? 0) / 1000, Math.ceil((leg.duration?.value ?? 0) / 60));
            }
          }}
        />
      )}
      {directions ? (
        <DirectionsRenderer directions={directions} options={{ suppressMarkers: false, polylineOptions: { strokeColor: "#0055FF", strokeWeight: 4 } }} />
      ) : (
        <>
          <Marker position={{ lat: origem.lat as number, lng: origem.lng as number }} label="A" />
          <Marker position={{ lat: destino.lat as number, lng: destino.lng as number }} label="B" />
        </>
      )}
    </GoogleMap>
  );
};

export default RotaMap;
