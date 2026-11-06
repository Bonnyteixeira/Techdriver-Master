import { useState } from 'react';
import { Linking } from 'react-native';
import { RideAcceptedDto, CorridaMensagemTexto } from '../types/rideAccepted.types';
import { rideAcceptedService } from '../services/rideAccepted.service';
import { AppNavegacao, alvoNavegacao, urlNavegacao } from './navegacao';

export type QuickActionsSheet = 'mensagens' | 'navegar' | null;

// Card 02 — Corrida Aceita. Ações rápidas (Chat/Ligar/Mensagem Rápida/Navegar)
// vivem num hook único, chamado uma vez em RideAcceptedContainer, pra que os
// botões de dentro do card E os botões flutuantes pós-recolhimento (mesma
// tela, estados diferentes) disparem exatamente as mesmas ações — sem
// duplicar a lógica de envio/navegação em dois lugares.
export function useRideQuickActions(ride: RideAcceptedDto | null) {
  const [sheet, setSheet] = useState<QuickActionsSheet>(null);
  const [enviando, setEnviando] = useState<CorridaMensagemTexto | null>(null);
  const [enviado, setEnviado] = useState<CorridaMensagemTexto | null>(null);

  const handleLigar = () => {
    if (!ride?.passageiro.phone) return;
    Linking.openURL(`tel:${ride.passageiro.phone}`).catch(() => {});
  };

  const handleEnviarMensagem = async (texto: CorridaMensagemTexto) => {
    if (!ride || enviando) return;
    setEnviando(texto);
    try {
      await rideAcceptedService.enviarMensagemRapida(ride.corridaId, texto);
      setEnviado(texto);
      setTimeout(() => { setSheet(null); setEnviado(null); }, 900);
    } catch {
      // Falha isolada de rede — o motorista pode tentar de novo, sem travar a tela.
    } finally {
      setEnviando(null);
    }
  };

  // F5-08 — o alvo acompanha a fase: embarque → próxima parada → destino.
  const alvo = ride ? alvoNavegacao(ride) : null;
  const handleNavegar = (app: AppNavegacao) => {
    if (!alvo) return;
    Linking.openURL(urlNavegacao(alvo, app)).catch(() => {});
    setSheet(null);
  };

  return { sheet, setSheet, enviando, enviado, handleLigar, handleEnviarMensagem, handleNavegar, alvoNavegacao: alvo };
}

export type RideQuickActions = ReturnType<typeof useRideQuickActions>;
