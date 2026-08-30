import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';
import { useDriverRegistrationStore } from '@modules/driver-registration/driverRegistration.store';
import { usePassengerRegistrationStore } from '@modules/passenger-registration/passengerRegistration.store';

export default function ProfileSelectionScreen() {
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const { setPendingRole, setOnboardingDone } = useAppStore();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  // Começar um cadastro aqui sempre deve ser uma folha em branco. O wizard
  // de motorista persiste o rascunho em AsyncStorage pra sobreviver ao
  // fechamento do app (pensado pra retomar um cadastro interrompido), mas
  // essa mesma persistência fazia um cadastro NOVO reabrir com os dados do
  // cadastro anterior (nome, endereço, veículo, documentos...) — já que essa
  // tela sempre reinicia o wizard na Etapa 01 (Foto), nunca de fato usa o
  // "currentStep" salvo pra retomar de onde parou, então manter os campos
  // antigos preenchidos não ajudava a retomar nada, só confundia. Reset do
  // passageiro é só por simetria/segurança — aquela store não persiste, mas
  // dentro da MESMA sessão (sem fechar o app) o mesmo objeto em memória
  // sobrevive entre tentativas.
  const chooseRole = (role: 'passenger' | 'driver') => {
    if (role === 'driver') useDriverRegistrationStore.getState().reset();
    else usePassengerRegistrationStore.getState().reset();
    setPendingRole(role);
    setOnboardingDone(true);
  };

  // Quem já tem conta (motorista ou passageiro) não deve ser forçado a
  // repetir um cadastro inteiro só pra logar — antes deste link a única
  // saída daqui era um dos dois cadastros completos (ver AuthNavigator: o
  // initialRoute do stack de Auth é escolhido por pendingRole, e nenhuma
  // tela de cadastro do motorista tinha link de volta pro Login).
  const goToLogin = () => {
    setPendingRole(null);
    setOnboardingDone(true);
  };

  return (
    <View style={[styles.root, { width, height }]}>
      <Image
        key={theme}
        source={assets.profile}
        style={[styles.bg, { width, height }]}
        resizeMode="cover"
      />

      <View style={styles.overlay}>
        <TouchableOpacity
          style={[styles.button, styles.driverButton]}
          activeOpacity={0.85}
          onPress={() => chooseRole('driver')}
        >
          <Text style={styles.buttonText}>Sou Motorista</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, styles.passengerButton]}
          activeOpacity={0.85}
          onPress={() => chooseRole('passenger')}
        >
          <Text style={[styles.buttonText, styles.passengerText]}>Sou Passageiro</Text>
        </TouchableOpacity>

        <TouchableOpacity activeOpacity={0.7} onPress={goToLogin} style={styles.loginLink}>
          <Text style={styles.loginLinkText}>
            Já tem uma conta? <Text style={styles.loginLinkAccent}>Entrar</Text>
          </Text>
        </TouchableOpacity>
      </View>

    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { backgroundColor: c.authBg },
    bg: { position: 'absolute', top: 0, left: 0 },
    overlay: {
      position: 'absolute',
      bottom: 90,
      left: 32,
      right: 32,
    },
    button: {
      borderRadius: 10,
      paddingVertical: 6,
      height: 36,
      width: '82%',
      alignSelf: 'center',
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 18,
    },
    driverButton: {
      backgroundColor: c.turquoise,
    },
    passengerButton: {
      backgroundColor: c.turquoise,
    },
    buttonText: {
      color: c.black,
      fontSize: 13,
      fontWeight: '700',
    },
    passengerText: {
      color: c.black,
    },
    loginLink: {
      alignSelf: 'center',
      paddingVertical: 8,
      paddingHorizontal: 12,
    },
    loginLinkText: {
      color: c.text,
      fontSize: 13,
      fontWeight: '600',
      textAlign: 'center',
    },
    loginLinkAccent: {
      color: c.turquoise,
      fontWeight: '800',
    },
  });
}
