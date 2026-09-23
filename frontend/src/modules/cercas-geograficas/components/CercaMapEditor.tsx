import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ExternalLink, Eraser, Undo2 } from "lucide-react";
import { Circle, GoogleMap, Marker, Polygon, Polyline, useJsApiLoader } from "@react-google-maps/api";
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

// useJsApiLoader mantém um singleton global (@googlemaps/js-api-loader) que
// lança "Loader must not be called again with different options" se receber
// uma googleMapsApiKey diferente entre chamadas — por isso quem chama o hook
// (CercaMapEditorCarregado) só é montado depois que a chave já saiu do
// estado "carregando" (undefined), nunca antes com "" pra só depois trocar.
const CercaMapEditor: React.FC<CercaMapEditorProps> = (props) => {
  const navigate = useNavigate();
  const { apiKey } = props;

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
          onClick={() => navigate("/plataforma-integracoes/google-maps")}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition"
        >
          Ir para Integrações <ExternalLink size={14} />
        </button>
      </div>
    );
  }

  return <CercaMapEditorCarregado {...props} apiKey={apiKey} />;
};

const CercaMapEditorCarregado: React.FC<Omit<CercaMapEditorProps, "apiKey"> & { apiKey: string }> = ({
  apiKey, center, zoom, modoCidadeInteira, tipoDesenho,
  poligono, circuloCentro, circuloRaioMetros, cor, transparencia,
  readOnly = false, onChangePoligono, onChangeCirculo, onAreaChange, onClear,
}) => {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });

  const polygonRef = useRef<google.maps.Polygon | null>(null);
  const polygonPathListeners = useRef<google.maps.MapsEventListener[]>([]);
  const circleRef = useRef<google.maps.Circle | null>(null);

  // A Maps JavaScript API removeu de vez o DrawingManager na v3.65 (ver
  // HeatMapView.tsx/CentralLiveMap.tsx pelo mesmo achado com HeatmapLayer) —
  // sem substituto oficial do Google, o desenho de cerca vira clique-a-clique
  // manual: cada clique no mapa acrescenta um vértice (polígono) ou define
  // centro→raio (círculo); a forma final é confirmada e some do estado local.
  const [draftPoligono, setDraftPoligono] = useState<LatLng[]>([]);
  const [draftCentroCirculo, setDraftCentroCirculo] = useState<LatLng | null>(null);

  // Trocar o tipo de desenho / modo cidade inteira descarta o rascunho — ajuste
  // no próprio render em vez de effect + render extra com o rascunho velho.
  const modoDesenho = `${tipoDesenho}|${modoCidadeInteira}`;
  const [modoDesenhoAnterior, setModoDesenhoAnterior] = useState(modoDesenho);
  if (modoDesenhoAnterior !== modoDesenho) {
    setModoDesenhoAnterior(modoDesenho);
    setDraftPoligono([]);
    setDraftCentroCirculo(null);
  }

  const desenhandoPoligono = !modoCidadeInteira && !readOnly && tipoDesenho === "POLIGONO" && poligono.length === 0;
  const desenhandoCirculo = !modoCidadeInteira && !readOnly && tipoDesenho === "CIRCULO" && !circuloCentro;

  const handleMapClick = (e: google.maps.MapMouseEvent) => {
    const lat = e.latLng?.lat();
    const lng = e.latLng?.lng();
    if (lat == null || lng == null) return;
    if (desenhandoPoligono) {
      setDraftPoligono((pontos) => [...pontos, { lat, lng }]);
    } else if (desenhandoCirculo) {
      if (!draftCentroCirculo) {
        setDraftCentroCirculo({ lat, lng });
      } else {
        const raioMetros = google.maps.geometry.spherical.computeDistanceBetween(
          new google.maps.LatLng(draftCentroCirculo.lat, draftCentroCirculo.lng),
          new google.maps.LatLng(lat, lng)
        );
        onChangeCirculo?.(draftCentroCirculo, Math.max(raioMetros, 10));
        setDraftCentroCirculo(null);
      }
    }
  };

  const concluirPoligono = () => {
    if (draftPoligono.length < 3) return;
    onChangePoligono?.(draftPoligono);
    setDraftPoligono([]);
  };

  const desfazerUltimoPonto = () => setDraftPoligono((pontos) => pontos.slice(0, -1));

  const opacidade = transparencia / 100;
  const shapeOptions = { fillColor: cor, fillOpacity: opacidade, strokeColor: cor, strokeWeight: 2, clickable: !readOnly };

  // Área é derivada da geometria (null = mapa não carregado / cidade inteira — nada a medir).
  const areaKm2Calculada = useMemo(() => {
    if (!isLoaded || modoCidadeInteira) return null;
    let areaM2 = 0;
    if (tipoDesenho === "POLIGONO" && poligono.length >= 3) {
      const path = poligono.map((p) => new google.maps.LatLng(p.lat, p.lng));
      areaM2 = google.maps.geometry.spherical.computeArea(path);
    } else if (tipoDesenho === "CIRCULO" && circuloRaioMetros > 0) {
      areaM2 = Math.PI * circuloRaioMetros * circuloRaioMetros;
    }
    return areaM2 / 1_000_000;
  }, [isLoaded, modoCidadeInteira, tipoDesenho, poligono, circuloRaioMetros]);
  const areaKm2 = areaKm2Calculada ?? 0;

  // Só o aviso ao pai continua em effect (sincroniza com fora do componente).
  const avisarArea = useEffectEvent((km2: number) => onAreaChange?.(km2));
  useEffect(() => {
    if (areaKm2Calculada != null) avisarArea(areaKm2Calculada);
  }, [areaKm2Calculada]);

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

  if (loadError) {
    return <div className="flex h-full items-center justify-center text-sm text-red-300">Não foi possível carregar o Google Maps.</div>;
  }

  if (!isLoaded) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;
  }

  const temGeometria = tipoDesenho === "POLIGONO" ? poligono.length > 0 : !!circuloCentro;

  return (
    <div className="relative h-full w-full">
      <GoogleMap
        mapContainerStyle={MAP_CONTAINER_STYLE}
        center={center}
        zoom={zoom}
        options={{ ...MAP_OPTIONS, draggableCursor: desenhandoPoligono || desenhandoCirculo ? "crosshair" : undefined }}
        onClick={handleMapClick}
      >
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

        {desenhandoPoligono && draftPoligono.length > 0 && (
          <>
            <Polyline path={draftPoligono} options={{ strokeColor: cor, strokeWeight: 2, clickable: false }} />
            {draftPoligono.map((p, idx) => (
              <Marker
                key={idx}
                position={p}
                icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 5, fillColor: cor, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1.5 }}
              />
            ))}
          </>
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

        {desenhandoCirculo && draftCentroCirculo && (
          <Marker
            position={draftCentroCirculo}
            icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: cor, fillOpacity: 1, strokeColor: "#fff", strokeWeight: 1.5 }}
          />
        )}
      </GoogleMap>

      {desenhandoPoligono && (
        <div className="absolute left-3 top-3 flex items-center gap-2 rounded-xl border border-neutral-800 bg-neutral-950/95 px-3.5 py-2.5 text-xs text-neutral-300 shadow-lg backdrop-blur">
          <span>Clique no mapa para adicionar pontos do polígono ({draftPoligono.length} {draftPoligono.length === 1 ? "ponto" : "pontos"}).</span>
          {draftPoligono.length > 0 && (
            <button type="button" onClick={desfazerUltimoPonto} className="inline-flex items-center gap-1 rounded-lg border border-neutral-700 bg-neutral-900 px-2 py-1 font-semibold text-neutral-200 hover:bg-neutral-800">
              <Undo2 size={12} /> Desfazer
            </button>
          )}
          <button
            type="button"
            onClick={concluirPoligono}
            disabled={draftPoligono.length < 3}
            className="rounded-lg bg-[#0055FF] px-2.5 py-1 font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-40"
          >
            Concluir Polígono
          </button>
        </div>
      )}

      {desenhandoCirculo && (
        <div className="absolute left-3 top-3 rounded-xl border border-neutral-800 bg-neutral-950/95 px-3.5 py-2.5 text-xs text-neutral-300 shadow-lg backdrop-blur">
          {draftCentroCirculo ? "Clique novamente para definir o raio." : "Clique no mapa para definir o centro da área."}
        </div>
      )}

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
