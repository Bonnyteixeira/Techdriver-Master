import React, { useEffect } from 'react';
import { View, Image, StyleSheet, StatusBar } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

// MOBILE_APP_SPECIFICATION.md §5 sugeria 3s — aumentado pra dar mais tempo de
// exposição da marca.
const AUTO_ADVANCE_MS = 5000;

export default function SplashScreen() {
  const navigation = useNavigation<any>();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  useEffect(() => {
    const timer = setTimeout(() => navigation.replace(Routes.WELCOME), AUTO_ADVANCE_MS);
    return () => clearTimeout(timer);
  }, [navigation]);

  return (
    <View style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <Image
        key={theme}
        source={assets.splash}
        style={styles.image}
        resizeMode="cover"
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
