import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, RefreshCw } from 'lucide-react';
import { MapBase, DriverMarker } from '../../../../../components/maps';
import api from '../../../../../services/api';

interface OnlineDriver {
  driverId: string;
  lat: number;
  lng: number;
  recordedAt: string;
  name?: string;
}

const MotoristasOnline: React.FC = () => {
  const navigate = useNavigate();
  const [drivers, setDrivers] = useState<OnlineDriver[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchDrivers = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/tracking/drivers/online');
      setDrivers(data.data || []);
    } catch {
      // silently ignore — map shows stale data
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDrivers();
    const timer = setInterval(fetchDrivers, 30_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="p-8 text-white">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center gap-2 mb-6 text-neutral-300 hover:text-white transition"
      >
        <ArrowLeft size={22} />
        <span className="text-sm font-medium">Voltar</span>
      </button>

      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold">Motoristas Online</h1>
          <p className="text-neutral-400 text-sm mt-1">
            {drivers.length} motorista{drivers.length !== 1 ? 's' : ''} ativo{drivers.length !== 1 ? 's' : ''} (últimos 5 min)
          </p>
        </div>
        <button
          onClick={fetchDrivers}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-neutral-800 border border-neutral-700 rounded-lg text-sm hover:bg-neutral-700 transition disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      <div className="rounded-xl overflow-hidden border border-neutral-700">
        <MapBase height="520px">
          {drivers.map((d) => (
            <DriverMarker
              key={d.driverId}
              lat={Number(d.lat)}
              lng={Number(d.lng)}
              driverId={d.driverId}
              driverName={d.name}
              status="ONLINE"
            />
          ))}
        </MapBase>
      </div>
    </div>
  );
};

export default MotoristasOnline;
