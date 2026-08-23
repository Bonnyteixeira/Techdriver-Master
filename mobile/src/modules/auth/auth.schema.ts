export type LoginForm = { email: string; password: string };
export type ForgotPasswordForm = { email: string };

export function validateLogin(form: LoginForm): Partial<LoginForm> {
  const errors: Partial<LoginForm> = {};
  if (!form.email) errors.email = 'E-mail obrigatório';
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) errors.email = 'E-mail inválido';
  if (!form.password) errors.password = 'Senha obrigatória';
  return errors;
}

