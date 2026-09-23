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

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const RotaMap: React.FC<RotaMapProps> = ({ isLoaded, origem, destino, onRotaCalculada }) => {
  const [directions, setDirections] = useState<google.maps.DirectionsResult | null>(null);
  const temAmbos = origem.lat != null && origem.lng != null && destino.lat != null && destino.lng != null;
  const chave = `${origem.lat},${origem.lng}-${destino.lat},${destino.lng}`;

  // Origem/destino novos invalidam a rota desenhada — ajuste no próprio render
  // (antes um effect zerava depois de pintar a rota velha por um frame).
  const [chaveDaRota, setChaveDaRota] = useState(chave);
  if (chaveDaRota !== chave) {
    setChaveDaRota(chave);
    setDirections(null);
  }

  // Fallback sem Google: quando o mapa/Directions não está disponível, estima
  // distância (Haversine × fator de trajeto urbano) e tempo (~28 km/h médios),
  // para que o card "Estimativa Automática" funcione mesmo sem a chave do Maps.
  useEffect(() => {
    if (isLoaded || !temAmbos) return;
    const kmReta = haversineKm(origem.lat as number, origem.lng as number, destino.lat as number, destino.lng as number);
    const distanciaKm = Math.max(0.5, kmReta * 1.35); // fator de sinuosidade das vias
    const duracaoMinutos = Math.max(1, Math.round((distanciaKm / 28) * 60));
    onRotaCalculada(distanciaKm, duracaoMinutos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, isLoaded, temAmbos]);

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
            } else {
              // Directions falhou (rota não encontrada / quota) — estima por Haversine.
              const kmReta = haversineKm(origem.lat as number, origem.lng as number, destino.lat as number, destino.lng as number);
              const distanciaKm = Math.max(0.5, kmReta * 1.35);
              onRotaCalculada(distanciaKm, Math.max(1, Math.round((distanciaKm / 28) * 60)));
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
