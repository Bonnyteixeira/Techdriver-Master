import { LoginStep } from '@core/auth/auth.types';
import { Routes } from '@navigation/routes';

// P0-15 — para onde a tela atual leva o usuário depois de uma etapa do login.
// 'session' não navega: o AppNavigator troca a pilha sozinho quando o
// AuthContext monta a sessão.
export function rotaDaEtapa(step: LoginStep): { name: string; params: Record<string, unknown> } | null {
  switch (step.kind) {
    case 'mfa':
      return { name: Routes.MFA_VERIFY, params: { tempToken: step.tempToken, mode: 'verify' } };
    case 'mfa_setup':
      return { name: Routes.MFA_VERIFY, params: { tempToken: step.tempToken, mode: 'setup' } };
    case 'password_change':
      return { name: Routes.PASSWORD_CHANGE_REQUIRED, params: { tempToken: step.tempToken } };
    default:
      return null;
  }
}

// Mensagem de erro das etapas (tempToken expirado = recomeçar pelo login).
export function mensagemErroEtapa(err: any): { message: string; restart: boolean } {
  const status = err?.response?.status;
  const raw = err?.response?.data?.message;
  const msg = Array.isArray(raw) ? raw.join(' ') : raw;
  if (status === 401 && /temporário|Token inválido/i.test(String(msg ?? ''))) {
    return { message: 'Sua etapa de acesso expirou. Entre com e-mail e senha novamente.', restart: true };
  }
  if (status === 429) return { message: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.', restart: false };
  if (err?.message === 'login_resposta_invalida') return { message: 'Resposta inesperada do servidor. Tente novamente.', restart: true };
  if (msg) return { message: String(msg), restart: false };
  return { message: 'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.', restart: false };
}
