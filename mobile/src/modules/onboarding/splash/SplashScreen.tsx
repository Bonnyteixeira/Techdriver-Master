import React from 'react';
import { View, Image, StyleSheet, StatusBar } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

export default function SplashScreen() {
  const navigation = useNavigation<any>();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <Image
        key={theme}
        source={assets.splash}
        style={styles.image}
        resizeMode="cover"
      />
      <DevNavBar
        label="1 / 4 — Splash"
        onNext={() => navigation.replace(Routes.WELCOME)}
      />
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: {
      ...StyleSheet.absoluteFillObject,
      flex: 1,
      backgroundColor: c.authBg,
    },
    image: {
      ...StyleSheet.absoluteFillObject,
      width: '100%',
      height: '100%',
      transform: [{ scale: 1.06 }],
    },
  });
}
