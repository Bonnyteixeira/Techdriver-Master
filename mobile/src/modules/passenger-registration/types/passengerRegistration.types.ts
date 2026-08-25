export type PersonalData = {
  name: string;
  lastName: string;
  email: string;
  phone: string;
  cpf: string;
  birthDate: string; // dd/mm/aaaa na tela, convertido pra ISO no service
  zipCode: string;
  country: string;
  address: string;
  addressNumber: string;
  addressComplement: string;
  neighborhood: string;
  city: string;
  state: string;
};

export type EmergencyContactData = {
  nome: string;
  parentesco: string;
  telefone: string;
};

export type PixKeyType = 'CPF' | 'EMAIL' | 'PHONE' | 'RANDOM';

export type PaymentPreferencesData = {
  aceitaDinheiro: boolean;
  pixKeyType: PixKeyType | '';
  pixKeyValue: string;
};

// Dados brutos do cartão — só existem em memória (não persistidos), limpos
// assim que passengerRegistrationService.saveCard() devolve o token do
// gateway (chamado em TermsScreen.tsx, logo após o cadastro concluir).
export type PendingCardData = {
  number: string;
  holderName: string;
  expiryMonth: string;
  expiryYear: string;
  ccv: string;
};

export type ConsentsData = {
  termosUso: boolean;
  politicaPrivacidade: boolean;
  lgpd: boolean;
  regrasUso: boolean;
  marketing: boolean;
};
