// Lista de países usada no wizard de cadastro de franquia (etapa "Endereço &
// Operação"). O `code` (ISO-3166 alfa-2) é o que vai em `Tenant.country` e o que
// o app mobile espelha na tela de seleção de localização
// (mobile/src/modules/onboarding/location/CountryScreen.tsx →
// countryName(code)). Mantida em sincronia com
// mobile/src/shared/constants/countries.ts — mesmos códigos e nomes.
export interface Country {
  code: string;
  name: string;
  flag: string;
}

export const COUNTRIES: Country[] = [
  { code: 'BR', name: 'Brasil', flag: '🇧🇷' },
  { code: 'US', name: 'Estados Unidos', flag: '🇺🇸' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹' },
  { code: 'AR', name: 'Argentina', flag: '🇦🇷' },
  { code: 'CO', name: 'Colômbia', flag: '🇨🇴' },
  { code: 'MX', name: 'México', flag: '🇲🇽' },
  { code: 'CL', name: 'Chile', flag: '🇨🇱' },
  { code: 'PE', name: 'Peru', flag: '🇵🇪' },
];

export const DEFAULT_COUNTRY = 'BR';

export function countryName(code: string): string {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code;
}
