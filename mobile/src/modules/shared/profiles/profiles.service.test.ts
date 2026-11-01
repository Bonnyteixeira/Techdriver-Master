// RN-075 / TELA-11 — mesma conta como passageiro e motorista.
jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn() } }));
jest.mock('@core/storage/secureStore', () => ({ secureStorage: { setToken: jest.fn(), setRefreshToken: jest.fn() } }));
jest.mock('expo-file-system', () => ({ File: jest.fn().mockImplementation(() => ({ base64: async () => 'QUJD' })) }));

import { api } from '@core/api/axios';
import { secureStorage } from '@core/storage/secureStore';
import { isContaExistente, profilesService } from './profiles.service';
import { driverRegistrationService } from '@modules/driver-registration/services/driverRegistration.service';

describe('RN-075 — perfis da conta', () => {
  beforeEach(() => jest.clearAllMocks());

  it('trocar perfil grava a nova sessão devolvida pelo backend (papel novo)', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { access_token: 'a2', refresh_token: 'r2', user: { id: 'u', role: 'DRIVER' } } } });
    const step = await profilesService.trocar('DRIVER');
    expect(api.post).toHaveBeenCalledWith('/auth/profiles/switch', { role: 'DRIVER' });
    expect(secureStorage.setToken).toHaveBeenCalledWith('a2');
    expect(step).toEqual({ kind: 'session', user: expect.objectContaining({ role: 'driver' }) });
  });

  it('criar perfil de passageiro envia os termos aceitos', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { ativo: 'DRIVER', disponiveis: ['DRIVER', 'PASSENGER'] } } });
    await profilesService.criarPassageiro([{ documentType: 'TERMOS_USO', versao: '1.0' }]);
    expect(api.post).toHaveBeenCalledWith('/auth/profiles/passenger', { termos: [{ documentType: 'TERMOS_USO', versao: '1.0' }] });
  });

  it('conta existente = passageiro autenticado', () => {
    expect(isContaExistente({ role: 'passenger' })).toBe(true);
    expect(isContaExistente({ role: 'driver' })).toBe(false);
    expect(isContaExistente(null)).toBe(false);
  });

  it('cadastro de motorista da conta de passageiro não envia e-mail/senha/tenant e não troca a sessão', async () => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { motorista: { status: 'PENDENTE' } } } });
    await driverRegistrationService.registerExistingAccount({
      tenantId: 't', personal: { name: 'A', lastName: 'B', email: 'x@y.com', phone: '11999999999', cpf: '52998224725', birthDate: '01/01/1990', sexo: 'FEMININO', cnhNumero: '12345678901', cnhCategoria: 'B', cnhValidade: '31/12/2099' },
      address: { zipCode: '', country: '', address: '', addressNumber: '', addressComplement: '', neighborhood: '', city: '', state: '' },
      selfieUri: null, vehicle: { marca: 'F', modelo: 'U', ano: 2020, cor: 'B', placa: 'ABC1D23', serviceCategoryId: 'c' },
      documents: {}, selectedServiceOptions: [], banking: { bank: 'B', agency: '1', account: '2', accountType: 'CORRENTE', pixKeyType: 'CPF', pixKeyValue: '52998224725' } as any,
      password: '', contractId: 'ct', contractAccepted: true, lgpdAccepted: true, termos: [], phoneVerificationToken: '', billingPlanId: 'p',
    } as any);
    const [url, body] = (api.post as jest.Mock).mock.calls[0];
    expect(url).toBe('/drivers/register/existing-account');
    expect(body).not.toHaveProperty('email');
    expect(body).not.toHaveProperty('password');
    expect(body).not.toHaveProperty('tenantId');
    expect(body).not.toHaveProperty('phoneVerificationToken');
    expect(secureStorage.setToken).not.toHaveBeenCalled();
  });
});
