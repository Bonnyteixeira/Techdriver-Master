import { useEffect, useRef } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useDriverStore } from '../store/driver.store';
import { getSoundFile } from '../sounds/soundLibrary';
import { triggerVibration, stopVibration } from '../sounds/vibration';
import { REPEAT_COUNT, SAFETY_TIMEOUT_MS } from '../sounds/repeat';

// Toca em loop enquanto uma oferta de corrida está na tela — pra por
// (Uber/99): o motorista precisa perceber a solicitação mesmo sem olhar pro
// celular. Some (RideOfferScreen.stop()) só quando a oferta é resolvida
// (aceitar/recusar/expirar) ou o card sai de tela. Mesmo mecanismo serve pra
// oferta real e pros cenários simulados (__DEV__, RidesScreen). BR-SOUND-003:
// usa `newRideSoundId` (dedicado), não o `notificationSoundId` geral — trocar
// qualquer um dos dois troca o som na próxima oferta, sem precisar reiniciar
// o app (useAudioPlayer recarrega quando `source` muda).
//
// `start`/`stop` blindados com try/catch: o objeto nativo do player pode já
// ter sido liberado por uma corrida de timing entre o unmount do card e uma
// chamada tardia (efeito de limpeza, callback assíncrono do aceitar/recusar)
// — sem isso, expo-audio derruba o app inteiro com "Cannot use shared object
// that was already released" em vez de simplesmente não tocar/parar.
export function useNewOfferChime() {
  const soundId = useDriverStore((s) => s.newRideSoundId);
  const volume = useDriverStore((s) => s.notificationVolume);
  const vibrationMode = useDriverStore((s) => s.vibrationMode);
  const repeatMode = useDriverStore((s) => s.repeatMode);
  const player = useAudioPlayer(getSoundFile(soundId));
  const status = useAudioPlayerStatus(player);

  const playsRemaining = useRef(0);
  const safetyTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(false);

  // BR-SOUND-010 — 'until_interaction' usa loop nativo (repetição "infinita"
  // de verdade não existe: o timeout de segurança abaixo sempre para). Pros
  // modos contados (1x/2x/3x), o loop nativo fica desligado e a repetição é
  // manual: cada vez que o player termina, `playsRemaining` decide se toca
  // de novo — não dá pra contar "voltas" de um `loop=true` no expo-audio.
  useEffect(() => {
    try {
      player.loop = repeatMode === 'until_interaction';
    } catch {
      // player pode já ter sido liberado num Fast Refresh / troca rápida — ignora.
    }
  }, [player, repeatMode]);

  useEffect(() => {
    try {
      player.volume = Math.max(0, Math.min(100, volume)) / 100;
    } catch {
      // idem — player pode já ter sido liberado.
    }
  }, [player, volume]);

  // Replay manual para os modos contados — dispara quando o player termina
  // (didJustFinish) e ainda restam repetições.
  useEffect(() => {
    if (!active.current) return;
    if (repeatMode === 'until_interaction') return;
    if (status.didJustFinish && playsRemaining.current > 0) {
      playsRemaining.current -= 1;
      try {
        player.seekTo(0);
        player.play();
      } catch {
        // idem — player pode já ter sido liberado.
      }
    }
  }, [status.didJustFinish, repeatMode, player]);

  const clearSafetyTimeout = () => {
    if (safetyTimeout.current) { clearTimeout(safetyTimeout.current); safetyTimeout.current = null; }
  };

  const start = () => {
    active.current = true;
    playsRemaining.current = Math.max(0, REPEAT_COUNT[repeatMode] - 1);
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // idem — nunca deixa o app quebrar por causa do efeito sonoro.
    }
    // BR-SOUND-008: a vibração acompanha o alerta real de nova oferta.
    triggerVibration(vibrationMode);
    // BR-SOUND-010: mesmo em 'until_interaction', nunca toca indefinidamente.
    clearSafetyTimeout();
    safetyTimeout.current = setTimeout(stop, SAFETY_TIMEOUT_MS);
  };
  const stop = () => {
    active.current = false;
    clearSafetyTimeout();
    try {
      player.pause();
      player.seekTo(0);
    } catch {
      // já parado/liberado — sem problema, é exatamente o estado que queríamos.
    }
    stopVibration();
  };

  useEffect(() => () => clearSafetyTimeout(), []);

  return { start, stop };
}
