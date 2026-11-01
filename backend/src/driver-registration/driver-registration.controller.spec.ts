import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DriverRegistrationController } from './driver-registration.controller';
import { DriverRegistrationService } from './driver-registration.service';

// HTTP real (porta efêmera): as rotas públicas do autocadastro com `tenantId`
// obrigatório respondiam 500 quando ele faltava — o TypeORM recusa
// `where: { tenantId: undefined }`. Visto ao vivo na varredura de regressão
// do RLS Fase B (scripts/audit/rls-fase-b/regressao-http.mjs).
const ROTAS = ['document-types', 'vehicle-categories', 'service-options', 'contract', 'billing-modalities'];
const TENANT = '35d572e1-4df6-47b8-96fd-75c5db78b58a';

describe('DriverRegistrationController — tenantId obrigatório', () => {
  let app: INestApplication;
  let url: string;
  const svc = {
    listDocumentTypes: jest.fn().mockResolvedValue([]),
    listVehicleCategories: jest.fn().mockResolvedValue([]),
    listServiceOptions: jest.fn().mockResolvedValue([]),
    getContract: jest.fn().mockResolvedValue(null),
    listBillingModalities: jest.fn().mockResolvedValue({ flags: {}, plans: [] }),
    getTenantById: jest.fn().mockResolvedValue({ id: TENANT, name: 'Franquia', enabledPaymentMethods: ['PIX'] }),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [DriverRegistrationController],
      providers: [{ provide: DriverRegistrationService, useValue: svc }],
    }).compile();
    app = moduleRef.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    url = await app.getUrl();
  });

  afterAll(() => app.close());

  it.each(ROTAS)('%s sem tenantId → 400 e o service nem é chamado', async (rota) => {
    const r = await fetch(`${url}/drivers/registration/${rota}`);
    expect(r.status).toBe(400);
  });

  it.each(ROTAS)('%s com tenantId malformado → 400', async (rota) => {
    const r = await fetch(`${url}/drivers/registration/${rota}?tenantId=nao-e-uuid`);
    expect(r.status).toBe(400);
  });

  it.each(ROTAS)('%s com tenantId válido → 200', async (rota) => {
    const r = await fetch(`${url}/drivers/registration/${rota}?tenantId=${TENANT}`);
    expect(r.status).toBe(200);
  });

  // F0-06 — sem fallback para "o 1º tenant ATIVO" (podia ser a Holding).
  it('F0-06: tenants/public/default sem tenantId → 400 (não devolve mais o 1º ATIVO)', async () => {
    const r = await fetch(`${url}/tenants/public/default`);
    expect(r.status).toBe(400);
  });

  it('F0-06: tenants/public/default com tenantId → só aquele tenant', async () => {
    const r = await fetch(`${url}/tenants/public/default?tenantId=${TENANT}`);
    expect(r.status).toBe(200);
    expect((await r.json()).data.id).toBe(TENANT);
  });

  it('F0-06: tenant inexistente/Holding (service devolve null) → 404', async () => {
    svc.getTenantById.mockResolvedValueOnce(null);
    const r = await fetch(`${url}/tenants/public/default?tenantId=${TENANT}`);
    expect(r.status).toBe(404);
  });

  it('o service só recebeu tenantId válido', () => {
    for (const fn of Object.values(svc).filter((f) => f !== svc.getTenantById)) {
      for (const [arg] of fn.mock.calls) expect(arg).toBe(TENANT);
      expect(fn).toHaveBeenCalledTimes(1);
    }
  });
});
