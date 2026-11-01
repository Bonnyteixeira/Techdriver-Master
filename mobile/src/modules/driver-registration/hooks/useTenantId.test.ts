// F0-06 — sem fallback para "o tenant ATIVO mais antigo" no cadastro.
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));

import { api } from '@core/api/axios';
import { resolverTenantCadastro, SEM_CIDADE_MSG } from './useTenantId';
import { passengerRegistrationService } from '../../passenger-registration/services/passengerRegistration.service';

describe('F0-06 — tenant do cadastro só vem da Localização', () => {
  it('sem cidade escolhida: erro explícito e nenhuma chamada ao servidor', () => {
    const r = resolverTenantCadastro(null);
    expect(r).toEqual({ tenantId: null, loading: false, error: SEM_CIDADE_MSG });
    expect(api.get).not.toHaveBeenCalled();
  });

  it('com cidade escolhida: usa exatamente esse tenant', () => {
    expect(resolverTenantCadastro('t-cidade')).toEqual({ tenantId: 't-cidade', loading: false, error: null });
  });

  it('passageiro: busca a operação sempre com o tenantId (nunca sem parâmetro)', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: { id: 't-cidade', name: 'X', enabledPaymentMethods: ['PIX'] } } });
    await passengerRegistrationService.fetchDefaultTenant('t-cidade');
    expect(api.get).toHaveBeenCalledWith('/tenants/public/default', { params: { tenantId: 't-cidade' } });
  });
});
