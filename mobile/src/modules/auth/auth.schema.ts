export type LoginForm = { email: string; password: string };
export type ForgotPasswordForm = { email: string };

export type RegisterPassengerForm = {
  name: string;
  lastName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  password: string;
  confirmPassword: string;
  selfieUri: string;
  termsAccepted: boolean;
};

export type DriverRegisterForm = {
  selfieUri: string;
  name: string;
  lastName: string;
  cpf: string;
  birthDate: string;
  phone: string;
  email: string;
  documents: Record<string, string>;
  bank: string;
  agency: string;
  account: string;
  pix: string;
  contractAccepted: boolean;
};

export function validateLogin(form: LoginForm): Partial<LoginForm> {
  const errors: Partial<LoginForm> = {};
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'E-mail inválido';
  if (!form.password) errors.password = 'Senha obrigatória';
  return errors;
}

export function validatePersonalData(
  form: Pick<RegisterPassengerForm, 'name' | 'lastName' | 'cpf' | 'birthDate' | 'phone' | 'email'>
) {
  const errors: Partial<Record<string, string>> = {};
  if (!form.name.trim()) errors.name = 'Nome obrigatório';
  if (!form.lastName.trim()) errors.lastName = 'Sobrenome obrigatório';
  if (!form.cpf || form.cpf.replace(/\D/g, '').length < 11) errors.cpf = 'CPF inválido';
  if (!form.birthDate || form.birthDate.replace(/\D/g, '').length < 8)
    errors.birthDate = 'Data de nascimento inválida';
  if (!form.phone || form.phone.replace(/\D/g, '').length < 10) errors.phone = 'Telefone inválido';
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'E-mail inválido';
  return errors;
}

export function validatePassword(password: string, confirmPassword: string) {
  const errors: { password?: string; confirmPassword?: string } = {};
  if (!password || password.length < 8) errors.password = 'Senha deve ter ao menos 8 caracteres';
  else if (!/[A-Z]/.test(password)) errors.password = 'Inclua ao menos uma letra maiúscula';
  else if (!/[a-z]/.test(password)) errors.password = 'Inclua ao menos uma letra minúscula';
  else if (!/[0-9]/.test(password)) errors.password = 'Inclua ao menos um número';
  if (password !== confirmPassword) errors.confirmPassword = 'Senhas não conferem';
  return errors;
}

export function validateRegisterPassenger(form: RegisterPassengerForm) {
  const errors: Partial<Record<keyof RegisterPassengerForm, string>> = {};
  if (!form.name) errors.name = 'Nome obrigatório';
  if (!form.lastName) errors.lastName = 'Sobrenome obrigatório';
  if (!form.email) errors.email = 'E-mail obrigatório';
  if (!form.phone) errors.phone = 'Telefone obrigatório';
  if (!form.password || form.password.length < 8) errors.password = 'Senha deve ter ao menos 8 caracteres';
  if (form.password !== form.confirmPassword) errors.confirmPassword = 'Senhas não conferem';
  if (!form.termsAccepted) errors.termsAccepted = 'Aceite os termos para continuar';
  return errors;
}

export function validateBanking(
  form: Pick<DriverRegisterForm, 'bank' | 'agency' | 'account' | 'pix'>
) {
  const errors: Partial<Record<string, string>> = {};
  if (!form.bank.trim()) errors.bank = 'Banco obrigatório';
  if (!form.agency.trim()) errors.agency = 'Agência obrigatória';
  if (!form.account.trim()) errors.account = 'Conta obrigatória';
  return errors;
}
