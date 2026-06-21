import React, { createContext, useCallback, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import * as SecureStore from 'expo-secure-store';
import { corridasService } from '../services/corridas.service';
import type { Corrida, Coordenada, CategoriaCorrida, FormaPagamento } from '../types';
import { extrairMensagemErro } from '../services/api';

interface CorridaContextData {
  corridaAtual: Corrida | null;
  carregando: boolean;
  erro: string | null;
  solicitarCorrida: (dados: SolicitarDados) => Promise<void>;
  cancelarCorrida: (motivo: string) => Promise<void>;
  aceitarCorrida: (id: string) => Promise<void>;
  recusarCorrida: (id: string) => Promise<void>;
  iniciarCorrida: (id: string) => Promise<void>;
  finalizarCorrida: (id: string) => Promise<void>;
  limparCorrida: () => void;
  limparErro: () => void;
}

interface SolicitarDados {
  origemCoordenadas: Coordenada;
  origemNome: string;
  destinoCoordenadas: Coordenada;
  destinoNome: string;
  categoria: CategoriaCorrida;
  formaPagamento: FormaPagamento;
}

export const CorridaContext = createContext<CorridaContextData>({} as CorridaContextData);

const WS_URL = process.env.EXPO_PUBLIC_WS_URL ?? 'http://localhost:3001';

export function CorridaProvider({ children }: { children: React.ReactNode }) {
  const [corridaAtual, setCorridaAtual] = useState<Corrida | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Conecta ao WebSocket com o token JWT
  useEffect(() => {
    void conectarSocket();
    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  const conectarSocket = async () => {
    const token = await SecureStore.getItemAsync('access_token');
    if (!token) return;

    const socket = io(WS_URL, {
      auth: { token },
      transports: ['websocket'],
      reconnection: true,
      reconnectionDelay: 2000,
    });

    socket.on('ride.updated', (corrida: Corrida) => {
      setCorridaAtual(corrida);
    });

    socket.on('ride.cancelled', () => {
      setCorridaAtual(null);
    });

    socket.on('driver.location', (loc: Coordenada) => {
      setCorridaAtual(prev =>
        prev ? { ...prev, localizacaoMotorista: loc } : prev,
      );
    });

    socketRef.current = socket;
  };

  const solicitarCorrida = useCallback(async (dados: SolicitarDados) => {
    try {
      setErro(null);
      setCarregando(true);
      const corrida = await corridasService.solicitar(dados);
      setCorridaAtual(corrida);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    } finally {
      setCarregando(false);
    }
  }, []);

  const cancelarCorrida = useCallback(async (motivo: string) => {
    if (!corridaAtual) return;
    try {
      setErro(null);
      await corridasService.cancelar(corridaAtual.id, motivo);
      setCorridaAtual(null);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    }
  }, [corridaAtual]);

  const aceitarCorrida = useCallback(async (id: string) => {
    try {
      setErro(null);
      const corrida = await corridasService.aceitar(id);
      setCorridaAtual(corrida);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    }
  }, []);

  const recusarCorrida = useCallback(async (id: string) => {
    try {
      await corridasService.recusar(id);
    } catch (e) {
      setErro(extrairMensagemErro(e));
    }
  }, []);

  const iniciarCorrida = useCallback(async (id: string) => {
    try {
      setErro(null);
      const corrida = await corridasService.iniciar(id);
      setCorridaAtual(corrida);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    }
  }, []);

  const finalizarCorrida = useCallback(async (id: string) => {
    try {
      setErro(null);
      const corrida = await corridasService.finalizar(id);
      setCorridaAtual(corrida);
    } catch (e) {
      setErro(extrairMensagemErro(e));
      throw e;
    }
  }, []);

  const limparCorrida = useCallback(() => setCorridaAtual(null), []);
  const limparErro = useCallback(() => setErro(null), []);

  return (
    <CorridaContext.Provider
      value={{
        corridaAtual,
        carregando,
        erro,
        solicitarCorrida,
        cancelarCorrida,
        aceitarCorrida,
        recusarCorrida,
        iniciarCorrida,
        finalizarCorrida,
        limparCorrida,
        limparErro,
      }}
    >
      {children}
    </CorridaContext.Provider>
  );
}
