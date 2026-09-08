import { Test, TestingModule } from '@nestjs/testing';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';
import { OccurrenceStatus } from './entities/security-occurrence.entity';
import { IncidentStage } from './entities/security-incident.entity';
import { RiskTarget } from './entities/security-risk-overlay.entity';
import { FraudStatus } from './entities/security-fraud.entity';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { ModuleAccessGuard } from '../common/guards/module-access.guard';
import { Role } from '../roles/roles.enum';

const allowGuard = { canActivate: () => true };
// Matriz é usada na maioria dos testes porque resolveScope(matriz, 't1') => 't1'
// (repassa o tenantId da URL sem alteração) — franquia é testada à parte abaixo,
// já que ela sempre ignora o parâmetro e usa o próprio tenantId do token.
const matriz = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'u1' };
const franquia = { role: Role.TENANT_ADMIN, tenantId: 't-propria', sub: 'u2' };
const driver = { role: Role.DRIVER, tenantId: 't-propria', sub: 'u3' };
const passenger = { role: Role.PASSENGER, tenantId: 't-propria', sub: 'u4' };

const mockSvc = {
  warn: jest.fn(),
  listOccurrences: jest.fn(),
  createOccurrence: jest.fn(),
  updateOccurrenceStatus: jest.fn(),
  listIncidents: jest.fn(),
  createIncident: jest.fn(),
  advanceIncidentStage: jest.fn(),
  listRiskOverlay: jest.fn(),
  setMonitorando: jest.fn(),
  listFrauds: jest.fn(),
  createFraud: jest.fn(),
  updateFraudStatus: jest.fn(),
  listBlocks: jest.fn(),
  createBlock: jest.fn(),
  unblock: jest.fn(),
  listPanicEvents: jest.fn(),
  triggerPanic: jest.fn(),
  triggerPanicSelf: jest.fn(),
  triggerPanicSelfPassenger: jest.fn(),
  acknowledgePanic: jest.fn(),
  closePanic: jest.fn(),
  listRiskAreas: jest.fn(),
  createRiskArea: jest.fn(),
  updateRiskArea: jest.fn(),
  removeRiskArea: jest.fn(),
  getRules: jest.fn(),
  updateRules: jest.fn(),
};

