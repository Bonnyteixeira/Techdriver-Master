import { Platform } from 'react-native';
import { ThemeDefinition } from './types';
import { baseSpacing, baseRadius, baseTypography } from './base';

export const goldTheme: ThemeDefinition = {
  mode: 'gold',
  colors: {
    background: '#0A0A0A',
    backgroundSecondary: '#111111',
    surface: '#161616',
    surfaceSecondary: '#1C1C1C',
    card: '#161616',
    cardBorder: '#3D2B0A',
    mapBg: '#0D0D0D',
    text: '#F5E6C8',
    textSecondary: '#A89060',
    textDisabled: '#5C4A30',
    textInverse: '#0A0A0A',
    // Cor de ouro real (metálico/amber), não amarelo puro — sampleada do
    // logo/artes aprovadas do tema Gold (Background-Gold.png, Tela-Perfil-Gold.png).
    // `starGold` abaixo continua #FFD700 de propósito (é a cor universal de
    // estrela de avaliação nos 3 temas, papel diferente do accent principal).
    primary: '#D4AF37',
    primaryLight: '#E6C868',
    primaryDark: '#A67C27',
    turquoise: '#D4AF37',
    turquoiseLight: '#E6C868',
    turquoiseDark: '#A67C27',
    // Achado real em teste: o resto do tema Gold é escuro (luxo em fundo
    // preto), mas a imagem/artes de auth aprovadas pro Gold são claras
    // (creme/dourado) — usar o `authSurface` escuro padrão aqui deixava os
    // inputs pretos, ilegíveis sobre esse fundo claro. Só a família auth-*
    // do Gold foi clareada; o resto do tema (telas internas do app) continua
    // escuro normalmente.
    authBg: '#FBF6EA',
    authSurface: '#FFFCF3',
    authBorder: '#E4C77A',
    authText: '#2A2110',
    authTextSecondary: '#8A6D3B',
    authPlaceholder: '#B8A278',
    white: '#FFFFFF',
    black: '#000000',
    starGold: '#FFD700',
    pinOrigin: '#4A9EFF',
    avatarPurple: '#7B68EE',
    // Valor "normal" (fora de telas com ScreenBackground) = mesmo dourado de
    // `turquoise`/`starGold`; o ScreenBackground substitui por `authText`
    // (escuro) só dentro da árvore que ele envolve — ver ScreenBackground.tsx.
    turquoiseText: '#D4AF37',
    starGoldText: '#FFD700',
    border: '#3D2B0A',
    overlay: 'rgba(0,0,0,0.75)',
    success: '#4CAF50',
    warning: '#FF9800',
    error: '#F44336',
    info: '#2196F3',
    sos: '#F44336',
    sosLight: '#3B0808',
  },
  spacing: baseSpacing,
  radius: baseRadius,
  typography: baseTypography,
  shadows: {
    sm: Platform.select({
      ios: { shadowColor: '#D4AF37', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.12, shadowRadius: 2 },
      android: { elevation: 2 },
    }),
    md: Platform.select({
      ios: { shadowColor: '#D4AF37', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.18, shadowRadius: 4 },
      android: { elevation: 4 },
    }),
    lg: Platform.select({
      ios: { shadowColor: '#D4AF37', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.24, shadowRadius: 8 },
      android: { elevation: 8 },
    }),
    xl: Platform.select({
      ios: { shadowColor: '#D4AF37', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3, shadowRadius: 16 },
      android: { elevation: 16 },
    }),
  },
};
