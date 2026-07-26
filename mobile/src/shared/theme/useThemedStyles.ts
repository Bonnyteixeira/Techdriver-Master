import { useMemo } from 'react';
import { useTheme } from './useTheme';
import { ThemeColors } from './themes/types';

export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const { colors } = useTheme();
  return useMemo(() => factory(colors), [colors]);
}
