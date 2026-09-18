export type LoginForm = { email: string; password: string };
export type ForgotPasswordForm = { email: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLogin(form: LoginForm): Partial<LoginForm> {
  const errors: Partial<LoginForm> = {};
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!EMAIL_RE.test(form.email)) errors.email = 'E-mail inválido';
  if (!form.password) errors.password = 'Senha obrigatória';
  return errors;
}

export function validateForgotPassword(form: ForgotPasswordForm): Partial<ForgotPasswordForm> {
  const errors: Partial<ForgotPasswordForm> = {};
  if (!form.email.trim()) errors.email = 'E-mail obrigatório';
  else if (!EMAIL_RE.test(form.email.trim())) errors.email = 'E-mail inválido';
  return errors;
}

