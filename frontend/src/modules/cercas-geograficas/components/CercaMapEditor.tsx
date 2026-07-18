import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink, Eraser } from "lucide-react";
import { Circle, DrawingManager, GoogleMap, Marker, Polygon, useJsApiLoader } from "@react-google-maps/api";
import { GOOGLE_MAPS_LIBRARIES } from "../../../lib/googleMapsLibraries";
import { LatLng, TipoDesenho } from "../../../services/cercas-geograficas.service";

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: "100%", height: "100%" };

const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true,
  mapTypeControl: false,
  streetViewControl: false,
  fullscreenControl: true,
};

export interface CercaMapEditorProps {
  apiKey: string | null | undefined;
  center: LatLng;
  zoom: number;
  modoCidadeInteira: boolean;
  tipoDesenho: TipoDesenho;
  poligono: LatLng[];
  circuloCentro: LatLng | null;
  circuloRaioMetros: number;
  cor: string;
  transparencia: number;
  readOnly?: boolean;
  onChangePoligono?: (pontos: LatLng[]) => void;
  onChangeCirculo?: (centro: LatLng, raioMetros: number) => void;
  onAreaChange?: (areaKm2: number) => void;
  onClear?: () => void;
}

const CercaMapEditor: React.FC<CercaMapEditorProps> = ({
  apiKey, center, zoom, modoCidadeInteira, tipoDesenho,
  poligono, circuloCentro, circuloRaioMetros, cor, transparencia,
  readOnly = false, onChangePoligono, onChangeCirculo, onAreaChange, onClear,
}) => {
  const navigate = useNavigate();
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey ?? "",
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const polygonRef = useRef<google.maps.Polygon | null>(null);
  const polygonPathListeners = useRef<google.maps.MapsEventListener[]>([]);
  const circleRef = useRef<google.maps.Circle | null>(null);
  const [areaKm2, setAreaKm2] = useState(0);

  const opacidade = transparencia / 100;
  const shapeOptions = { fillColor: cor, fillOpacity: opacidade, strokeColor: cor, strokeWeight: 2, clickable: !readOnly };

  useEffect(() => {
    if (!isLoaded || modoCidadeInteira) return;
    let areaM2 = 0;
    if (tipoDesenho === "POLIGONO" && poligono.length >= 3) {
      const path = poligono.map((p) => new google.maps.LatLng(p.lat, p.lng));
      areaM2 = google.maps.geometry.spherical.computeArea(path);
    } else if (tipoDesenho === "CIRCULO" && circuloRaioMetros > 0) {
      areaM2 = Math.PI * circuloRaioMetros * circuloRaioMetros;
    }
    const km2 = areaM2 / 1_000_000;
    setAreaKm2(km2);
    onAreaChange?.(km2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, modoCidadeInteira, tipoDesenho, poligono, circuloRaioMetros]);

  const emitPolygonPath = () => {
    const polygon = polygonRef.current;
    if (!polygon) return;
    const pontos: LatLng[] = [];
    polygon.getPath().forEach((latLng) => pontos.push({ lat: latLng.lat(), lng: latLng.lng() }));
    onChangePoligono?.(pontos);
  };

  const attachPolygonPathListeners = (polygon: google.maps.Polygon) => {
    polygonRef.current = polygon;
    polygonPathListeners.current.forEach((l) => l.remove());
    const path = polygon.getPath();
    polygonPathListeners.current = [
      path.addListener("set_at", emitPolygonPath),
      path.addListener("insert_at", emitPolygonPath),
      path.addListener("remove_at", emitPolygonPath),
    ];
  };

  const emitCircleChange = () => {
    const circle = circleRef.current;
    if (!circle) return;
    const c = circle.getCenter();
    if (!c) return;
    onChangeCirculo?.({ lat: c.lat(), lng: c.lng() }, circle.getRadius());
  };

  if (apiKey === undefined) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando configurações...</div>;
  }

  if (apiKey === null) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <AlertTriangle className="text-amber-400" size={32} />
        <p className="text-sm font-semibold text-neutral-200">Chave do Google Maps não configurada</p>
        <p className="max-w-sm text-xs text-neutral-500">
          Configure a chave <code className="rounded bg-neutral-800 px-1.5 py-0.5">GOOGLE_MAPS_API_KEY</code> em Configurações Globais → Integrações.
        </p>
        <button
          onClick={() => navigate("/sistema-configuracoes/configuracoes-globais/integracoes")}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition"
        >
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }

  if (loadError) {
    return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  }

  if (!isLoaded) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;
  }

  const temGeometria = tipoDesenho === "POLIGONO" ? poligono.length > 0 : !!circuloCentro;

  return (
    <div className="relative h-full w-full">
      <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={center} zoom={zoom} options={MAP_OPTIONS}>
        {modoCidadeInteira && <Marker position={center} />}

        {!modoCidadeInteira && tipoDesenho === "POLIGONO" && poligono.length > 0 && (
          <Polygon
            path={poligono}
            editable={!readOnly}
            draggable={!readOnly}
            options={shapeOptions}
            onLoad={attachPolygonPathListeners}
            onUnmount={() => {
              polygonPathListeners.current.forEach((l) => l.remove());
              polygonPathListeners.current = [];
              polygonRef.current = null;
            }}
            onDragEnd={emitPolygonPath}
          />
        )}

        {!modoCidadeInteira && tipoDesenho === "POLIGONO" && poligono.length === 0 && !readOnly && (
          <DrawingManager
            options={{
              drawingControl: false,
              drawingMode: google.maps.drawing.OverlayType.POLYGON,
              polygonOptions: { ...shapeOptions, editable: true, draggable: true },
            }}
            onPolygonComplete={(polygon) => {
              const path = polygon.getPath();
              const pontos: LatLng[] = [];
              path.forEach((latLng) => pontos.push({ lat: latLng.lat(), lng: latLng.lng() }));
              onChangePoligono?.(pontos);
              polygon.setMap(null);
            }}
          />
        )}

        {!modoCidadeInteira && tipoDesenho === "CIRCULO" && circuloCentro && (
          <Circle
            center={circuloCentro}
            radius={circuloRaioMetros}
            editable={!readOnly}
            draggable={!readOnly}
            options={shapeOptions}
            onLoad={(circle) => { circleRef.current = circle; }}
            onUnmount={() => { circleRef.current = null; }}
            onCenterChanged={emitCircleChange}
            onRadiusChanged={emitCircleChange}
          />
        )}

        {!modoCidadeInteira && tipoDesenho === "CIRCULO" && !circuloCentro && !readOnly && (
          <DrawingManager
            options={{
              drawingControl: false,
              drawingMode: google.maps.drawing.OverlayType.CIRCLE,
              circleOptions: { ...shapeOptions, editable: true, draggable: true },
            }}
            onCircleComplete={(circle) => {
              const c = circle.getCenter();
              if (c) onChangeCirculo?.({ lat: c.lat(), lng: c.lng() }, circle.getRadius());
              circle.setMap(null);
            }}
          />
        )}
      </GoogleMap>

      {!modoCidadeInteira && temGeometria && (
        <div className="absolute bottom-3 left-3 rounded-xl border border-neutral-800 bg-neutral-950/95 px-4 py-2.5 shadow-lg backdrop-blur">
          <p className="text-[10px] uppercase tracking-[0.15em] text-neutral-500">Área Coberta</p>
          <p className="text-lg font-bold text-white">{areaKm2.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} km²</p>
        </div>
      )}

      {!modoCidadeInteira && temGeometria && !readOnly && (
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

export default CercaMapEditor;
