export type Sexo = 'MASCULINO' | 'FEMININO' | 'PREFIRO_NAO_INFORMAR';
export type TipoContaBancaria = 'CORRENTE' | 'POUPANCA' | 'PAGAMENTO';
export type TipoChavePix = 'CPF' | 'TELEFONE' | 'EMAIL' | 'ALEATORIA';

export interface DriverDocumentTypeDto {
  id: string;
  nome: string;
  descricao: string | null;
  tipoArquivo: string;
  obrigatorio: boolean;
  ordem: number;
}

export interface VehicleCategoryDto {
  id: string;
  name: string;
  description: string | null;
  vehicleType: string;
  iconUrl: string | null;
  mainImageUrl: string | null;
}

// Etapa 05 — Serviços Personalizados. 100% dinâmico por tenant: vem do
// catálogo real que a franquia cadastra no Painel Master (nunca um serviço
// fixo/hardcoded no app). `additionalValue`/`pricingType` só existem quando a
// franquia configurou precificação (FIXO/PERCENTUAL) — podem vir nulos.
export interface ServiceOptionDto {
  id: string;
  name: string;
  description: string | null;
  icon: string;
  additionalValue: number | null;
  pricingType: 'FIXO' | 'PERCENTUAL' | null;
}

export interface DriverContractDto {
  id: string;
  title: string;
  description: string | null;
  version: number;
}

export interface BillingModalitiesDto {
  flags: { mensal: boolean; hibrido: boolean; porcentagem: boolean; diaria: boolean };
  plans: { id: string; name: string; billingType: 'COMMISSION' | 'DAILY_FEE' | 'MONTHLY_SUBSCRIPTION' | 'HYBRID'; value: number; secondaryValue: number | null }[];
}

export interface PersonalData {
  name: string;
  lastName: string;
  email: string;
  phone: string;
  cpf: string;
  birthDate: string;
  sexo: Sexo | null;
  // RN-039 — CNH (número de registro, categoria, validade dd/mm/aaaa).
  cnhNumero: string;
  cnhCategoria: CnhCategoria | null;
  cnhValidade: string;
}

export type CnhCategoria = 'A' | 'B' | 'AB' | 'C' | 'D' | 'E';

export interface AddressData {
  zipCode: string;
  country: string;
  address: string;
  addressNumber: string;
  addressComplement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export interface VehicleData {
  marca: string;
  modelo: string;
  ano: number | null;
  cor: string;
  placa: string;
  serviceCategoryId: string | null;
}

export interface DocumentDraft {
  uri: string;
  nome: string;
}

export interface BankingData {
  bank: string;
  agency: string;
  account: string;
  accountType: TipoContaBancaria | null;
  pixKeyType: TipoChavePix | null;
  pixKeyValue: string;
}

export const TOTAL_STEPS = 10;
