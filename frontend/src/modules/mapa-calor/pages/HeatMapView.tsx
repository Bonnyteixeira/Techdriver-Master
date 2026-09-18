import React, { useMemo, useState } from 'react';
import { Circle, GoogleMap, InfoWindow, Marker, MarkerClustererF, useJsApiLoader } from '@react-google-maps/api';
import {
  CamadaMarkers,
  FranquiaHeatStats,
  GeoCluster,
  MotoristaMarker,
  PassageiroMarker,
} from '../../../services/mapa-calor.service';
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
  motoristas?: CamadaMarkers<MotoristaMarker>;
  passageiros?: CamadaMarkers<PassageiroMarker>;
  statusMotoristaVisiveis?: Set<string>;
  onSelectFranquia: (franquia: FranquiaHeatStats) => void;
}

// Achado 5 (Gate Final) — 4 buckets operacionais reais, nunca fabricados:
// 🟢 Disponível / 🟡 Em Corrida / 🔵 Em Deslocamento / 🔴 Offline.
const COR_STATUS_OPERACIONAL: Record<string, string> = {
  DISPONIVEL: '#10B981', EM_CORRIDA: '#F59E0B', EM_DESLOCAMENTO: '#3B82F6', OFFLINE: '#9CA3AF',
};
const LABEL_STATUS_OPERACIONAL: Record<string, string> = {
  DISPONIVEL: '🟢 Disponível', EM_CORRIDA: '🟡 Em Corrida', EM_DESLOCAMENTO: '🔵 Em Deslocamento', OFFLINE: '🔴 Offline',
};

const HEAT_POINT_COLOR = '#FF7A00';
function heatRadius(weight: number): number {
  return Math.min(1800, 250 + Math.log2(Math.max(1, weight)) * 180);
}
function heatOpacity(weight: number): number {
  return Math.min(0.32, 0.06 + Math.log2(Math.max(1, weight)) * 0.03);
}

// Clusters geográficos vindos do servidor (escopo de rede / > 12k pontos) —
// raio ∝ √count. Nunca renderiza 100k marcadores individuais.
function clusterRadius(count: number): number {
  return Math.min(9000, 600 + Math.sqrt(count) * 260);
}

