import React, { useEffect, useState } from 'react';
import { Modal } from '@shared/components';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';

// Monta uma vez em cada Home (motorista/passageiro) — só se torna visível
// "após o primeiro login realizado com sucesso, ao entrar na Home pela
// primeira vez" (ver AuthContext.justLoggedIn, setado só por login(), nunca
// por biometricLogin()/bootstrap). BIOMETRIC_PROMPT_SEEN garante que, tendo o
// usuário decidido "Agora Não" ou ativado, o modal nunca mais aparece
// automaticamente neste aparelho — ativar depois é sempre possível em
// Configurações → Segurança (SecuritySettingsScreen).
export default function BiometricActivationModal() {
  const { justLoggedIn, consumeJustLoggedIn, biometricEnabled, setBiometricEnabledLocal } = useAuth();
  const [visible, setVisible] = useState(false);
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!justLoggedIn) return;
    consumeJustLoggedIn();
    if (biometricEnabled) return;

    (async () => {
      const [available, promptSeen] = await Promise.all([
        biometrics.isAvailable(),
        secureStorage.getBiometricPromptSeen(),
      ]);
      if (available && !promptSeen) setVisible(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justLoggedIn]);

  const handleDismiss = () => {
    setVisible(false);
    secureStorage.setBiometricPromptSeen().catch(() => {});
  };

  const handleActivate = async () => {
    if (confirming) return;
    setConfirming(true);
    try {
      const ok = await biometrics.authenticate('Confirme sua identidade para ativar a biometria');
      if (!ok) return;
      const deviceId = await device.getOrCreateDeviceId();
      await authService.enableBiometric(deviceId);
      setBiometricEnabledLocal(true);
      setVisible(false);
      await secureStorage.setBiometricPromptSeen();
    } catch {
      // Falha silenciosa — o modal continua aberto, usuário pode tentar de
      // novo ou tocar "Agora Não".
    } finally {
      setConfirming(false);
    }
  };

  return (
    <Modal
      visible={visible}
      title="Acesso Rápido e Seguro"
      message="Deseja utilizar biometria para acessar sua conta de forma mais rápida e segura nas próximas vezes?"
      cancelLabel="Agora Não"
      confirmLabel={confirming ? 'Confirmando...' : 'Ativar Biometria'}
      onClose={handleDismiss}
      onConfirm={handleActivate}
    />
  );
}
