import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';
import { navigationRef, navegarNoApp } from '@navigation/navigationRef';
import { CorridaAtiva, decidirRetomada } from './retomada';

// P0-19 / RN-073 / TELA-30 — ao abrir o app (e a cada volta do segundo
// plano), pergunta ao servidor se há corrida em curso e leva o passageiro ou
// o motorista de volta a ela. Antes, fechar o app no meio da corrida deixava
// o passageiro na Home sem acompanhamento e o motorista sem os botões de
// "Cheguei/Iniciar/Finalizar". Montado fora do Stack (AppNavigator), só numa
// sessão de app já liberada (termos, biometria, primer).
export default function ActiveRideResumeGate() {
  const consultando = useRef(false);

  useEffect(() => {
    const verificar = async () => {
      if (consultando.current || !navigationRef.isReady()) return;
      consultando.current = true;
      try {
        const { data } = await api.get(Endpoints.CORRIDA_MINHA_ATIVA);
        const destino = decidirRetomada((data?.data ?? null) as CorridaAtiva | null, (navigationRef.getCurrentRoute() as { name?: string } | undefined)?.name);
        // navegarNoApp: este gate vive fora dos navegadores da sessão; no React
        // Navigation 7 o navigate na raiz não desce às telas filhas e a
        // retomada não abria a corrida.
        if (destino) navegarNoApp(destino.rota, destino.params);
      } catch {
        // sem rede — a próxima volta ao primeiro plano tenta de novo
      } finally {
        consultando.current = false;
      }
    };
    // Pequena espera: o navigator da sessão precisa ter montado a Home.
    const t = setTimeout(() => { void verificar(); }, 600);
    const sub = AppState.addEventListener('change', (estado) => { if (estado === 'active') void verificar(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, []);

  return null;
}
