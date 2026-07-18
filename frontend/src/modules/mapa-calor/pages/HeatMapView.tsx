import React, { useMemo, useState } from 'react';
import { Circle, GoogleMap, HeatmapLayer, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import { RegiaoStats } from './data';
import { GOOGLE_MAPS_LIBRARIES } from '../../../lib/googleMapsLibraries';

const MAP_CONTAINER_STYLE: React.CSSProperties = { width: '100%', height: '100%' };

const MAP_OPTIONS: google.maps.MapOptions = {
  zoomControl: true,
  mapTypeControl: true,
  streetViewControl: true,
  fullscreenControl: true,
  disableDoubleClickZoom: false,
};

export interface HeatMapViewProps {
  apiKey: string;
  center: { lat: number; lng: number };
  zoom: number;
  heatPoints: { lat: number; lng: number; weight: number }[];
  regioes: RegiaoStats[];
  onSelectRegiao: (regiao: RegiaoStats) => void;
}

const GRADIENT = [
  'rgba(0, 85, 255, 0)',
  'rgba(0, 85, 255, 1)',
  'rgba(0, 200, 150, 1)',
  'rgba(255, 221, 0, 1)',
  'rgba(255, 140, 0, 1)',
  'rgba(255, 0, 0, 1)',
];

const HeatMapView: React.FC<HeatMapViewProps> = ({ apiKey, center, zoom, heatPoints, regioes, onSelectRegiao }) => {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [hovered, setHovered] = useState<RegiaoStats | null>(null);

  const weightedData = useMemo(
    () =>
      isLoaded
        ? heatPoints.map((p) => ({ location: new google.maps.LatLng(p.lat, p.lng), weight: p.weight }))
        : [],
    [isLoaded, heatPoints]
  );

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-red-300">
        Não foi possível carregar o Google Maps. Verifique a chave de API configurada.
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-neutral-400">
        Carregando mapa...
      </div>
    );
  }

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={center} zoom={zoom} options={MAP_OPTIONS}>
      <HeatmapLayer
        data={weightedData}
        options={{ gradient: GRADIENT, radius: 40, opacity: 0.75, dissipating: true }}
      />

      {regioes.map((regiao) => (
        <Circle
          key={regiao.id}
          center={{ lat: regiao.lat, lng: regiao.lng }}
          radius={900}
          onMouseOver={() => setHovered(regiao)}
          onMouseOut={() => setHovered(null)}
          onClick={() => onSelectRegiao(regiao)}
          options={{ fillOpacity: 0, strokeOpacity: 0, clickable: true, zIndex: 10 }}
        />
      ))}

      {hovered && (
        <InfoWindow position={{ lat: hovered.lat, lng: hovered.lng }} onCloseClick={() => setHovered(null)}>
          <div className="text-xs text-neutral-800 space-y-1 min-w-[160px]">
            <p className="font-bold text-sm">{hovered.nome}</p>
            <p>Corridas: <strong>{hovered.corridas.toLocaleString('pt-BR')}</strong></p>
            <p>Finalizadas: <strong>{hovered.finalizadas.toLocaleString('pt-BR')}</strong></p>
            <p>Canceladas: <strong>{hovered.canceladas.toLocaleString('pt-BR')}</strong></p>
            <p>Categoria mais usada: <strong>{Object.entries(hovered.categorias).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—'}</strong></p>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default HeatMapView;
