import React, { useState } from 'react';
import { Circle, GoogleMap, InfoWindow, useJsApiLoader } from '@react-google-maps/api';
import { FranquiaHeatStats } from '../../../services/mapa-calor.service';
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
  franquias: FranquiaHeatStats[];
  onSelectFranquia: (franquia: FranquiaHeatStats) => void;
}

// A Maps JavaScript API removeu de vez o HeatmapLayer (visualization) na v3.65
// (https://developers.google.com/maps/deprecations) — não é opcional, `new
// HeatmapLayer(...)` lança em runtime. Como no dado real toda corrida pesa o
// mesmo (weight sempre 1, ver CorridasService.getHeatmapData), a densidade
// aqui vem só da sobreposição visual de círculos translúcidos — cada corrida
// próxima soma opacidade e "esquenta" a região, sem depender da API removida.
const HEAT_POINT_RADIUS_METERS = 350;
const HEAT_POINT_COLOR = '#FF7A00';

const HeatMapView: React.FC<HeatMapViewProps> = ({ apiKey, center, zoom, heatPoints, franquias, onSelectFranquia }) => {
  const { isLoaded, loadError } = useJsApiLoader({
    googleMapsApiKey: apiKey,
    libraries: GOOGLE_MAPS_LIBRARIES,
  });
  const [hovered, setHovered] = useState<FranquiaHeatStats | null>(null);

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
      {heatPoints.map((p, idx) => (
        <Circle
          key={idx}
          center={{ lat: p.lat, lng: p.lng }}
          radius={HEAT_POINT_RADIUS_METERS}
          options={{ fillColor: HEAT_POINT_COLOR, fillOpacity: 0.1, strokeOpacity: 0, clickable: false }}
        />
      ))}

      {franquias.map((franquia) => (
        <Circle
          key={franquia.tenantId}
          center={franquia.centro}
          radius={900}
          onMouseOver={() => setHovered(franquia)}
          onMouseOut={() => setHovered(null)}
          onClick={() => onSelectFranquia(franquia)}
          options={{ fillOpacity: 0, strokeOpacity: 0, clickable: true, zIndex: 10 }}
        />
      ))}

      {hovered && (
        <InfoWindow position={hovered.centro} onCloseClick={() => setHovered(null)}>
          <div className="text-xs text-neutral-800 space-y-1 min-w-[160px]">
            <p className="font-bold text-sm">{hovered.nome}</p>
            <p>Corridas: <strong>{hovered.corridas.toLocaleString('pt-BR')}</strong></p>
            <p>Finalizadas: <strong>{hovered.finalizadas.toLocaleString('pt-BR')}</strong></p>
            <p>Canceladas: <strong>{hovered.canceladas.toLocaleString('pt-BR')}</strong></p>
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default HeatMapView;