const ServerClusters: React.FC<{ clusters: GeoCluster[]; cor: string }> = ({ clusters, cor }) => {
  const [sel, setSel] = useState<GeoCluster | null>(null);
  return (
    <>
      {clusters.map((c, i) => (
        <Circle
          key={`sc${i}`}
          center={{ lat: c.lat, lng: c.lng }}
          radius={clusterRadius(c.count)}
          onClick={() => setSel(c)}
          options={{ fillColor: cor, fillOpacity: 0.22, strokeColor: cor, strokeOpacity: 0.6, strokeWeight: 1, clickable: true, zIndex: 15 }}
        />
      ))}
      {sel && (
        <InfoWindow position={{ lat: sel.lat, lng: sel.lng }} onCloseClick={() => setSel(null)}>
          <div className="text-xs text-neutral-800">
            <p className="font-bold text-sm">{sel.count.toLocaleString('pt-BR')} nesta região</p>
            <p className="text-neutral-500">Aproxime o mapa ou filtre por franquia para ver individualmente.</p>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const HeatMapView: React.FC<HeatMapViewProps> = ({
  apiKey, center, zoom, heatPoints, franquias, motoristas, passageiros, statusMotoristaVisiveis, onSelectFranquia,
}) => {
  const { isLoaded, loadError } = useJsApiLoader({ googleMapsApiKey: apiKey, libraries: GOOGLE_MAPS_LIBRARIES });
  const [hovered, setHovered] = useState<FranquiaHeatStats | null>(null);
  const [motoristaSel, setMotoristaSel] = useState<MotoristaMarker | null>(null);
  const [passageiroSel, setPassageiroSel] = useState<PassageiroMarker | null>(null);

  const motMarkers = useMemo(() => {
    const itens = motoristas?.tipo === 'markers' ? motoristas.itens : [];
    if (!statusMotoristaVisiveis) return itens;
    return itens.filter((m) => statusMotoristaVisiveis.has(m.statusOperacional));
  }, [motoristas, statusMotoristaVisiveis]);
  const paxMarkers = useMemo(() => (passageiros?.tipo === 'markers' ? passageiros.itens : []), [passageiros]);

  if (loadError) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-red-300">
        Não foi possível carregar o Google Maps. Verifique a chave de API configurada.
      </div>
    );
  }
  if (!isLoaded) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">Carregando mapa...</div>;
  }

  return (
    <GoogleMap mapContainerStyle={MAP_CONTAINER_STYLE} center={center} zoom={zoom} options={MAP_OPTIONS}>
      {/* CAMADA — blob de calor (células agregadas do snapshot) */}
      {heatPoints.map((p, idx) => (
        <Circle
          key={`h${idx}`}
          center={{ lat: p.lat, lng: p.lng }}
          radius={heatRadius(p.weight)}
          options={{ fillColor: HEAT_POINT_COLOR, fillOpacity: heatOpacity(p.weight), strokeOpacity: 0, clickable: false, zIndex: 1 }}
        />
      ))}

      {/* CAMADA 1 — 🏢 Franquias (centro operacional) */}
      {franquias.map((franquia) => (
        <React.Fragment key={franquia.tenantId}>
          <Circle
            center={franquia.centro}
            radius={700}
            options={{ fillColor: '#2563EB', fillOpacity: 0.14, strokeColor: '#2563EB', strokeOpacity: 0.5, strokeWeight: 1, clickable: false, zIndex: 5 }}
          />
          <Circle
            center={franquia.centro}
            radius={900}
            onMouseOver={() => setHovered(franquia)}
            onMouseOut={() => setHovered(null)}
            onClick={() => onSelectFranquia(franquia)}
            options={{ fillOpacity: 0, strokeOpacity: 0, clickable: true, zIndex: 10 }}
          />
        </React.Fragment>
      ))}

      {/* CAMADA 3 — 👤 Passageiros */}
      {passageiros?.tipo === 'clusters' && <ServerClusters clusters={passageiros.clusters} cor="#A855F7" />}
      {paxMarkers.length > 0 && (
        <MarkerClustererF options={{ maxZoom: 15 }}>
          {(clusterer) => (
            <>
              {paxMarkers.map((p, idx) => (
                <Marker
                  key={`p${idx}`}
                  position={{ lat: p.lat, lng: p.lng }}
                  clusterer={clusterer}
                  onClick={() => setPassageiroSel(p)}
                  icon={{ path: google.maps.SymbolPath.CIRCLE, scale: 5, fillColor: '#A855F7', fillOpacity: 0.9, strokeColor: '#fff', strokeWeight: 1 }}
                />
              ))}
            </>
          )}
        </MarkerClustererF>
      )}

      {/* CAMADA 2 — 🚗 Motoristas */}
      {motoristas?.tipo === 'clusters' && <ServerClusters clusters={motoristas.clusters} cor="#10B981" />}
      {motMarkers.length > 0 && (
        <MarkerClustererF options={{ maxZoom: 15 }}>
          {(clusterer) => (
            <>
              {motMarkers.map((m, idx) => (
                <Marker
                  key={`m${idx}`}
                  position={{ lat: m.lat, lng: m.lng }}
                  clusterer={clusterer}
                  onClick={() => setMotoristaSel(m)}
                  icon={{
                    path: 'M -8 0 a 8 8 0 1 0 16 0 a 8 8 0 1 0 -16 0 M -4 -1 l 2 -4 l 4 0 l 2 4 z',
                    scale: 1,
                    fillColor: COR_STATUS_OPERACIONAL[m.statusOperacional] ?? '#9CA3AF',
                    fillOpacity: 1,
                    strokeColor: '#fff',
                    strokeWeight: 1.5,
                    anchor: new google.maps.Point(0, 0),
                  }}
                />
              ))}
            </>
          )}
        </MarkerClustererF>
      )}

      {hovered && (
        <InfoWindow position={hovered.centro} onCloseClick={() => setHovered(null)}>
          <div className="text-xs text-neutral-800 space-y-1 min-w-[160px]">
            <p className="font-bold text-sm">🏢 {hovered.nome}</p>
            <p>Corridas: <strong>{hovered.corridas.toLocaleString('pt-BR')}</strong></p>
            <p>Finalizadas: <strong>{hovered.finalizadas.toLocaleString('pt-BR')}</strong></p>
            <p>Canceladas: <strong>{hovered.canceladas.toLocaleString('pt-BR')}</strong></p>
            {hovered.horariosPico[0] && <p>Pico: <strong>{hovered.horariosPico[0]}</strong></p>}
          </div>
        </InfoWindow>
      )}

      {motoristaSel && (
        <InfoWindow position={{ lat: motoristaSel.lat, lng: motoristaSel.lng }} onCloseClick={() => setMotoristaSel(null)}>
          <div className="text-xs text-neutral-800 space-y-0.5 min-w-[150px]">
            <p className="font-bold text-sm">🚗 {motoristaSel.nome}</p>
            <p>Status: <strong>{LABEL_STATUS_OPERACIONAL[motoristaSel.statusOperacional] ?? motoristaSel.statusOperacional}</strong></p>
            {motoristaSel.categoria && <p>Categoria: <strong>{motoristaSel.categoria}</strong></p>}
            {motoristaSel.cidade && <p>Cidade: <strong>{motoristaSel.cidade}</strong></p>}
          </div>
        </InfoWindow>
      )}

      {passageiroSel && (
        <InfoWindow position={{ lat: passageiroSel.lat, lng: passageiroSel.lng }} onCloseClick={() => setPassageiroSel(null)}>
          <div className="text-xs text-neutral-800 space-y-0.5 min-w-[150px]">
            <p className="font-bold text-sm">👤 {passageiroSel.nome}</p>
            {passageiroSel.cidade && <p>Cidade: <strong>{passageiroSel.cidade}</strong></p>}
          </div>
        </InfoWindow>
      )}
    </GoogleMap>
  );
};

export default HeatMapView;
