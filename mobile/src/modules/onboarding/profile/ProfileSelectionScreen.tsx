import React from 'react';
import { ImageBackground, StyleSheet, StatusBar, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

export default function ProfileSelectionScreen() {
  const navigation = useNavigation<any>();
  const { setPendingRole, setOnboardingDone, setDevHomeRole } = useAppStore();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  const chooseRole = (role: 'passenger' | 'driver') => {
    setPendingRole(role);
    setOnboardingDone(true);
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <ImageBackground
        key={theme}
        source={assets.profile}
        style={styles.background}
        resizeMode="cover"
      >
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
        </View>
      </ImageBackground>

      <DevNavBar
        label="4/4 — Perfil"
        onPrev={() => navigation.replace(Routes.COUNTRY)}
        onNext={() => setDevHomeRole('driver')}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    background: { flex: 1, justifyContent: 'flex-end' },
    overlay: {
      paddingHorizontal: 32,
      paddingTop: 20,
      paddingBottom: 12,
      marginBottom: 90,
    },
    button: {
      borderRadius: 10,
      paddingVertical: 6,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 8,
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
  });
}
