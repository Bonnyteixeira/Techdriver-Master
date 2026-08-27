import { ThemeColors } from './themes/types';

// Paleta FIXA dos cards do fluxo operacional do motorista (Oferta, Aceite,
// Chegada, Aguardando, Em Andamento, Finalização, Avaliação) — sempre cinza
// claro + texto preto + botão de ação no azul turquesa da marca (#00D4E8,
// o mesmo `colors.turquoise` já usado em todo o resto do app — mantém a
// identidade visual consistente, ao contrário do azul corporativo do Painel
// Master usado numa primeira tentativa), independente do tema selecionado
// pelo motorista (claro/escuro/dourado). Decisão de produto: esses cards são
// de alto contraste/leitura rápida sobre o mapa, não fazem parte da
// identidade visual configurável do app. Texto sobre o turquesa é PRETO
// (via `textInverse`), não branco — mesma convenção de contraste usada em
// todas as outras telas do motorista com botão turquesa.
export const rideFlowColors: ThemeColors = {
  background: '#F2F2F2',
  backgroundSecondary: '#E5E5E5',
  surface: '#F2F2F2',
  surfaceSecondary: '#E5E5E5',
  card: '#E5E5E5',
  cardBorder: '#C7C7C7',
  mapBg: '#E5E5E5',

  text: '#000000',
  textSecondary: '#4D4D4D',
  textDisabled: '#9CA3AF',
  textInverse: '#000000',

  primary: '#00D4E8',
  primaryLight: '#4DE3F2',
  primaryDark: '#00A8BA',

  turquoise: '#00D4E8',
  turquoiseLight: '#4DE3F2',
  turquoiseDark: '#00A8BA',

  authBg: '#F2F2F2',
  authSurface: '#E5E5E5',
  authBorder: '#C7C7C7',
  authText: '#000000',
  authTextSecondary: '#4D4D4D',
  authPlaceholder: '#9CA3AF',

  white: '#FFFFFF',
  black: '#000000',
  starGold: '#FFD700',
  pinOrigin: '#00D4E8',
  avatarPurple: '#00D4E8',
  turquoiseText: '#00D4E8',
  starGoldText: '#FFD700',

  border: '#C7C7C7',
  overlay: 'rgba(0,0,0,0.65)',

  success: '#27AE60',
  warning: '#F39C12',
  error: '#E74C3C',
  info: '#00D4E8',
  sos: '#DC2626',
  sosLight: '#FDEDED',
};
