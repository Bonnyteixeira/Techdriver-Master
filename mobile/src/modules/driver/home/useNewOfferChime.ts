import { useEffect } from 'react';
import { useAudioPlayer } from 'expo-audio';
import { useDriverStore } from '../store/driver.store';
import { getSoundFile } from '../sounds/soundLibrary';
import { triggerVibration, stopVibration } from '../sounds/vibration';

// Toca em loop enquanto uma oferta de corrida está na tela — pra por
// (Uber/99): o motorista precisa perceber a solicitação mesmo sem olhar pro
// celular. Some (RideOfferScreen.stop()) só quando a oferta é resolvida
// (aceitar/recusar/expirar) ou o card sai de tela. Mesmo mecanismo serve pra
// oferta real e pros cenários simulados (__DEV__, RidesScreen). O som usado é
// o escolhido pelo motorista em SomNotificacaoScreen (useDriverStore,
// persistido no aparelho + backend) — trocar a seleção troca o som na
// próxima oferta, sem precisar reiniciar o app (useAudioPlayer recarrega
// quando `source` muda).
//
// `start`/`stop` blindados com try/catch: o objeto nativo do player pode já
// ter sido liberado por uma corrida de timing entre o unmount do card e uma
// chamada tardia (efeito de limpeza, callback assíncrono do aceitar/recusar)
// — sem isso, expo-audio derruba o app inteiro com "Cannot use shared object
// that was already released" em vez de simplesmente não tocar/parar.
export function useNewOfferChime() {
  const soundId = useDriverStore((s) => s.notificationSoundId);
  const volume = useDriverStore((s) => s.notificationVolume);
  const vibrationMode = useDriverStore((s) => s.vibrationMode);
  const player = useAudioPlayer(getSoundFile(soundId));

  // Seta loop só quando o player É TROCADO (novo som selecionado), não a
  // cada render — mexer na propriedade toda hora era um dos gatilhos da
  // corrida de "shared object already released".
  useEffect(() => {
    try {
      player.loop = true;
    } catch {
      // player pode já ter sido liberado num Fast Refresh / troca rápida — ignora.
    }
  }, [player]);

  // BR-SOUND-007: o volume configurado na Central de Som de Notificação vale
  // pra este alerta real, não só pra prévia da tela de configuração.
  useEffect(() => {
    try {
      player.volume = Math.max(0, Math.min(100, volume)) / 100;
    } catch {
      // idem — player pode já ter sido liberado.
    }
  }, [player, volume]);

  const start = () => {
    try {
      player.seekTo(0);
      player.play();
    } catch {
      // idem — nunca deixa o app quebrar por causa do efeito sonoro.
    }
    // BR-SOUND-008: a vibração acompanha o alerta real de nova oferta.
    triggerVibration(vibrationMode);
  };
  const stop = () => {
    try {
      player.pause();
      player.seekTo(0);
    } catch {
      // já parado/liberado — sem problema, é exatamente o estado que queríamos.
    }
    stopVibration();
  };
  return { start, stop };
}
