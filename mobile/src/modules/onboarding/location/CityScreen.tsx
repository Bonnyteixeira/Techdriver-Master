import React from 'react';
import { Image, StyleSheet, StatusBar, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Routes } from '@navigation/routes';
import DevNavBar from '@shared/components/DevNavBar/DevNavBar';
import { useTheme, useThemedStyles, ThemeColors } from '@shared/theme';

export default function CityScreen() {
  const navigation = useNavigation<any>();
  const { theme, assets } = useTheme();
  const styles = useThemedStyles(createStyles);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar hidden translucent backgroundColor="transparent" />
      <View style={styles.imageContainer}>
        <Image
          key={theme}
          source={assets.location}
          style={styles.image}
          resizeMode="cover"
        />
      </View>
      <DevNavBar
        label="Cidade"
        onPrev={() => navigation.replace(Routes.STATE)}
        onNext={() => navigation.replace(Routes.PROFILE_SELECTION)}
      />
    </SafeAreaView>
  );
}

function createStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.authBg },
    imageContainer: { flex: 1 },
    image: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  });
}
