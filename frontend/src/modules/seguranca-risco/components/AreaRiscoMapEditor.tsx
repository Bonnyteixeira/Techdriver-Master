import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink, Eraser } from "lucide-react";
import { Circle, DrawingManager, GoogleMap, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { AreaRisco, NivelRisco } from "../../../services/seguranca-risco-mock.service";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };
const MAP_OPTIONS: google.maps.MapOptions = { zoomControl: true, mapTypeControl: false, streetViewControl: false, fullscreenControl: true };

const NIVEL_COR: Record<NivelRisco, string> = { BAIXO: "#22C55E", MEDIO: "#F59E0B", ALTO: "#F97316", CRITICO: "#EF4444" };

export interface AreaRiscoMapEditorProps {
  apiKey: string | null | undefined;
  center: { lat: number; lng: number };
  nivel: NivelRisco;
  centro: { lat: number; lng: number } | null;
  raioMetros: number;
  outrasAreas?: AreaRisco[];
  onChangeCirculo: (centro: { lat: number; lng: number }, raioMetros: number) => void;
  onClear: () => void;
}

const AreaRiscoMapEditor: React.FC<AreaRiscoMapEditorProps> = ({ apiKey, center, nivel, centro, raioMetros, outrasAreas = [], onChangeCirculo, onClear }) => {
  const navigate = useNavigate();
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey ?? "", libraries: GOOGLE_MAPS_LIBRARIES });
  const circleRef = useRef<google.maps.Circle | null>(null);
  const [raioKm, setRaioKm] = useState(0);

  useEffect(() => setRaioKm(raioMetros / 1000), [raioMetros]);

  const emitCircleChange = () => {
    const circle = circleRef.current;
    if (!circle) return;
    const c = circle.getCenter();
    if (!c) return;
    onChangeCirculo({ lat: c.lat(), lng: c.lng() }, circle.getRadius());
  };

  if (apiKey === undefined) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  if (apiKey === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <AlertTriangle className="text-amber-400" size={32} />
        <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
        <button onClick={() => navigate("/plataforma-integracoes/google-maps")} className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }
  if (loadError) return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  if (!isLoaded) return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;

  const cor = NIVEL_COR[nivel];
  const shapeOptions = { fillColor: cor, fillOpacity: 0.28, strokeColor: cor, strokeWeight: 2 };

  return (
    <div className="relative h-full w-full">
      <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={centro ?? center} zoom={centro ? 14 : 12} options={MAP_OPTIONS}>
        {outrasAreas.map((a) => (
          <Circle key={a.id} center={{ lat: a.centroLat, lng: a.centroLng }} radius={a.raioMetros} options={{ fillColor: NIVEL_COR[a.nivel], fillOpacity: 0.12, strokeColor: NIVEL_COR[a.nivel], strokeWeight: 1, clickable: false }} />
        ))}

        {centro && (
          <Circle
            center={centro}
            radius={raioMetros}
            editable draggable
            options={shapeOptions}
            onLoad={(circle) => { circleRef.current = circle; }}
            onUnmount={() => { circleRef.current = null; }}
            onCenterChanged={emitCircleChange}
            onRadiusChanged={emitCircleChange}
          />
        )}

        {!centro && (
          <DrawingManager
            options={{ drawingControl: false, drawingMode: google.maps.drawing.OverlayType.CIRCLE, circleOptions: { ...shapeOptions, editable: true, draggable: true } }}
            onCircleComplete={(circle) => {
              const c = circle.getCenter();
              if (c) onChangeCirculo({ lat: c.lat(), lng: c.lng() }, circle.getRadius());
              circle.setMap(null);
            }}
          />
        )}
      </GoogleMap>

      {centro && (
        <div className="absolute bottom-3 left-3 rounded-xl border border-neutral-800 bg-neutral-950/95 px-4 py-2.5 shadow-lg backdrop-blur">
          <p className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Raio da Área</p>
          <p className="text-lg font-bold text-white">{raioKm.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km</p>
        </div>
      )}

      {centro && (
        <button
          type="button"
          onClick={onClear}
          className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-950/95 px-3 py-2 text-xs font-semibold text-neutral-200 shadow-lg backdrop-blur transition hover:border-red-500 hover:text-white"
        >
          <Eraser size={13} /> Limpar desenho
        </button>
      )}
    </div>
  );
};

export default AreaRiscoMapEditor;
