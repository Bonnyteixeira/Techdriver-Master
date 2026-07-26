import { StyleSheet } from 'react-native';
import { ThemeColors } from '@shared/theme';

export function createHomeStyles(c: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: c.background },
    mapContainer: { flex: 1 },
    headerContainer: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10 },
  });
}
