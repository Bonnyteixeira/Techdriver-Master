import { useCallback, useEffect, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AcaoPendente, RelatorioProcessamento, TipoAcao, enfileirar, lerFila, processarFila } from './filaAcoesCorrida';

// T-03 — liga a fila persistida (filaAcoesCorrida.ts) ao NetInfo: mostra se
// está sem rede e reenvia as ações pendentes assim que a conexão volta (e ao
// montar, para o que ficou de uma sessão anterior).
export function useFilaOffline(
  executar: (acao: AcaoPendente) => Promise<unknown>,
  aoProcessar?: (r: RelatorioProcessamento) => void,
) {
  const [offline, setOffline] = useState(false);
  const [pendentes, setPendentes] = useState<AcaoPendente[]>([]);
  const executarRef = useRef(executar);
  executarRef.current = executar;
  const aoProcessarRef = useRef(aoProcessar);
  aoProcessarRef.current = aoProcessar;
  const processando = useRef(false);

  const processar = useCallback(async () => {
    if (processando.current) return;
    processando.current = true;
    try {
      const r = await processarFila(AsyncStorage, (a) => executarRef.current(a));
      setPendentes(r.pendentes);
      if (r.enviadas.length || r.recusadas.length) aoProcessarRef.current?.(r);
    } finally {
      processando.current = false;
    }
  }, []);

  useEffect(() => {
    void lerFila(AsyncStorage).then((f) => { setPendentes(f); if (f.length) void processar(); });
    const parar = NetInfo.addEventListener((estado) => {
      const conectado = estado.isConnected !== false && estado.isInternetReachable !== false;
      setOffline(!conectado);
      if (conectado) void processar();
    });
    return () => parar();
  }, [processar]);

  const guardar = useCallback(async (corridaId: string, tipo: TipoAcao, payload: Record<string, unknown>) => {
    setPendentes(await enfileirar(AsyncStorage, { corridaId, tipo, payload }));
  }, []);

  return { offline, pendentes, guardar, processar };
}