describe('SecurityController', () => {
  let controller: SecurityController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [SecurityController],
      providers: [{ provide: SecurityService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .overrideGuard(ModuleAccessGuard).useValue(allowGuard)
      .compile();

    controller = module.get<SecurityController>(SecurityController);
    Object.values(mockSvc).forEach((fn) => fn.mockReset());
  });

  it('warn registra advertência', async () => {
    mockSvc.warn.mockResolvedValue(undefined);
    const result = await controller.warn('t1', { modulo: 'financeiro', registroAfetado: 'pay-1' }, matriz);
    expect(mockSvc.warn).toHaveBeenCalledWith('t1', 'u1', 'financeiro', 'pay-1');
    expect(result).toEqual({ success: true, message: 'Advertência registrada' });
  });

  it('listOccurrences retorna ocorrências envelopadas', async () => {
    mockSvc.listOccurrences.mockResolvedValue([{ id: 'o1' }]);
    const result = await controller.listOccurrences(matriz, 't1');
    expect(mockSvc.listOccurrences).toHaveBeenCalledWith('t1');
    expect(result).toEqual({ success: true, data: [{ id: 'o1' }] });
  });

  it('createOccurrence cria ocorrência', async () => {
    mockSvc.createOccurrence.mockResolvedValue({ id: 'o1' });
    const dto = { tipo: 'OUTROS', data: '2026-09-04', hora: '10:00', descricao: 'x' } as any;
    const result = await controller.createOccurrence('t1', dto, matriz);
    expect(mockSvc.createOccurrence).toHaveBeenCalledWith('t1', dto, 'u1');
    expect(result).toEqual({ success: true, message: 'Ocorrência registrada', data: { id: 'o1' } });
  });

  it('updateOccurrenceStatus atualiza status, escopado ao tenant resolvido', async () => {
    mockSvc.updateOccurrenceStatus.mockResolvedValue({ id: 'o1', status: OccurrenceStatus.RESOLVIDA });
    const result = await controller.updateOccurrenceStatus('o1', { status: OccurrenceStatus.RESOLVIDA } as any, matriz);
    expect(mockSvc.updateOccurrenceStatus).toHaveBeenCalledWith('o1', OccurrenceStatus.RESOLVIDA, undefined, 'u1');
    expect(result).toEqual({ success: true, message: 'Status atualizado', data: { id: 'o1', status: OccurrenceStatus.RESOLVIDA } });
  });

  it('franquia sempre escopa update ao próprio tenant, ignorando qualquer outro valor', async () => {
    mockSvc.updateOccurrenceStatus.mockResolvedValue({ id: 'o1' });
    await controller.updateOccurrenceStatus('o1', { status: OccurrenceStatus.RESOLVIDA } as any, franquia);
    expect(mockSvc.updateOccurrenceStatus).toHaveBeenCalledWith('o1', OccurrenceStatus.RESOLVIDA, 't-propria', 'u2');
  });

  it('listIncidents retorna incidentes', async () => {
    mockSvc.listIncidents.mockResolvedValue([{ id: 'i1' }]);
    await expect(controller.listIncidents(matriz, 't1')).resolves.toEqual({ success: true, data: [{ id: 'i1' }] });
  });

  it('createIncident cria incidente', async () => {
    mockSvc.createIncident.mockResolvedValue({ id: 'i1' });
    const dto = { titulo: 'x', classificacao: 'BAIXO' } as any;
    await expect(controller.createIncident('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Incidente criado', data: { id: 'i1' } });
  });

  it('advanceIncident avança etapa', async () => {
    mockSvc.advanceIncidentStage.mockResolvedValue({ id: 'i1', etapa: IncidentStage.INVESTIGACAO });
    await expect(controller.advanceIncident('i1', { etapa: IncidentStage.INVESTIGACAO } as any, matriz)).resolves.toEqual({
      success: true,
      message: 'Incidente avançou de etapa',
      data: { id: 'i1', etapa: IncidentStage.INVESTIGACAO },
    });
    expect(mockSvc.advanceIncidentStage).toHaveBeenCalledWith('i1', IncidentStage.INVESTIGACAO, undefined, 'u1');
  });

  it('listRiskOverlay repassa alvoTipo e tenantId resolvido', async () => {
    mockSvc.listRiskOverlay.mockResolvedValue([{ alvoId: 'm1' }]);
    await controller.listRiskOverlay(matriz, RiskTarget.MOTORISTA, 't1');
    expect(mockSvc.listRiskOverlay).toHaveBeenCalledWith(RiskTarget.MOTORISTA, 't1');
  });

  it('setMonitorando atualiza o monitoramento', async () => {
    mockSvc.setMonitorando.mockResolvedValue({ monitorando: true });
    await controller.setMonitorando(RiskTarget.MOTORISTA, 'm1', { tenantId: 't1', monitorando: true }, matriz);
    expect(mockSvc.setMonitorando).toHaveBeenCalledWith(RiskTarget.MOTORISTA, 'm1', 't1', true, 'u1');
  });

  it('listFrauds retorna fraudes', async () => {
    mockSvc.listFrauds.mockResolvedValue([{ id: 'f1' }]);
    await expect(controller.listFrauds(matriz, 't1')).resolves.toEqual({ success: true, data: [{ id: 'f1' }] });
  });

  it('createFraud registra fraude', async () => {
    mockSvc.createFraud.mockResolvedValue({ id: 'f1' });
    const dto = { tipo: 'PIX_SUSPEITO', nivelRisco: 'BAIXO', alvoTipo: 'MOTORISTA', detectadoEm: '2026-09-04T00:00:00.000Z' } as any;
    await expect(controller.createFraud('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Fraude registrada', data: { id: 'f1' } });
    expect(mockSvc.createFraud).toHaveBeenCalledWith('t1', { ...dto, detectadoEm: new Date(dto.detectadoEm) }, 'u1');
  });

  it('updateFraudStatus atualiza status da fraude', async () => {
    mockSvc.updateFraudStatus.mockResolvedValue({ id: 'f1', status: FraudStatus.CONFIRMADA });
    await controller.updateFraudStatus('f1', { status: FraudStatus.CONFIRMADA } as any, matriz);
    expect(mockSvc.updateFraudStatus).toHaveBeenCalledWith('f1', FraudStatus.CONFIRMADA, undefined, 'u1');
  });

  it('listBlocks retorna bloqueios', async () => {
    mockSvc.listBlocks.mockResolvedValue([{ id: 'b1' }]);
    await expect(controller.listBlocks(matriz, 't1')).resolves.toEqual({ success: true, data: [{ id: 'b1' }] });
  });

  it('createBlock registra bloqueio', async () => {
    mockSvc.createBlock.mockResolvedValue({ id: 'b1' });
    const dto = { alvoTipo: 'MOTORISTA', alvoId: 'm1', motivo: 'FRAUDE' } as any;
    await expect(controller.createBlock('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Bloqueio registrado', data: { id: 'b1' } });
  });

  it('unblock desbloqueia', async () => {
    mockSvc.unblock.mockResolvedValue({ id: 'b1' });
    await expect(controller.unblock('b1', matriz)).resolves.toEqual({ success: true, message: 'Desbloqueado', data: { id: 'b1' } });
  });

  it('listPanic retorna eventos de pânico', async () => {
    mockSvc.listPanicEvents.mockResolvedValue([{ id: 'p1' }]);
    await expect(controller.listPanic(matriz, 't1')).resolves.toEqual({ success: true, data: [{ id: 'p1' }] });
  });

  it('triggerPanic (Central Operacional) aciona pânico com alvo explícito', async () => {
    mockSvc.triggerPanic.mockResolvedValue({ id: 'p1' });
    const dto = { motoristaId: 'm1', lat: -21.6, lng: -48.5 } as any;
    await expect(controller.triggerPanic('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Pânico acionado', data: { id: 'p1' } });
    expect(mockSvc.triggerPanic).toHaveBeenCalledWith('t1', dto);
  });

  // GATE SECURITY 1.0 (achado crítico — Role Escalation/spoofing): DRIVER/PASSENGER
  // nunca podem declarar `motoristaId`/`passageiroId` no corpo — o ator é sempre
  // resolvido pelo JWT, nunca pelo payload, mesmo que o payload tente informar
  // outra pessoa.
  it('DRIVER aciona pânico resolvido pelo próprio JWT, ignorando qualquer motoristaId do corpo', async () => {
    mockSvc.triggerPanicSelf.mockResolvedValue({ id: 'p1' });
    const dto = { motoristaId: 'outro-motorista', lat: -21.6, lng: -48.5, observacoes: 'socorro' } as any;
    await controller.triggerPanic('outro-tenant', dto, driver);
    expect(mockSvc.triggerPanicSelf).toHaveBeenCalledWith('u3', -21.6, -48.5, 'socorro');
    expect(mockSvc.triggerPanic).not.toHaveBeenCalled();
  });

  it('PASSENGER aciona pânico resolvido pelo próprio JWT, ignorando qualquer passageiroId do corpo', async () => {
    mockSvc.triggerPanicSelfPassenger.mockResolvedValue({ id: 'p2' });
    const dto = { passageiroId: 'outro-passageiro', lat: -21.6, lng: -48.5 } as any;
    await controller.triggerPanic('outro-tenant', dto, passenger);
    expect(mockSvc.triggerPanicSelfPassenger).toHaveBeenCalledWith('u4', -21.6, -48.5, undefined);
    expect(mockSvc.triggerPanic).not.toHaveBeenCalled();
  });

  it('acknowledgePanic reconhece', async () => {
    mockSvc.acknowledgePanic.mockResolvedValue({ id: 'p1' });
    await expect(controller.acknowledgePanic('p1', matriz)).resolves.toEqual({ success: true, message: 'Pânico reconhecido', data: { id: 'p1' } });
  });

  it('closePanic encerra', async () => {
    mockSvc.closePanic.mockResolvedValue({ id: 'p1' });
    await expect(controller.closePanic('p1', matriz)).resolves.toEqual({ success: true, message: 'Pânico encerrado', data: { id: 'p1' } });
  });

  it('listRiskAreas retorna áreas', async () => {
    mockSvc.listRiskAreas.mockResolvedValue([{ id: 'a1' }]);
    await expect(controller.listRiskAreas(matriz, 't1')).resolves.toEqual({ success: true, data: [{ id: 'a1' }] });
  });

  it('createRiskArea cria área', async () => {
    mockSvc.createRiskArea.mockResolvedValue({ id: 'a1' });
    const dto = { nome: 'Centro', nivel: 'ALTO', centroLat: -21.6, centroLng: -48.5, raioMetros: 500 } as any;
    await expect(controller.createRiskArea('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Área de risco criada', data: { id: 'a1' } });
  });

  it('updateRiskArea atualiza área', async () => {
    mockSvc.updateRiskArea.mockResolvedValue({ id: 'a1' });
    await expect(controller.updateRiskArea('a1', { nome: 'Novo nome' } as any, matriz)).resolves.toEqual({ success: true, message: 'Área de risco atualizada', data: { id: 'a1' } });
  });

  it('removeRiskArea remove área', async () => {
    mockSvc.removeRiskArea.mockResolvedValue(undefined);
    await expect(controller.removeRiskArea('a1', matriz)).resolves.toEqual({ success: true, message: 'Área de risco removida' });
  });

  it('getRules retorna regras do tenant', async () => {
    mockSvc.getRules.mockResolvedValue({ regra: 'x' });
    await expect(controller.getRules('t1', matriz)).resolves.toEqual({ success: true, data: { regra: 'x' } });
  });

  it('updateRules atualiza regras', async () => {
    mockSvc.updateRules.mockResolvedValue({ regra: 'y' });
    const dto = { exigirSelfieMotorista: true } as any;
    await expect(controller.updateRules('t1', dto, matriz)).resolves.toEqual({ success: true, message: 'Regras atualizadas', data: { regra: 'y' } });
  });
});
