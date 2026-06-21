// Paleta de cores oficial TechDriver
// Baseada no splash screen (escuro + teal) e menu lateral (branco + laranja)

export const CORES = {
  // ─── Marca ────────────────────────────────────────────────────────────
  PRIMARIO:      '#00C4B4', // Teal – cor principal da logo
  PRIMARIO_DARK: '#009E90', // Teal escuro – estado pressed
  LARANJA:       '#F97316', // Laranja – ícones do menu lateral
  LARANJA_DARK:  '#EA6C0C', // Laranja escuro – estado pressed

  // ─── Fundos ───────────────────────────────────────────────────────────
  ESCURO:        '#0D1B2A', // Azul-noite – splash + mapa
  ESCURO_CARD:   '#1A2A3A', // Card sobre fundo escuro
  FUNDO:         '#F5F7FA', // Branco gel – telas de formulário
  FUNDO_CARD:    '#FFFFFF', // Branco puro – cards
  FUNDO_INPUT:   '#F0F2F5', // Cinza muito claro – inputs

  // ─── Texto ────────────────────────────────────────────────────────────
  TEXTO:         '#0D1B2A', // Texto principal
  TEXTO_SUAVE:   '#6B7280', // Texto secundário / placeholder
  TEXTO_CLARO:   '#9CA3AF', // Texto desabilitado
  BRANCO:        '#FFFFFF',

  // ─── Bordas ───────────────────────────────────────────────────────────
  BORDA:         '#E5E7EB', // Borda padrão
  BORDA_FOCO:    '#00C4B4', // Borda com foco

  // ─── Status ───────────────────────────────────────────────────────────
  SUCESSO:       '#10B981',
  SUCESSO_BG:    '#D1FAE5',
  ERRO:          '#EF4444',
  ERRO_BG:       '#FEE2E2',
  AVISO:         '#F59E0B',
  AVISO_BG:      '#FEF3C7',
  INFO:          '#3B82F6',
  INFO_BG:       '#DBEAFE',

  // ─── Status Motorista ──────────────────────────────────────────────────
  ONLINE:        '#10B981', // Verde – motorista disponível
  OCUPADO:       '#F97316', // Laranja – motorista em corrida
  OFFLINE:       '#6B7280', // Cinza – motorista offline

  // ─── Overlay / Sombra ─────────────────────────────────────────────────
  OVERLAY:       'rgba(0,0,0,0.5)',
  SOMBRA:        'rgba(0,0,0,0.1)',

  // ─── Gradientes ───────────────────────────────────────────────────────
  GRADIENTE_SPLASH:   ['#0D1B2A', '#162636'] as const,
  GRADIENTE_PRIMARIO: ['#00C4B4', '#009E90'] as const,
  GRADIENTE_ESCURO:   ['#0D1B2A', '#1A2A3A'] as const,
} as const;

export type CoresTema = typeof CORES;
