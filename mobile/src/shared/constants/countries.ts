export interface Country {
  code: string;
  name: string;
  dialCode: string;
  currency: string;
  flag: string;
}

export const countries: Country[] = [
  { code: 'BR', name: 'Brasil', dialCode: '+55', currency: 'BRL', flag: '🇧🇷' },
  { code: 'US', name: 'Estados Unidos', dialCode: '+1', currency: 'USD', flag: '🇺🇸' },
  { code: 'PT', name: 'Portugal', dialCode: '+351', currency: 'EUR', flag: '🇵🇹' },
  { code: 'AR', name: 'Argentina', dialCode: '+54', currency: 'ARS', flag: '🇦🇷' },
  { code: 'CO', name: 'Colômbia', dialCode: '+57', currency: 'COP', flag: '🇨🇴' },
  { code: 'MX', name: 'México', dialCode: '+52', currency: 'MXN', flag: '🇲🇽' },
  { code: 'CL', name: 'Chile', dialCode: '+56', currency: 'CLP', flag: '🇨🇱' },
  { code: 'PE', name: 'Peru', dialCode: '+51', currency: 'PEN', flag: '🇵🇪' },
];
