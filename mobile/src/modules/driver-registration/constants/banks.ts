import { DropdownOption } from '@shared/components/Dropdown';

// Não existe catálogo dinâmico de bancos (nem FIPE nem TechDriver) — lista
// curada dos bancos/fintechs mais usados no Brasil, mesmo raciocínio de
// VEHICLE_COLORS (vehicleCatalog.service.ts).
export const BANKS: DropdownOption[] = [
  'Nubank', 'Banco do Brasil', 'Bradesco', 'Itaú', 'Caixa Econômica Federal',
  'Santander', 'Inter', 'C6 Bank', 'PicPay', 'Mercado Pago', 'Sicoob', 'Sicredi', 'Outro',
].map((n) => ({ id: n, label: n }));

export const ACCOUNT_TYPES: DropdownOption[] = [
  { id: 'CORRENTE', label: 'Conta Corrente' },
  { id: 'POUPANCA', label: 'Conta Poupança' },
  { id: 'PAGAMENTO', label: 'Conta Pagamento' },
];

export const PIX_KEY_TYPES: DropdownOption[] = [
  { id: 'CPF', label: 'CPF' },
  { id: 'TELEFONE', label: 'Telefone' },
  { id: 'EMAIL', label: 'E-mail' },
  { id: 'ALEATORIA', label: 'Chave aleatória' },
];
