import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAppStore } from '@store/app.store';
import { gpsSegundoPlano, cancelarAlertasDeOferta } from '../services/gpsSegundoPlano';

// P0-17 / RN-072 — liga o GPS em segundo plano enquanto o motorista está
// Online e desliga ao ficar Offline (ou ao sair da sessão de motorista: este
// componente desmonta e para a tarefa). Montado uma vez, fora do Stack
// (AppNavigator), ao lado do overlay de oferta.
export default function GpsSegundoPlanoController() {
  const isOnline = useAppStore((s) => s.isOnline);

  useEffect(() => {
    if (!isOnline) {
      void gpsSegundoPlano.parar();
      return undefined;
    }
    void gpsSegundoPlano.iniciar().catch(() => false);
    return undefined;
  }, [isOnline]);

  useEffect(() => () => { void gpsSegundoPlano.parar(); }, []);

  // Voltou para o app: as repetições do alerta de oferta param de tocar (o
  // overlay da oferta assume em primeiro plano).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (estado) => { if (estado === 'active') void cancelarAlertasDeOferta(); });
    return () => sub.remove();
  }, []);

  return null;
}
