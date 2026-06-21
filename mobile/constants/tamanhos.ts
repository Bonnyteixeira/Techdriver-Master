import { Dimensions } from 'react-native';

const { width: LARGURA_TELA, height: ALTURA_TELA } = Dimensions.get('window');

export const TAMANHOS = {
  // ─── Tela ──────────────────────────────────────────────────────────────
  LARGURA_TELA,
  ALTURA_TELA,

  // ─── Espaçamento ───────────────────────────────────────────────────────
  XS:   4,
  SM:   8,
  MD:   16,
  LG:   24,
  XL:   32,
  XXL:  48,

  // ─── Fontes ────────────────────────────────────────────────────────────
  FONTE_XS:    11,
  FONTE_SM:    13,
  FONTE_BASE:  15,
  FONTE_MD:    17,
  FONTE_LG:    20,
  FONTE_XL:    24,
  FONTE_XXL:   32,
  FONTE_HERO:  42,

  // ─── Raio de Borda ─────────────────────────────────────────────────────
  RAIO_SM:   8,
  RAIO_MD:   12,
  RAIO_LG:   16,
  RAIO_XL:   24,
  RAIO_FULL: 999,

  // ─── Inputs e Botões ───────────────────────────────────────────────────
  ALTURA_INPUT:  56,
  ALTURA_BOTAO:  56,
  ALTURA_BOTAO_SM: 44,

  // ─── Ícones ────────────────────────────────────────────────────────────
  ICONE_SM:  18,
  ICONE_MD:  24,
  ICONE_LG:  32,
  ICONE_XL:  48,

  // ─── Navbar / Tab Bar ──────────────────────────────────────────────────
  ALTURA_TAB_BAR:  80,
  ALTURA_HEADER:   60,

  // ─── Sombra ────────────────────────────────────────────────────────────
  SOMBRA_OFFSET: { width: 0, height: 4 },
  SOMBRA_RAIO:   12,
  SOMBRA_OPACIDADE: 0.1,
} as const;
