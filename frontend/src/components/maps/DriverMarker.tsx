import React from 'react';
import { Marker, Popup } from 'react-leaflet';
import L from 'leaflet';

const onlineIcon = L.divIcon({
  className: '',
  html: `<div style="width:14px;height:14px;background:#22c55e;border:2px solid white;border-radius:50%;box-shadow:0 0 6px #22c55e88"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const offlineIcon = L.divIcon({
  className: '',
  html: `<div style="width:14px;height:14px;background:#6b7280;border:2px solid white;border-radius:50%"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

const busyIcon = L.divIcon({
  className: '',
  html: `<div style="width:14px;height:14px;background:#f59e0b;border:2px solid white;border-radius:50%;box-shadow:0 0 6px #f59e0b88"></div>`,
  iconSize: [14, 14],
  iconAnchor: [7, 7],
});

type DriverStatus = 'ONLINE' | 'OFFLINE' | 'OCUPADO';

interface DriverMarkerProps {
  lat: number;
  lng: number;
  driverId: string;
  driverName?: string;
  status?: DriverStatus;
}

const iconMap: Record<DriverStatus, L.DivIcon> = {
  ONLINE: onlineIcon,
  OFFLINE: offlineIcon,
  OCUPADO: busyIcon,
};

const DriverMarker: React.FC<DriverMarkerProps> = ({
  lat, lng, driverId, driverName, status = 'ONLINE',
}) => {
  return (
    <Marker position={[lat, lng]} icon={iconMap[status]}>
      <Popup>
        <div style={{ minWidth: 140 }}>
          <strong>{driverName || 'Motorista'}</strong>
          <br />
          <span style={{ fontSize: 11, color: '#6b7280' }}>ID: {driverId.slice(0, 8)}…</span>
          <br />
          <span style={{
            display: 'inline-block', marginTop: 4,
            padding: '2px 8px', borderRadius: 9999, fontSize: 11,
            background: status === 'ONLINE' ? '#dcfce7' : status === 'OCUPADO' ? '#fef3c7' : '#f3f4f6',
            color: status === 'ONLINE' ? '#15803d' : status === 'OCUPADO' ? '#b45309' : '#374151',
          }}>
            {status}
          </span>
        </div>
      </Popup>
    </Marker>
  );
};

export default DriverMarker;
