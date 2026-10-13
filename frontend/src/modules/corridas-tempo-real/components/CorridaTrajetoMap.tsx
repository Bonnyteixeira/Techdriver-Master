import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink } from "lucide-react";
import { GoogleMap, Marker, Polyline, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
// gestureHandling "cooperative": a roda do mouse rola a página (zoom com Ctrl + roda ou pelos botões).
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: true, gestureHandling: "cooperative" };

type Ponto = { lat: number; lng: number };

export interface CorridaTrajetoMapProps {
  apiKey: string | null | undefined;
  origem: Ponto | null;
  destino: Ponto | null;
  /** Trajeto real percorrido (trilha de GPS). Sem trilha, o mapa liga origem e destino em linha tracejada. */
  trilha?: Ponto[];
  /** Paradas intermediárias da corrida. */
  paradas?: Ponto[];
}

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso quem chama o hook
// (CorridaTrajetoMapCarregado) só é montado depois que a chave já saiu do
// estado "carregando" (undefined), nunca antes com "" pra só depois trocar.
const CorridaTrajetoMap: React.FC<CorridaTrajetoMapProps> = ({ apiKey, ...resto }) => {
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
  return <CorridaTrajetoMapCarregado apiKey={apiKey} {...resto} />;
};

// Seta no meio do traço tracejado: deixa claro que é a ligação direta, não o caminho feito.
const TRACEJADO: google.maps.PolylineOptions = {
  strokeOpacity: 0,
  icons: [{ icon: { path: "M 0,-1 0,1", strokeOpacity: 0.9, strokeColor: "#6B9BFF", scale: 3 }, offset: "0", repeat: "14px" }],
};

const SEM_PONTOS: Ponto[] = [];

/**
 * Rota completa pelas ruas: origem → paradas (na ordem) → destino, pelo
 * Directions do Google Maps JS (mesma chave já usada pelos mapas do painel).
 * `null` enquanto calcula; `"falhou"` → o mapa liga os pontos em linha reta.
 */
const useRotaPelasRuas = (habilitado: boolean, origem: Ponto | null, destino: Ponto | null, paradas: Ponto[]) => {
  const [rota, setRota] = useState<{ chave: string; caminho: Ponto[] | "falhou" } | null>(null);
  const chave = JSON.stringify([origem, destino, paradas]);
  useEffect(() => {
    if (!habilitado || !origem || !destino) return undefined;
    let ativo = true;
    new google.maps.DirectionsService().route(
      {
        origin: origem,
        destination: destino,
        waypoints: paradas.slice(0, 23).map((p) => ({ location: p, stopover: true })),
        optimizeWaypoints: false, // respeita a ordem real das paradas
        travelMode: google.maps.TravelMode.DRIVING,
      },
      (res, status) => {
        if (!ativo) return;
        const caminho = status === google.maps.DirectionsStatus.OK ? res?.routes[0]?.overview_path?.map((p) => ({ lat: p.lat(), lng: p.lng() })) : undefined;
        setRota({ chave, caminho: caminho && caminho.length > 1 ? caminho : "falhou" });
      },
    );
    return () => { ativo = false; };
  }, [habilitado, chave]); // eslint-disable-line react-hooks/exhaustive-deps
  return rota?.chave === chave ? rota.caminho : null;
};

const CorridaTrajetoMapCarregado: React.FC<Omit<CorridaTrajetoMapProps, "apiKey"> & { apiKey: string }> = ({ apiKey, origem, destino, trilha = SEM_PONTOS, paradas = SEM_PONTOS }) => {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });
  const rota = useRotaPelasRuas(isLoaded, origem, destino, paradas);

  // Enquadra tudo o que existe (origem, destino, paradas, rota e trilha).
  const [mapa, setMapa] = useState<google.maps.Map | null>(null);
  useEffect(() => {
    if (!mapa) return;
    const pontos = [origem, destino, ...paradas, ...trilha, ...(Array.isArray(rota) ? rota : [])].filter(Boolean) as Ponto[];
    if (pontos.length < 2) return;
    const limites = new google.maps.LatLngBounds();
    pontos.forEach((p) => limites.extend(p));
    mapa.fitBounds(limites, 48);
  }, [mapa, origem, destino, paradas, trilha, rota]);
  const aoCarregar = useCallback((m: google.maps.Map) => setMapa(m), []);

  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;
  if (!origem && !destino && trilha.length === 0) return <div className="flex h-full items-center justify-center text-sm text-neutral-500">Coordenadas não disponíveis para esta corrida.</div>;

  const centro = origem ?? destino ?? trilha[0];
  const temTrilha = trilha.length > 1;
  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro} zoom={13} options={MAP_OPTIONS} onLoad={aoCarregar}>
      {/* Rota completa do início ao fim, passando pelas paradas. Com trilha de GPS, fica por baixo, mais clara. */}
      {Array.isArray(rota) ? (
        <Polyline path={rota} options={temTrilha ? { strokeColor: "#93B4FF", strokeWeight: 6, strokeOpacity: 0.35 } : { strokeColor: "#0055FF", strokeWeight: 5, strokeOpacity: 0.9 }} />
      ) : (
        rota === "falhou" && origem && destino && <Polyline path={[origem, ...paradas, destino]} options={TRACEJADO} />
      )}
      {temTrilha && <Polyline path={trilha} options={{ strokeColor: "#00C896", strokeWeight: 4, strokeOpacity: 0.95, zIndex: 2 }} />}
      {paradas.map((p, i) => <Marker key={`${p.lat},${p.lng},${i}`} position={p} label={{ text: String(i + 1), color: "#fff", fontSize: "11px" }} />)}
      {origem && <Marker position={origem} label={{ text: "O", color: "#fff" }} />}
      {destino && <Marker position={destino} label={{ text: "D", color: "#fff" }} />}
    </GoogleMap>
  );
};

export default CorridaTrajetoMap;
