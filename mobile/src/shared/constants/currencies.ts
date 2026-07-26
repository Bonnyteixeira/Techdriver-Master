export interface Currency {
  code: string;
  symbol: string;
  name: string;
  decimalSeparator: string;
  thousandSeparator: string;
}

export const currencies: Record<string, Currency> = {
  BRL: { code: 'BRL', symbol: 'R$', name: 'Real Brasileiro', decimalSeparator: ',', thousandSeparator: '.' },
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimalSeparator: '.', thousandSeparator: ',' },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimalSeparator: ',', thousandSeparator: '.' },
  ARS: { code: 'ARS', symbol: '$', name: 'Peso Argentino', decimalSeparator: ',', thousandSeparator: '.' },
  COP: { code: 'COP', symbol: '$', name: 'Peso Colombiano', decimalSeparator: ',', thousandSeparator: '.' },
  MXN: { code: 'MXN', symbol: '$', name: 'Peso Mexicano', decimalSeparator: '.', thousandSeparator: ',' },
};
