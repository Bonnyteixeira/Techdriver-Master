import ptBR from './translations/pt-BR';
import enUS from './translations/en-US';
import esES from './translations/es-ES';

// pt-BR é a fonte de verdade das chaves — os demais idiomas são
// Partial<Record<TranslationKey,...>> de propósito: se uma chave nova for
// adicionada aqui e ainda não traduzida em en-US/es-ES, a busca cai no
// fallback pt-BR (get() abaixo) em vez de quebrar ou mostrar a chave crua.
export type TranslationKey = keyof typeof ptBR;

// Todas as traduções ficam embarcadas no bundle do app (BR-LANG-012 —
// funciona 100% offline, sem precisar buscar arquivo de idioma nenhum pela
// rede). Novos idiomas cadastrados no Painel Master (tabela app_languages)
// aparecem na lista de seleção normalmente — só não têm textos de UI
// traduzidos ainda até alguém adicionar um dicionário aqui; nesse meio tempo
// caem no fallback pt-BR abaixo, nunca quebram a tela.
const DICTIONARIES: Record<string, Partial<Record<TranslationKey, string>>> = {
  'pt-BR': ptBR,
  'en-US': enUS,
  'es-ES': esES,
};

export const DEFAULT_LANGUAGE = 'pt-BR';

export function translate(languageCode: string, key: TranslationKey): string {
  const dict = DICTIONARIES[languageCode];
  return dict?.[key] ?? ptBR[key] ?? key;
}

export function hasDictionary(languageCode: string): boolean {
  return languageCode in DICTIONARIES;
}

// Detecção do idioma do aparelho (BR-LANG-008) — via Intl, sem dependência
// externa (expo-localization não está instalado neste projeto e evitamos
// adicionar pacotes novos por restrição de espaço em disco na máquina de
// desenvolvimento atual). O Hermes (motor JS do RN aqui) já suporta Intl.
export function detectDeviceLanguage(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale; // ex.: "pt-BR", "en-US", "es"
    if (hasDictionary(locale)) return locale;
    // "es" (sem região) deve cair em "es-ES", "en" em "en-US" etc.
    const lang = locale.split('-')[0];
    const match = Object.keys(DICTIONARIES).find((code) => code.split('-')[0] === lang);
    return match ?? DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}
