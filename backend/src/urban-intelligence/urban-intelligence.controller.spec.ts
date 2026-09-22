import { Test, TestingModule } from '@nestjs/testing';
import { UrbanIntelligenceController } from './urban-intelligence.controller';
import { UrbanIntelligenceService } from './urban-intelligence.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';

const allowGuard = { canActivate: () => true };

const mockSvc = {
  getDashboard: jest.fn(),
  getWeather: jest.fn(),
  getMobilidade: jest.fn(),
  getInsights: jest.fn(),
  listStrategicPoints: jest.fn(),
  getStrategicPoint: jest.fn(),
  createStrategicPoint: jest.fn(),
  updateStrategicPoint: jest.fn(),
  removeStrategicPoint: jest.fn(),
  listUrbanEvents: jest.fn(),
  getUrbanEvent: jest.fn(),
  createUrbanEvent: jest.fn(),
  updateUrbanEvent: jest.fn(),
  removeUrbanEvent: jest.fn(),
  getZonasComMovimento: jest.fn(),
  listCriticalRoutes: jest.fn(),
  createCriticalRoute: jest.fn(),
  updateCriticalRoute: jest.fn(),
  removeCriticalRoute: jest.fn(),
};

describe('UrbanIntelligenceController', () => {
  let controller: UrbanIntelligenceController;
  const user = { role: 'TENANT_ADMIN', tenantId: 't1', sub: 'u1' };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [UrbanIntelligenceController],
      providers: [{ provide: UrbanIntelligenceService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<UrbanIntelligenceController>(UrbanIntelligenceController);
    jest.clearAllMocks();
  });

  it('getDashboard repassa usuário e tenantId', async () => {
    mockSvc.getDashboard.mockResolvedValue({ ok: true });
    const result = await controller.getDashboard(user, 't1');
    expect(mockSvc.getDashboard).toHaveBeenCalledWith(user, 't1');
    expect(result).toEqual({ success: true, data: { ok: true } });
  });

  it('getWeather repassa cidadeId', async () => {
    mockSvc.getWeather.mockResolvedValue(null);
    const result = await controller.getWeather('11111111-1111-1111-1111-111111111111');
    expect(mockSvc.getWeather).toHaveBeenCalledWith('11111111-1111-1111-1111-111111111111');
    expect(result).toEqual({ success: true, data: null });
  });

  it('getMobilidade repassa cidadeId/usuário/tenantId', async () => {
    mockSvc.getMobilidade.mockResolvedValue([]);
    const result = await controller.getMobilidade(user, 'city-1', 't1');
    expect(mockSvc.getMobilidade).toHaveBeenCalledWith('city-1', user, 't1');
    expect(result).toEqual({ success: true, data: [] });
  });

  it('getInsights repassa usuário e tenantId', async () => {
    mockSvc.getInsights.mockResolvedValue({ insights: [] });
    const result = await controller.getInsights(user, 't1');
    expect(mockSvc.getInsights).toHaveBeenCalledWith(user, 't1');
    expect(result).toEqual({ success: true, data: { insights: [] } });
  });

  it('getZonasComMovimento repassa usuário e tenantId', async () => {
    mockSvc.getZonasComMovimento.mockResolvedValue([]);
    const result = await controller.getZonasComMovimento(user, 't1');
    expect(mockSvc.getZonasComMovimento).toHaveBeenCalledWith(user, 't1');
    expect(result).toEqual({ success: true, data: [] });
  });

  it('createStrategicPoint repassa dto/usuário/userId', async () => {
    const dto = { nome: 'Aeroporto', tipo: 'AEROPORTO' } as any;
    mockSvc.createStrategicPoint.mockResolvedValue({ id: 'p1' });
    const result = await controller.createStrategicPoint(dto, user, 'u1');
    expect(mockSvc.createStrategicPoint).toHaveBeenCalledWith(dto, user, 'u1');
    expect(result).toEqual({ success: true, message: 'Ponto estratégico criado com sucesso', data: { id: 'p1' } });
  });

  it('removeUrbanEvent responde com sucesso', async () => {
    mockSvc.removeUrbanEvent.mockResolvedValue(undefined);
    const result = await controller.removeUrbanEvent('e1', user, 'u1');
    expect(mockSvc.removeUrbanEvent).toHaveBeenCalledWith('e1', user, 'u1');
    expect(result).toEqual({ success: true, message: 'Evento urbano removido' });
  });

  it('listCriticalRoutes repassa cidadeId/tenantId', async () => {
    mockSvc.listCriticalRoutes.mockResolvedValue([]);
    const result = await controller.listCriticalRoutes(user, '22222222-2222-2222-2222-222222222222', 't1');
    expect(mockSvc.listCriticalRoutes).toHaveBeenCalledWith(user, 't1', '22222222-2222-2222-2222-222222222222');
    expect(result).toEqual({ success: true, data: [] });
  });

  it('listCriticalRoutes rejeita cidadeId mal formado com 400 (nunca deixa cair no cast uuid do Postgres)', async () => {
    await expect(controller.listCriticalRoutes(user, 'nao-e-um-uuid', 't1')).rejects.toThrow('tenantId inválido — informe um UUID.');
    expect(mockSvc.listCriticalRoutes).not.toHaveBeenCalled();
  });

  it('getDashboard rejeita ?tenantId= mal formado vindo de papel Matriz com 400', async () => {
    const master = { role: 'MASTER_ADMIN', tenantId: null, sub: 'u1' };
    await expect(controller.getDashboard(master, "' OR 1=1;--")).rejects.toThrow('tenantId inválido — informe um UUID.');
    expect(mockSvc.getDashboard).not.toHaveBeenCalled();
  });
});
