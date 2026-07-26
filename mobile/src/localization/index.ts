import ptBR from './pt-BR.json';
import enUS from './en-US.json';
import esES from './es-ES.json';

export type SupportedLocale = 'pt-BR' | 'en-US' | 'es-ES';

export const translations: Record<SupportedLocale, typeof ptBR> = {
  'pt-BR': ptBR,
  'en-US': enUS,
  'es-ES': esES,
};

export const defaultLocale: SupportedLocale = 'pt-BR';

export function t(locale: SupportedLocale, key: string): string {
  const keys = key.split('.');
  let current: Record<string, unknown> = translations[locale];
  for (const k of keys) {
    if (current[k] === undefined) return key;
    current = current[k] as Record<string, unknown>;
  }
  return String(current);
}
