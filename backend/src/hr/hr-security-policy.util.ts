// GATE HR — Configurações real enforcement (achado bloqueador do gate anterior:
// /recursos-humanos/configuracoes vivia só em localStorage do navegador — "sem
// infraestrutura de enforcement configurável por tenant no backend"). Persistido
// via SettingsService (mesmo mecanismo já usado por CORRIDAS_CONFIG/FCM/Google
// Maps — nenhuma tabela nova, nenhuma segunda fonte de verdade). Este arquivo é
// o ÚNICO lugar que conhece os nomes de chave e os defaults — HrService (tela)
// e AuthService (enforcement no login) importam daqui, nunca duplicam a lista.

export interface HrSecurityPolicy {
  forcarTrocaSenhaPrimeiroAcesso: boolean;
  autenticacaoDoisFatores: boolean;
  tempoSessaoMinutos: number;
  politicaSenha: 'SIMPLES' | 'MEDIA' | 'FORTE';
  permitirMultiplosLogins: boolean;
  bloqueioAutomatico: boolean;
  tentativasLogin: number;
  enviarCredenciaisPorEmail: boolean;
  notificarBloqueios: boolean;
  notificarAlteracoesPermissoes: boolean;
}

// Espelham os defaults que o front antigo mostrava (localStorage) — com UMA
// exceção deliberada: `permitirMultiplosLogins`. O mock antigo pré-marcava
// esse toggle como DESLIGADO, mas nunca tinha efeito nenhum (era decorativo).
// Herdar "desligado" como default de ENFORCEMENT real bumparia tokenVersion
// no primeiro login de QUALQUER usuário de QUALQUER tenant que nunca abriu
// esta tela — derrubando sessões em outros dispositivos sem aviso, o dia
// deste deploy, em produção. Default real = true (permite múltiplos logins,
// que é o comportamento ATUAL da plataforma) — silencioso até o tenant
// desligar de propósito. Todos os demais defaults abaixo são seguros porque
// ou já são a política vigente (bloqueio automático) ou só têm efeito
// aditivo/local (forçar troca de senha, notificações).
export const DEFAULT_HR_SECURITY_POLICY: HrSecurityPolicy = {
  forcarTrocaSenhaPrimeiroAcesso: true,
  autenticacaoDoisFatores: false,
  tempoSessaoMinutos: 60,
  politicaSenha: 'MEDIA',
  permitirMultiplosLogins: true,
  bloqueioAutomatico: true,
  tentativasLogin: 5,
  enviarCredenciaisPorEmail: true,
  notificarBloqueios: true,
  notificarAlteracoesPermissoes: true,
};

const KEYS: Record<keyof HrSecurityPolicy, string> = {
  forcarTrocaSenhaPrimeiroAcesso: 'HR_FORCAR_TROCA_SENHA',
  autenticacaoDoisFatores: 'HR_MFA_OBRIGATORIO',
  tempoSessaoMinutos: 'HR_TEMPO_SESSAO_MINUTOS',
  politicaSenha: 'HR_POLITICA_SENHA',
  permitirMultiplosLogins: 'HR_PERMITIR_MULTIPLOS_LOGINS',
  bloqueioAutomatico: 'HR_BLOQUEIO_AUTOMATICO',
  tentativasLogin: 'HR_TENTATIVAS_LOGIN',
  enviarCredenciaisPorEmail: 'HR_ENVIAR_CREDENCIAIS_EMAIL',
  notificarBloqueios: 'HR_NOTIFICAR_BLOQUEIOS',
  notificarAlteracoesPermissoes: 'HR_NOTIFICAR_ALTERACOES_PERMISSOES',
};
export const HR_SETTINGS_KEYS = KEYS;

const BOOL_FIELDS: (keyof HrSecurityPolicy)[] = [
  'forcarTrocaSenhaPrimeiroAcesso', 'autenticacaoDoisFatores', 'permitirMultiplosLogins',
  'bloqueioAutomatico', 'enviarCredenciaisPorEmail', 'notificarBloqueios', 'notificarAlteracoesPermissoes',
];

export function parseHrSecurityPolicy(raw: Record<string, string>): HrSecurityPolicy {
  const policy = { ...DEFAULT_HR_SECURITY_POLICY };
  for (const field of Object.keys(KEYS) as (keyof HrSecurityPolicy)[]) {
    const value = raw[KEYS[field]];
    if (value === undefined) continue;
    if (BOOL_FIELDS.includes(field)) (policy[field] as boolean) = value === 'true';
    else if (field === 'politicaSenha') (policy.politicaSenha as string) = value;
    else (policy[field] as number) = Number(value) || (DEFAULT_HR_SECURITY_POLICY[field] as number);
  }
  return policy;
}

export function serializeHrSecurityPolicy(policy: HrSecurityPolicy): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of Object.keys(KEYS) as (keyof HrSecurityPolicy)[]) {
    out[KEYS[field]] = String(policy[field]);
  }
  return out;
}

// Limites de sanidade — validados no PATCH (HrController/HrService), nunca
// confiados do corpo da requisição sem checagem.
export const TEMPO_SESSAO_MIN_MINUTOS = 5;
export const TEMPO_SESSAO_MAX_MINUTOS = 1440; // 24h
export const TENTATIVAS_LOGIN_MIN = 3;
export const TENTATIVAS_LOGIN_MAX = 20;
