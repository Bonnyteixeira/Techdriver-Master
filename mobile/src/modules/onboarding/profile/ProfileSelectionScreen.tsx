import React from 'react';
import { Image, StyleSheet, StatusBar, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAppStore } from '@store/app.store';
import { Routes } from '@navigation/routes';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

export default function ProfileSelectionScreen() {
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const { setPendingRole, setOnboardingDone } = useAppStore();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  const chooseRole = (role: 'passenger' | 'driver') => {
    setPendingRole(role);
    setOnboardingDone(true);
  };

  return (
    <View style={[styles.root, { width, height }]}>
      <StatusBar hidden translucent backgroundColor="transparent" />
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
  });
}
