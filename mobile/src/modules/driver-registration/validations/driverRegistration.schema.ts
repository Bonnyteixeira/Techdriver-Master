import { maskPlate } from '@shared/utils/masks';
import { AddressData, BankingData, DriverDocumentTypeDto, PersonalData, VehicleData } from '../types/driverRegistration.types';

// Checksum real de CPF — mesma conta de backend/src/common/utils/cpf.util.ts
// (os validadores antigos de auth.schema.ts só checavam "11 dígitos").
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
  else if (!isAtLeast18(form.birthDate)) errors.birthDate = 'É necessário ser maior de idade';
  if (!form.phone || form.phone.replace(/\D/g, '').length < 10) errors.phone = 'Telefone inválido';
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'E-mail inválido';
  if (!form.sexo) errors.sexo = 'Selecione uma opção';
  // RN-039 — CNH obrigatória (o backend confere de novo, inclusive categoria × veículo).
  if (!/^\d{11}$/.test((form.cnhNumero || '').replace(/\D/g, ''))) errors.cnhNumero = 'Número da CNH deve ter 11 dígitos';
  if (!form.cnhCategoria) errors.cnhCategoria = 'Selecione a categoria da CNH';
  if (!form.cnhValidade || form.cnhValidade.replace(/\D/g, '').length < 8) errors.cnhValidade = 'Validade inválida';
  else if (!isFutureOrToday(form.cnhValidade)) errors.cnhValidade = 'CNH vencida';
  return errors;
}

// dd/mm/aaaa ainda válida hoje (vence no fim do dia).
export function isFutureOrToday(ddmmyyyy: string): boolean {
  const digits = ddmmyyyy.replace(/\D/g, '');
  if (digits.length !== 8) return false;
  const dt = new Date(Number(digits.slice(4, 8)), Number(digits.slice(2, 4)) - 1, Number(digits.slice(0, 2)), 23, 59, 59);
  if (Number.isNaN(dt.getTime()) || dt.getDate() !== Number(digits.slice(0, 2))) return false;
  return dt.getTime() >= Date.now();
}

// Endereço é opcional (mesmo raciocínio de BR-PASS-002 no cadastro do
// passageiro) — só bloqueia se o CEP foi digitado pela metade
// (autopreenchimento via ViaCEP exige os 8 dígitos completos).
export function validateAddress(form: AddressData) {
  const errors: Partial<Record<keyof AddressData, string>> = {};
  // Endereço OBRIGATÓRIO (decisão do dono, 2026-11-18) — antes a etapa podia
  // ser pulada. Complemento segue opcional.
  const cepDigits = form.zipCode.replace(/\D/g, '');
  if (cepDigits.length !== 8) errors.zipCode = cepDigits.length ? 'CEP inválido' : 'CEP obrigatório';
  if (!form.address.trim()) errors.address = 'Endereço obrigatório';
  if (!form.addressNumber.trim()) errors.addressNumber = 'Número obrigatório';
  if (!form.neighborhood.trim()) errors.neighborhood = 'Bairro obrigatório';
  if (!form.city.trim()) errors.city = 'Cidade obrigatória';
  if (!form.state.trim()) errors.state = 'Estado obrigatório';
  return errors;
}

export function validateVehicle(form: VehicleData) {
  const errors: Partial<Record<keyof VehicleData, string>> = {};
  if (!form.marca) errors.marca = 'Selecione a marca';
  if (!form.modelo) errors.modelo = 'Selecione o modelo';
  if (!form.ano) errors.ano = 'Selecione o ano';
  if (!form.cor) errors.cor = 'Selecione a cor';
  if (!form.placa || maskPlate(form.placa).length < 7) errors.placa = 'Placa inválida';
  if (!form.serviceCategoryId) errors.serviceCategoryId = 'Selecione a categoria';
  return errors;
}

export function missingRequiredDocuments(
  requiredTypes: DriverDocumentTypeDto[],
  documents: Record<string, { uri: string; nome: string }>,
  // "Completar cadastro": documentos que a franquia já anexou no painel.
  jaEntregues: string[] = [],
): DriverDocumentTypeDto[] {
  return requiredTypes.filter((t) => t.obrigatorio && !documents[t.id] && !jaEntregues.includes(t.id));
}

export function validateBanking(form: BankingData) {
  const errors: Partial<Record<keyof BankingData, string>> = {};
  if (!form.bank.trim()) errors.bank = 'Banco obrigatório';
  if (!form.agency.trim()) errors.agency = 'Agência obrigatória';
  if (!form.account.trim()) errors.account = 'Conta obrigatória';
  if (!form.accountType) errors.accountType = 'Selecione o tipo de conta';
  if (!form.pixKeyType) errors.pixKeyType = 'Selecione o tipo de chave';
  if (!form.pixKeyValue.trim()) errors.pixKeyValue = 'Informe a chave Pix';
  return errors;
}

// Mesma régua de backend/src/driver-registration/dto/register-driver.dto.ts —
// doc/SECURITY.md §6, sem "tier" mais fraco pra motorista (12 caracteres,
// maiúscula, minúscula, número, símbolo).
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
