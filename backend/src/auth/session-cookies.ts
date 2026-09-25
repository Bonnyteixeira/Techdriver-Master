import type { Request, Response, CookieOptions } from 'express';

// ─────────────────────────────────────────────────────────────────────────────
//  Sessão do PAINEL em cookie HttpOnly (2026-09-25).
//
//  Antes: access e refresh token do painel ficavam no localStorage — qualquer
//  XSS lia os dois e levava a sessão (refresh de 7 dias) para fora.
//  Agora, no "modo cookie" (header `X-Auth-Mode: cookie`, enviado pelo painel):
//    • os tokens vão SÓ em cookies HttpOnly + Secure + SameSite=Strict — o JS
//      da página (inclusive um script injetado) não consegue lê-los;
//    • o corpo da resposta NÃO traz os tokens;
//    • o refresh lido do cookie nunca devolve token no corpo, com ou sem
//      header: senão um XSS chamaria POST /auth/refresh (o cookie vai junto)
//      e leria os tokens novos da resposta.
//  O app mobile continua no modo antigo (Authorization: Bearer + refresh no
//  corpo), que não muda nada.
//
//  CSRF: SameSite=Strict impede o navegador de enviar o cookie em request
//  vindo de outro site; além disso o access token do cookie só é aceito com o
//  header X-Auth-Mode, que um formulário/imagem de outro site não consegue
//  enviar e que o CORS (lista de origens) barra em fetch cross-origin.
//  SameSite=Strict (e não Lax) porque o painel e a API são a mesma origem
//  (nginx faz proxy de /api e /socket.io) — nenhum fluxo legítimo chega de
//  outro site com a sessão. Ver SECURITY.md.
// ─────────────────────────────────────────────────────────────────────────────
export const COOKIE_ACCESS = 'td_at';
export const COOKIE_REFRESH = 'td_rt';
export const HEADER_MODO_SESSAO = 'x-auth-mode';

const prefixo = () => `/${(process.env.API_PREFIX || 'api/v1').replace(/^\/+|\/+$/g, '')}`;

export function lerCookies(header?: string | null): Record<string, string> {
  const saida: Record<string, string> = {};
  if (!header) return saida;
  for (const parte of header.split(';')) {
    const i = parte.indexOf('=');
    if (i <= 0) continue;
    const nome = parte.slice(0, i).trim();
    if (!nome || nome in saida) continue;
    try { saida[nome] = decodeURIComponent(parte.slice(i + 1).trim()); } catch { /* valor malformado: ignora */ }
  }
  return saida;
}

export function pediuModoCookie(req: Pick<Request, 'headers'>): boolean {
  return String(req.headers?.[HEADER_MODO_SESSAO] ?? '').toLowerCase() === 'cookie';
}

/** Extrator do access token para a JwtStrategy (só com o header do modo cookie — defesa CSRF). */
export function accessDoCookie(req: Request): string | null {
  if (!pediuModoCookie(req)) return null;
  return lerCookies(req.headers?.cookie)[COOKIE_ACCESS] || null;
}

/** Extrator do refresh token (cookie restrito ao caminho /auth). */
export function refreshDoCookie(req: Request): string | null {
  if (!pediuModoCookie(req)) return null;
  return lerCookies(req.headers?.cookie)[COOKIE_REFRESH] || null;
}

/** Access token de um handshake de WebSocket (o navegador envia os cookies da mesma origem). */
export function accessDoHandshake(cookieHeader?: string | string[]): string | null {
  const bruto = Array.isArray(cookieHeader) ? cookieHeader.join('; ') : cookieHeader;
  return lerCookies(bruto)[COOKIE_ACCESS] || null;
}

function expiraEmMs(jwt: string, padraoMs: number): number {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
    if (typeof payload.exp === 'number') return Math.max(0, payload.exp * 1000 - Date.now());
  } catch { /* token opaco: usa o padrão */ }
  return padraoMs;
}

function base(): CookieOptions {
  return {
    httpOnly: true,
    // COOKIE_SECURE=false só para teste por HTTP fora de localhost (navegadores
    // já aceitam Secure em http://localhost).
    secure: process.env.COOKIE_SECURE !== 'false',
    sameSite: 'strict',
  };
}

export function gravarSessao(res: Response, tokens: { access_token: string; refresh_token: string }): void {
  res.cookie(COOKIE_ACCESS, tokens.access_token, {
    ...base(), path: '/', maxAge: expiraEmMs(tokens.access_token, 15 * 60 * 1000),
  });
  res.cookie(COOKIE_REFRESH, tokens.refresh_token, {
    ...base(), path: `${prefixo()}/auth`, maxAge: expiraEmMs(tokens.refresh_token, 7 * 24 * 3600 * 1000),
  });
}

export function limparSessao(res: Response): void {
  res.clearCookie(COOKIE_ACCESS, { ...base(), path: '/' });
  res.clearCookie(COOKIE_REFRESH, { ...base(), path: `${prefixo()}/auth` });
}

/**
 * Resposta de qualquer rota que emite tokens (login, MFA, troca de senha,
 * refresh). No modo cookie grava os cookies e tira os tokens do corpo.
 */
export function responderSessao<T extends Record<string, any>>(
  req: Pick<Request, 'headers'>, res: Response, dados: T, forcarCookie = false,
): T | (Omit<T, 'access_token' | 'refresh_token'> & { sessao: 'cookie' }) {
  if (!dados?.access_token || !dados?.refresh_token) return dados;
  if (!forcarCookie && !pediuModoCookie(req)) return dados;
  gravarSessao(res, { access_token: dados.access_token, refresh_token: dados.refresh_token });
  const { access_token: _a, refresh_token: _r, ...resto } = dados;
  return { ...resto, sessao: 'cookie' as const };
}
