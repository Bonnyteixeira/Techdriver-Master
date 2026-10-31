import { Test, TestingModule } from '@nestjs/testing';
import { getDataSourceToken } from '@nestjs/typeorm';
import { PublicLocationsService } from './public-locations.service';
import { Tenant, TenantStatus, TenantType } from '../tenants/entities/tenant.entity';

// Auditoria do módulo Franquias — "ao ativar uma franquia, a cidade aparece
// no app". Esta é a única fonte da tela de Localização do onboarding
// (GET /public/franchise-locations, pública): valida que franquia ATIVO com
// cidade/estado entra, e que os casos que NÃO deveriam entrar ficam de fora.

const makeTenant = (over: Partial<Tenant>): Tenant => ({
  id: 'id', name: 'Franquia', slug: 's', tenantType: TenantType.FRANQUIA,
  status: TenantStatus.ATIVO, city: 'Catanduva', state: 'SP', country: 'BR',
  createdAt: new Date(), ...over,
} as Tenant);

describe('PublicLocationsService.listActiveLocations', () => {
  let service: PublicLocationsService;
  let tenants: Tenant[];

  const mockDataSource = {
    getRepository: () => ({ find: jest.fn().mockImplementation(() => Promise.resolve(tenants)) }),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PublicLocationsService,
        { provide: getDataSourceToken(), useValue: mockDataSource },
      ],
    }).compile();
    service = module.get(PublicLocationsService);
  });

  it('inclui franquia ATIVO com cidade/estado', async () => {
    tenants = [makeTenant({ id: 't1', city: 'Catanduva', state: 'SP' })];
    const r = await service.listActiveLocations();
    expect(r).toEqual([{ pais: 'BR', estado: 'SP', cidade: 'Catanduva', tenantId: 't1', tenantName: 'Franquia' }]);
  });

  it('exclui franquia ATIVO sem cidade ou sem estado', async () => {
    tenants = [
      makeTenant({ id: 't1', city: '', state: 'SP' }),
      makeTenant({ id: 't2', city: 'X', state: '   ' }),
    ];
    expect(await service.listActiveLocations()).toEqual([]);
  });

  it('exclui a TechDriver Holding (Matriz) mesmo ATIVO e com cidade — não é cidade de operação', async () => {
    tenants = [
      makeTenant({ id: 'h', slug: 'techdriver-holding', tenantType: TenantType.PROPRIA, city: 'São Paulo', state: 'SP' }),
      makeTenant({ id: 't1', city: 'Catanduva', state: 'SP' }),
    ];
    expect((await service.listActiveLocations()).map((l) => l.tenantId)).toEqual(['t1']);
  });

  it('normaliza country nulo para BR (linha antiga sem default)', async () => {
    tenants = [makeTenant({ id: 't1', country: null as any, city: 'Rio Claro', state: 'SP' })];
    const [loc] = await service.listActiveLocations();
    expect(loc.pais).toBe('BR');
  });

  it('resolve cidade duplicada (2 franquias ATIVO na mesma cidade) para a mais antiga', async () => {
    tenants = [
      makeTenant({ id: 'antiga', tenantName: 'A', city: 'Bauru', state: 'SP' } as any),
      makeTenant({ id: 'nova', city: 'Bauru', state: 'SP' }),
    ];
    const r = await service.listActiveLocations();
    expect(r).toHaveLength(1);
    expect(r[0].tenantId).toBe('antiga');
  });
});
