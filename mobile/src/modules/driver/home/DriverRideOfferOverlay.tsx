import React, { useCallback } from 'react';
import { Routes } from '@navigation/routes';
import { navegarNoApp } from '@navigation/navigationRef';
import { useDriverStore } from '../store/driver.store';
import { useIncomingRideOffer } from './useIncomingRideOffer';
import RideOfferScreen from '../components/RideOfferScreen';

// Fonte única de verdade pra oferta REAL de corrida — montado uma vez em
// AppNavigator, fora do Stack.Navigator (mesmo padrão de GlobalDevNavBar.tsx).
//
// Antes disso, HomeScreen e RidesScreen cada uma chamava useIncomingRideOffer()
// e renderizava sua própria tela de oferta pra oferta real. Como o React
// Navigation (native-stack) NÃO desmonta a tela anterior ao empilhar uma nova,
// as duas ficavam montadas ao mesmo tempo — duas instâncias de useAudioPlayer
// disputando o mesmo som, causando "Cannot use shared object that was already
// released" ao pausar/trocar de som. Com um único ponto de montagem, só existe
// uma instância do player, não importa em qual tela o motorista esteja.
//
// Simulação (RidesScreen, __DEV__, "Simular nova solicitação") continua local
// à tela — usa estado próprio (simIndex), nunca este componente nem
// incomingRideOffer global, então não conflita com isto.
export default function DriverRideOfferOverlay() {
  useIncomingRideOffer();
  const incomingRideOffer = useDriverStore((s) => s.incomingRideOffer);
  const setIncomingRideOffer = useDriverStore((s) => s.setIncomingRideOffer);

  // useCallback: RideOfferScreen também guarda esta função numa ref pra não
  // reiniciar seu efeito de som a cada re-render — mas manter a identidade
  // estável aqui, na origem, evita o problema de raiz em vez de só absorvê-lo.
  //
  // `navigationRef.isReady()` já foi visto falso bem no instante do aceite
  // (relato real: motorista aceitava e voltava direto pra Home, sem NENHUMA
  // tela do fluxo pós-aceite aparecer) — antes disso, `navigate` só rodava
  // se já estivesse pronto NAQUELE exato tick, sem tentar de novo. Com
  // retry curto (até 2s, checando a cada 150ms), cobre esse instante inicial
  // sem exigir que o motorista aceite de novo.
  // Causa raiz do mesmo relato (2026-11-17): o overlay vive FORA do
  // DriverNavigator, e no React Navigation 7 `navigationRef.navigate` na raiz
  // não desce mais aos navegadores filhos — a ação era descartada em silêncio.
  // navegarNoApp() navega até a raiz aninhada ativa (DriverRoot) com a tela filha.
  const handleResolved = useCallback((result: 'accepted' | 'declined' | 'expired') => {
    setIncomingRideOffer(null);
    if (result !== 'accepted') return;

    let attempts = 0;
    const tryNavigate = () => {
      if (navegarNoApp(Routes.DRIVER_RIDE_ACTIVE)) return;
      attempts += 1;
      if (attempts < 14) setTimeout(tryNavigate, 150); // ~2s de tentativas
    };
    tryNavigate();
  }, [setIncomingRideOffer]);

  if (!incomingRideOffer) return null;

  return <RideOfferScreen offer={incomingRideOffer} onResolved={handleResolved} />;
}
