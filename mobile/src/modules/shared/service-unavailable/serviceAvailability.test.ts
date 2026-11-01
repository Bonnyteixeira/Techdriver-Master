// RN-036 / TELA-09 / TELA-10 — 409 TENANT_NOT_PRODUCTION_READY leva à tela
// "serviço indisponível" (antes o app mostrava a mensagem crua).
import { isTenantIndisponivel, rotaServicoIndisponivel } from './serviceAvailability';
import { Routes } from '@navigation/routes';

describe('TELA-09 — serviço indisponível', () => {
  const err409 = { response: { status: 409, data: { code: 'TENANT_NOT_PRODUCTION_READY', message: 'Ainda não atendemos aqui.' } } };

  it('reconhece só o 409 de prontidão', () => {
    expect(isTenantIndisponivel(err409)).toBe(true);
    expect(isTenantIndisponivel({ response: { status: 409, data: { code: 'TERMS_VERSION_OUTDATED' } } })).toBe(false);
    expect(isTenantIndisponivel({ response: { status: 401 } })).toBe(false);
    expect(isTenantIndisponivel(new Error('rede'))).toBe(false);
  });

  it('leva à rota SERVICE_UNAVAILABLE com a mensagem do servidor', () => {
    expect(rotaServicoIndisponivel(err409)).toEqual({ name: Routes.SERVICE_UNAVAILABLE, params: { message: 'Ainda não atendemos aqui.' } });
  });

  it('rotas de serviço indisponível e troca de cidade existem', () => {
    expect(Routes.SERVICE_UNAVAILABLE).toBe('ServiceUnavailable');
    expect(Routes.CHANGE_CITY).toBe('ChangeCity');
  });
});
