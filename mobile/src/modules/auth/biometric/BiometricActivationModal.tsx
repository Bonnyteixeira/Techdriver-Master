import React, { useEffect, useState } from 'react';
import Modal from '@shared/components/Modal';
import { useAuth } from '@core/auth/AuthContext';
import { authService } from '@core/auth/auth.service';
import { biometrics } from '@core/security/biometrics';
import { device } from '@core/security/device';
import { secureStorage } from '@core/storage/secureStore';
import BiometricScanScreen from './BiometricScanScreen';

// Monta uma vez em cada Home (motorista/passageiro) — só se torna visível
// "após o primeiro login realizado com sucesso, ao entrar na Home pela
// primeira vez" (ver AuthContext.justLoggedIn, setado só por login(), nunca
// por biometricLogin()/bootstrap). BIOMETRIC_PROMPT_SEEN garante que, tendo o
// usuário decidido não ativar ou já ativado, o fluxo nunca mais aparece
// automaticamente neste aparelho — ativar depois é sempre possível em
// Configurações → Segurança (SegurancaScreen).
//
// Fluxo (achado real: pedir "Ativar?" ANTES de mostrar que funciona pedia
// uma decisão às cegas — o motorista via um card, sem nenhuma prova de que
// a biometria do aparelho realmente reconhece ele). Agora é: mostra
// funcionando primeiro (câmera real + Face ID/digital do sistema, dentro de
// BiometricScanScreen), só then pergunta, num modal pequeno, se ele quer
// usar isso pra entrar mais rápido da próxima vez.
export default function BiometricActivationModal() {
  const { justLoggedIn, consumeJustLoggedIn, biometricEnabled, setBiometricEnabledLocal } = useAuth();

  const [scanVisible, setScanVisible] = useState(false);
  const [confirmVisible, setConfirmVisible] = useState(false);

  useEffect(() => {
    if (!justLoggedIn) return;
    consumeJustLoggedIn();
    if (biometricEnabled) return;

    (async () => {
      const [available, promptSeen] = await Promise.all([
        biometrics.isAvailable(),
        secureStorage.getBiometricPromptSeen(),
      ]);
      if (available && !promptSeen) setScanVisible(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [justLoggedIn]);

  const handleScanSuccess = () => {
    setScanVisible(false);
    setConfirmVisible(true);
  };

  const handleScanCancel = () => {
    setScanVisible(false);
    secureStorage.setBiometricPromptSeen().catch(() => {});
  };

  const handleConfirmActivate = async () => {
    setConfirmVisible(false);
    try {
      const deviceId = await device.getOrCreateDeviceId();
      const info = device.getInfo();
      await authService.enableBiometric(
        deviceId,
        [info.brand, info.modelName].filter(Boolean).join(' ') || undefined,
        info.osName ? `${info.osName} ${info.osVersion ?? ''}`.trim() : undefined,
      );
      setBiometricEnabledLocal(true);
    } catch {
      // Falha silenciosa — o motorista ainda pode ativar depois em
      // Configurações → Segurança.
    } finally {
      await secureStorage.setBiometricPromptSeen();
    }
  };

  const handleConfirmDismiss = () => {
    setConfirmVisible(false);
    secureStorage.setBiometricPromptSeen().catch(() => {});
  };

  return (
    <>
      <BiometricScanScreen visible={scanVisible} onSuccess={handleScanSuccess} onCancel={handleScanCancel} />

      <Modal
        visible={confirmVisible}
        title="Ativar Login Rápido"
        message="Reconhecemos você com sucesso. Quer usar isso para entrar na TechDriver sem digitar a senha nas próximas vezes?"
        cancelLabel="Agora Não"
        confirmLabel="Ativar"
        onClose={handleConfirmDismiss}
        onConfirm={handleConfirmActivate}
      />
    </>
  );
}
