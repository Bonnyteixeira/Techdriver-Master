// P0-23 — o app coletava "Autorizo o tratamento dos meus dados (LGPD)" na
// tela do contrato e nunca enviava o aceite ao backend.
jest.mock('expo-file-system', () => ({ File: jest.fn().mockImplementation(() => ({ base64: async () => 'QUJD' })) }));
jest.mock('@core/api/axios', () => ({ api: { post: jest.fn(), get: jest.fn() } }));
jest.mock('@core/storage/secureStore', () => ({
  secureStorage: { setToken: jest.fn(), setRefreshToken: jest.fn() },
}));

import { api } from '@core/api/axios';
import { driverRegistrationService, RegisterDriverPayload } from './driverRegistration.service';

const payload = (over: Partial<RegisterDriverPayload> = {}): RegisterDriverPayload => ({
  tenantId: 't-1',
  personal: { name: 'Ana', lastName: 'Lima', email: 'ana@x.com', phone: '11999999999', cpf: '52998224725', birthDate: '01/01/1990', sexo: 'FEMININO' as any, cnhNumero: '123.456.789-01', cnhCategoria: 'B', cnhValidade: '31/12/2099' },
  address: { zipCode: '', country: '', address: '', addressNumber: '', addressComplement: '', neighborhood: '', city: '', state: '' },
  selfieUri: null,
  vehicle: { marca: 'Fiat', modelo: 'Uno', ano: 2020, cor: 'Branco', placa: 'ABC1D23', serviceCategoryId: 'c-1' },
  documents: {},
  selectedServiceOptions: [],
  banking: { bank: 'B', agency: '1', account: '2', accountType: 'CORRENTE' as any, pixKeyType: 'CPF' as any, pixKeyValue: '52998224725' },
  password: 'SenhaForte@123',
  contractId: 'ct-1',
  contractAccepted: true,
  lgpdAccepted: true,
  billingPlanId: 'p-1',
  ...over,
} as RegisterDriverPayload);

describe('driverRegistrationService.register', () => {
  beforeEach(() => {
    (api.post as jest.Mock).mockResolvedValue({ data: { data: { access_token: 'a', refresh_token: 'r', user: {}, motorista: { status: 'PENDENTE' } } } });
  });

  it('envia o aceite LGPD coletado na tela do contrato', async () => {
    await driverRegistrationService.register(payload());
    const body = (api.post as jest.Mock).mock.calls[0][1];
    expect(body.lgpdAccepted).toBe(true);
    expect(body.contractAccepted).toBe(true);
  });

  it('RN-039: envia a CNH (só dígitos, validade em ISO)', async () => {
    await driverRegistrationService.register(payload());
    const body = (api.post as jest.Mock).mock.calls.at(-1)[1];
    expect(body).toEqual(expect.objectContaining({ cnhNumero: '12345678901', cnhCategoria: 'B', cnhValidade: '2099-12-31' }));
  });

  it('F0-04: envia as fotos do veículo como data URL por posição', async () => {
    await driverRegistrationService.register(payload({ vehiclePhotos: { FRONTAL: 'file:///f.jpg', TRASEIRA: 'file:///t.jpg' } }));
    const body = (api.post as jest.Mock).mock.calls.at(-1)[1];
    expect(body.vehiclePhotos).toEqual([
      { tipo: 'FRONTAL', dataUrl: 'data:image/jpeg;base64,QUJD' },
      { tipo: 'TRASEIRA', dataUrl: 'data:image/jpeg;base64,QUJD' },
    ]);
  });

  it('não converte a ausência do aceite em true', async () => {
    await driverRegistrationService.register(payload({ lgpdAccepted: false }));
    const body = (api.post as jest.Mock).mock.calls.at(-1)[1];
    expect(body.lgpdAccepted).toBe(false);
  });
});
