// P0-15 — o login do app gravava `undefined` como token quando o backend
// respondia { mfaRequired | mfaSetupRequired | passwordChangeRequired, tempToken }.
jest.mock('@core/api/axios', () => ({ api: { post: jest.fn(), get: jest.fn() } }));
jest.mock('@core/storage/secureStore', () => ({
  secureStorage: { setToken: jest.fn(), setRefreshToken: jest.fn() },
}));

import { api } from '@core/api/axios';
import { secureStorage } from '@core/storage/secureStore';
import { authService, resolveLoginResponse } from './auth.service';
import { rotaDaEtapa, mensagemErroEtapa } from '@modules/auth/login-steps/loginSteps';
import { Routes } from '@navigation/routes';

const post = api.post as jest.Mock;

describe('P0-15 — etapas do login', () => {
  beforeEach(() => jest.clearAllMocks());

  it.each([
    [{ mfaRequired: true, tempToken: 't1' }, 'mfa'],
    [{ mfaSetupRequired: true, tempToken: 't2' }, 'mfa_setup'],
    [{ passwordChangeRequired: true, tempToken: 't3' }, 'password_change'],
  ])('resposta %j vira a etapa %s e não grava token', async (data, kind) => {
    post.mockResolvedValue({ data: { data } });
    const step = await authService.login({ email: 'a@b.com', password: 'x' });
    expect(step.kind).toBe(kind);
    expect(secureStorage.setToken).not.toHaveBeenCalled();
    expect(secureStorage.setRefreshToken).not.toHaveBeenCalled();
  });

  it('sessão completa grava os tokens e normaliza o papel', async () => {
    post.mockResolvedValue({ data: { data: { access_token: 'at', refresh_token: 'rt', user: { id: 'u', role: 'DRIVER' } } } });
    const step = await authService.login({ email: 'a@b.com', password: 'x' });
    expect(step).toEqual({ kind: 'session', user: expect.objectContaining({ role: 'driver' }) });
    expect(secureStorage.setToken).toHaveBeenCalledWith('at');
    expect(secureStorage.setRefreshToken).toHaveBeenCalledWith('rt');
  });

  it('resposta sem tokens nem etapa conhecida é erro (nunca grava undefined)', async () => {
    await expect(resolveLoginResponse({ user: { id: 'u' } })).rejects.toThrow('login_resposta_invalida');
    await expect(resolveLoginResponse(undefined)).rejects.toThrow('login_resposta_invalida');
    expect(secureStorage.setToken).not.toHaveBeenCalled();
  });

  it('validateMfa/completeMfaSetup/completePasswordChange chamam as rotas do backend com o tempToken', async () => {
    post.mockResolvedValue({ data: { data: { access_token: 'at', refresh_token: 'rt', user: { id: 'u', role: 'PASSENGER' } } } });
    await authService.validateMfa('tmp', '123456');
    expect(post).toHaveBeenLastCalledWith('/auth/mfa/validate', { tempToken: 'tmp', code: '123456' });
    await authService.completeMfaSetup('tmp', '654321');
    expect(post).toHaveBeenLastCalledWith('/auth/mfa/verify-setup-token', { tempToken: 'tmp', code: '654321' });
    post.mockResolvedValue({ data: { data: { mfaRequired: true, tempToken: 'novo' } } });
    const step = await authService.completePasswordChange('tmp', 'Nova@Senha123', 'Nova@Senha123');
    expect(post).toHaveBeenLastCalledWith('/auth/complete-password-change', { tempToken: 'tmp', newPassword: 'Nova@Senha123', confirmPassword: 'Nova@Senha123' });
    // troca de senha ainda pode exigir MFA (mesmo gate do backend)
    expect(step).toEqual({ kind: 'mfa', tempToken: 'novo' });
  });

  it('rotaDaEtapa leva cada etapa à tela certa', () => {
    expect(rotaDaEtapa({ kind: 'mfa', tempToken: 'a' })).toEqual({ name: Routes.MFA_VERIFY, params: { tempToken: 'a', mode: 'verify' } });
    expect(rotaDaEtapa({ kind: 'mfa_setup', tempToken: 'b' })).toEqual({ name: Routes.MFA_VERIFY, params: { tempToken: 'b', mode: 'setup' } });
    expect(rotaDaEtapa({ kind: 'password_change', tempToken: 'c' })).toEqual({ name: Routes.PASSWORD_CHANGE_REQUIRED, params: { tempToken: 'c' } });
    expect(rotaDaEtapa({ kind: 'session', user: { id: 'u' } as any })).toBeNull();
  });

  it('tempToken expirado manda recomeçar pelo login', () => {
    const e = mensagemErroEtapa({ response: { status: 401, data: { message: 'Token temporário inválido ou expirado' } } });
    expect(e.restart).toBe(true);
  });
});
