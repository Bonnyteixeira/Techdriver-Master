import {
  accessDoCookie, accessDoHandshake, COOKIE_ACCESS, COOKIE_REFRESH, lerCookies, limparSessao, refreshDoCookie, responderSessao,
} from './session-cookies';

const jwt = (expEmSeg: number) =>
  `h.${Buffer.from(JSON.stringify({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + expEmSeg })).toString('base64url')}.s`;
const res = () => ({ cookie: jest.fn(), clearCookie: jest.fn() }) as any;
const req = (headers: Record<string, string> = {}) => ({ headers }) as any;

describe('Sessão do painel em cookie HttpOnly', () => {
  const tokens = { access_token: jwt(900), refresh_token: jwt(7 * 24 * 3600), user: { id: 'u1' } };

  it('modo cookie: grava 2 cookies HttpOnly + Secure + SameSite=Strict e TIRA os tokens do corpo', () => {
    const r = res();
    const corpo = responderSessao(req({ 'x-auth-mode': 'cookie' }), r, tokens) as any;
    expect(corpo).toEqual({ user: { id: 'u1' }, sessao: 'cookie' });
    expect(JSON.stringify(corpo)).not.toContain(tokens.access_token);
    const [[nA, vA, oA], [nR, vR, oR]] = r.cookie.mock.calls;
    expect([nA, vA]).toEqual([COOKIE_ACCESS, tokens.access_token]);
    expect(oA).toMatchObject({ httpOnly: true, secure: true, sameSite: 'strict', path: '/' });
    expect(oA.maxAge).toBeGreaterThan(880_000);
    expect(oA.maxAge).toBeLessThanOrEqual(900_000);
    expect([nR, vR]).toEqual([COOKIE_REFRESH, tokens.refresh_token]);
    expect(oR).toMatchObject({ httpOnly: true, secure: true, sameSite: 'strict', path: '/api/v1/auth' });
  });

  it('sem o header (app mobile): corpo inalterado com os tokens, nenhum cookie', () => {
    const r = res();
    expect(responderSessao(req(), r, tokens)).toBe(tokens);
    expect(r.cookie).not.toHaveBeenCalled();
  });

  it('refresh vindo do cookie: resposta SEMPRE só em cookie, mesmo sem o header (XSS não lê tokens novos)', () => {
    const r = res();
    const corpo = responderSessao(req(), r, tokens, true) as any;
    expect(corpo.access_token).toBeUndefined();
    expect(corpo.refresh_token).toBeUndefined();
    expect(r.cookie).toHaveBeenCalledTimes(2);
  });

  it('resposta sem tokens (MFA pendente, troca de senha): passa direto', () => {
    const r = res();
    const pendente = { mfaRequired: true, tempToken: 't' };
    expect(responderSessao(req({ 'x-auth-mode': 'cookie' }), r, pendente)).toBe(pendente);
    expect(r.cookie).not.toHaveBeenCalled();
  });

  it('CSRF: cookie de access/refresh só é aceito com o header X-Auth-Mode', () => {
    const cookie = `${COOKIE_ACCESS}=AAA; ${COOKIE_REFRESH}=RRR`;
    expect(accessDoCookie(req({ cookie }))).toBeNull();
    expect(refreshDoCookie(req({ cookie }))).toBeNull();
    expect(accessDoCookie(req({ cookie, 'x-auth-mode': 'cookie' }))).toBe('AAA');
    expect(refreshDoCookie(req({ cookie, 'x-auth-mode': 'cookie' }))).toBe('RRR');
  });

  it('handshake de WebSocket: lê o access do cookie (string ou array)', () => {
    expect(accessDoHandshake(`outro=1; ${COOKIE_ACCESS}=TOK`)).toBe('TOK');
    expect(accessDoHandshake([`a=1`, `${COOKIE_ACCESS}=TOK2`])).toBe('TOK2');
    expect(accessDoHandshake(undefined)).toBeNull();
  });

  it('logout: apaga os dois cookies nos mesmos caminhos em que foram gravados', () => {
    const r = res();
    limparSessao(r);
    expect(r.clearCookie).toHaveBeenCalledWith(COOKIE_ACCESS, expect.objectContaining({ path: '/' }));
    expect(r.clearCookie).toHaveBeenCalledWith(COOKIE_REFRESH, expect.objectContaining({ path: '/api/v1/auth' }));
  });

  it('parser de cookie: ignora malformado, não deixa um nome repetido sobrescrever o primeiro', () => {
    expect(lerCookies('a=1; ; =x; b=%E0%A4%A; a=2; c=ok')).toEqual({ a: '1', c: 'ok' });
  });

  it('COOKIE_SECURE=false desliga só o Secure (teste por HTTP fora de localhost)', () => {
    process.env.COOKIE_SECURE = 'false';
    const r = res();
    responderSessao(req({ 'x-auth-mode': 'cookie' }), r, tokens);
    expect(r.cookie.mock.calls[0][2]).toMatchObject({ secure: false, httpOnly: true, sameSite: 'strict' });
    delete process.env.COOKIE_SECURE;
  });
});
