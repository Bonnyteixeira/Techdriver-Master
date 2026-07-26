import React from 'react';
import { View, Image, StyleSheet, StatusBar, TouchableOpacity, Text, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

export default function WelcomeScreen() {
  const navigation = useNavigation<any>();
  const { width, height } = useWindowDimensions();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <View style={[styles.root, { width, height }]}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <Image
        key={theme}
        source={assets.welcome}
        style={[styles.bg, { width, height }]}
        resizeMode="cover"
      />

      <View style={styles.footer}>
        <TouchableOpacity
          style={styles.btn}
          onPress={() => navigation.replace(Routes.COUNTRY)}
          activeOpacity={0.85}
        >
          <Text style={styles.btnText}>Vamos Começar!</Text>
        </TouchableOpacity>
      </View>

      <DevNavBar
        label="2 / 4 — Boas Vindas"
        onPrev={() => navigation.replace(Routes.SPLASH)}
        onNext={() => navigation.replace(Routes.COUNTRY)}
      />
    </View>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    root: { backgroundColor: c.authBg },
    bg: { position: 'absolute', top: 0, left: 0 },
    footer: {
      position: 'absolute',
      bottom: 200,
      left: 115,
      right: 115,
      alignItems: 'center',
    },
    btn: {
      backgroundColor: c.turquoise,
      borderRadius: 10,
      paddingVertical: 10,
      width: '100%',
      alignItems: 'center',
      shadowColor: c.turquoise,
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.4,
      shadowRadius: 10,
      elevation: 7,
    },
    btnText: {
      color: c.black,
      fontSize: 15,
      fontWeight: '700',
      letterSpacing: 0.3,
    },
  });
}
