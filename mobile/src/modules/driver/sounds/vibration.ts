import { Vibration } from 'react-native';

// Vibração dos alertas (Central de Som de Notificação, BR-SOUND-008) — usa
// só a API nativa `Vibration` do RN (sem expo-haptics: não é dependência do
// projeto hoje, e o padrão on/off/pattern já cobre as 4 intensidades pedidas
// sem precisar de um pacote novo).
export type VibrationMode = 'off' | 'short' | 'medium' | 'strong';

export const VIBRATION_MODES: VibrationMode[] = ['off', 'short', 'medium', 'strong'];

export const DEFAULT_VIBRATION_MODE: VibrationMode = 'medium';

// Padrões em ms: [espera, vibra, espera, vibra, ...]. 'strong' repete o
// pulso pra ficar perceptível mesmo com o celular no bolso.
const PATTERNS: Record<VibrationMode, number[] | null> = {
  off: null,
  short: [0, 150],
  medium: [0, 300, 100, 300],
  strong: [0, 450, 120, 450, 120, 450],
};

export function triggerVibration(mode: VibrationMode) {
  const pattern = PATTERNS[mode];
  if (!pattern) return;
  Vibration.vibrate(pattern);
}

export function stopVibration() {
  Vibration.cancel();
}
