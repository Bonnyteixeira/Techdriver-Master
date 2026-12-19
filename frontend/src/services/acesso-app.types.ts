// Credenciais do app geradas no cadastro manual (ou "Gerar nova senha") de
// motorista/passageiro — espelha CredenciaisAcessoApp do backend
// (backend/src/users/acesso-app.util.ts).
export interface AcessoAppCredenciais {
  login: string;
  /** Só vem quando uma senha nova foi gerada; o backend nunca a devolve de novo. */
  senhaTemporaria: string | null;
  /** E-mail já era de uma conta do app da mesma franquia — perfil só foi acrescentado. */
  contaExistente: boolean;
  /** A senha também saiu por e-mail para o usuário. */
  emailEnviado: boolean;
  /** RN-036 — a operação já atende este perfil pelo app? Se não, o login fica bloqueado até concluir a configuração. */
  appLiberado?: boolean;
  /** O que falta configurar na operação para liberar o app a este perfil. */
  pendenciasOperacao?: string[];
}
