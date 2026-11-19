import {
  PersonalData, EmergencyContactData, PaymentPreferencesData, PendingCardData, ConsentsData,
} from '../types/passengerRegistration.types';

// Mesma conta de backend/src/common/utils/cpf.util.ts — duplicado aqui do
// mesmo jeito que driver-registration/validations/driverRegistration.schema.ts
// já duplica a sua própria cópia (os dois módulos de cadastro não
// compartilham validação hoje, confirmado antes desta mudança).
export function isValidCpf(raw: string): boolean {
  const cpf = (raw || '').replace(/\D/g, '');
  if (cpf.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(cpf)) return false;

  const digits = cpf.split('').map(Number);
  const checkDigit = (base: number[]): number => {
    let sum = 0;
    let weight = base.length + 1;
    for (const d of base) { sum += d * weight; weight -= 1; }
    const rest = sum % 11;
    return rest < 2 ? 0 : 11 - rest;
  };
  return checkDigit(digits.slice(0, 9)) === digits[9] && checkDigit(digits.slice(0, 10)) === digits[10];
}

export function isAtLeast18(birthDateDDMMYYYY: string): boolean {
  const digits = birthDateDDMMYYYY.replace(/\D/g, '');
  if (digits.length !== 8) return false;
  const day = Number(digits.slice(0, 2));
  const month = Number(digits.slice(2, 4));
  const year = Number(digits.slice(4, 8));
  const dob = new Date(year, month - 1, day);
  if (Number.isNaN(dob.getTime())) return false;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age >= 18;
}

export function birthDateToIso(ddmmyyyy: string): string {
  const digits = ddmmyyyy.replace(/\D/g, '');
  return `${digits.slice(4, 8)}-${digits.slice(2, 4)}-${digits.slice(0, 2)}`;
}

export function validatePersonalData(form: PersonalData) {
  const errors: Partial<Record<keyof PersonalData, string>> = {};
  if (!form.name.trim()) errors.name = 'Nome obrigatório';
  if (!form.lastName.trim()) errors.lastName = 'Sobrenome obrigatório';
  if (!isValidCpf(form.cpf)) errors.cpf = 'CPF inválido';
  if (!form.birthDate || form.birthDate.replace(/\D/g, '').length < 8) errors.birthDate = 'Data de nascimento inválida';
  else if (!isAtLeast18(form.birthDate)) errors.birthDate = 'É necessário ser maior de idade para se cadastrar como passageiro';
  if (!form.phone || form.phone.replace(/\D/g, '').length < 10) errors.phone = 'Telefone inválido';
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'E-mail inválido';
  return errors;
}

// Mesma régua de backend/src/passenger-registration/dto/register-passenger.dto.ts
// — 12 caracteres, maiúscula/minúscula/número/símbolo, mesmo tier do motorista.
export function validateCredentials(password: string, confirmPassword: string) {
  const errors: { password?: string; confirmPassword?: string } = {};
  if (!password || password.length < 12) errors.password = 'Senha deve ter ao menos 12 caracteres';
  else if (!/[A-Z]/.test(password)) errors.password = 'Inclua ao menos uma letra maiúscula';
  else if (!/[a-z]/.test(password)) errors.password = 'Inclua ao menos uma letra minúscula';
  else if (!/\d/.test(password)) errors.password = 'Inclua ao menos um número';
  else if (!/[@$!%*?&]/.test(password)) errors.password = 'Inclua ao menos um símbolo (@$!%*?&)';
  if (password !== confirmPassword) errors.confirmPassword = 'Senhas não conferem';
  return errors;
}

// BR-PASS-002 (revisada 2026-11-18, decisão do dono): endereço OBRIGATÓRIO
// — antes era opcional e a etapa podia ser pulada. Complemento segue opcional.
export function validateAddress(form: PersonalData) {
  const errors: Partial<Record<keyof PersonalData, string>> = {};
  const cepDigits = form.zipCode.replace(/\D/g, '');
  if (cepDigits.length !== 8) errors.zipCode = cepDigits.length ? 'CEP inválido' : 'CEP obrigatório';
  if (!form.address.trim()) errors.address = 'Endereço obrigatório';
  if (!form.addressNumber.trim()) errors.addressNumber = 'Número obrigatório';
  if (!form.neighborhood.trim()) errors.neighborhood = 'Bairro obrigatório';
  if (!form.city.trim()) errors.city = 'Cidade obrigatória';
  if (!form.state.trim()) errors.state = 'Estado obrigatório';
  return errors;
}

// Contato de emergência é opcional (BR-PASS-008) — só valida se algum campo
// foi preenchido; se nenhum foi, considera "pulado" e não bloqueia.
export function validateEmergencyContact(form: EmergencyContactData) {
  const algumPreenchido = !!(form.nome.trim() || form.parentesco.trim() || form.telefone.trim());
  if (!algumPreenchido) return {};
  const errors: Partial<Record<keyof EmergencyContactData, string>> = {};
  if (!form.nome.trim()) errors.nome = 'Nome obrigatório';
  if (!form.parentesco.trim()) errors.parentesco = 'Parentesco obrigatório';
  if (!form.telefone || form.telefone.replace(/\D/g, '').length < 10) errors.telefone = 'Telefone inválido';
  return errors;
}

// O passageiro precisa sair do onboarding apto a pagar a corrida — exige
// pelo menos "aceito dinheiro" OU um cartão pendente preenchido. Pix é só
// reembolso (BR-PASS-011), nunca conta como "forma de pagar".
export function validatePaymentStep(prefs: PaymentPreferencesData, pendingCard: PendingCardData | null) {
  const errors: { geral?: string; pixKeyValue?: string } = {};
  const temCartao = !!pendingCard && !!pendingCard.number && !!pendingCard.holderName && !!pendingCard.expiryMonth && !!pendingCard.expiryYear && !!pendingCard.ccv;
  if (!prefs.aceitaDinheiro && !temCartao) {
    errors.geral = 'Escolha ao menos uma forma de pagar: dinheiro ou cartão';
  }
  if (prefs.pixKeyType && !prefs.pixKeyValue.trim()) {
    errors.pixKeyValue = 'Informe a chave Pix';
  }
  return errors;
}

export function validatePendingCard(card: PendingCardData) {
  const errors: Partial<Record<keyof PendingCardData, string>> = {};
  if (!card.holderName.trim()) errors.holderName = 'Nome no cartão obrigatório';
  if (!card.number || card.number.replace(/\D/g, '').length < 13) errors.number = 'Número do cartão inválido';
  if (!card.expiryMonth || Number(card.expiryMonth) < 1 || Number(card.expiryMonth) > 12) errors.expiryMonth = 'Mês inválido';
  if (!card.expiryYear || card.expiryYear.length !== 4) errors.expiryYear = 'Ano inválido';
  if (!card.ccv || card.ccv.length < 3) errors.ccv = 'CVV inválido';
  return errors;
}

export function validateConsents(consents: ConsentsData) {
  const errors: Partial<Record<keyof ConsentsData, string>> = {};
  if (!consents.termosUso) errors.termosUso = 'Aceite obrigatório';
  if (!consents.politicaPrivacidade) errors.politicaPrivacidade = 'Aceite obrigatório';
  if (!consents.lgpd) errors.lgpd = 'Aceite obrigatório';
  if (!consents.regrasUso) errors.regrasUso = 'Aceite obrigatório';
  return errors;
}
