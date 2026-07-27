import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CorridasService } from './corridas.service';
import { Corrida, CorridaStatus, CancelamentoMotivo } from './entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EmailService } from '../email/email.service';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { BillingPlansService } from '../billing-plans/billing-plans.service';
import { TenantsService } from '../tenants/tenants.service';
import { Role } from '../roles/roles.enum';

const tenantAdmin = { tenantId: 'tenant-A', role: Role.TENANT_ADMIN };
const otherTenantAdmin = { tenantId: 'tenant-B', role: Role.TENANT_ADMIN };
const masterAdmin = { tenantId: undefined, role: Role.MASTER_ADMIN };

// RN-QA-003: testes do fluxo crítico de corridas

const makeCorrida = (status: CorridaStatus, overrides: Partial<Corrida> = {}): Partial<Corrida> => ({
  id: 'corrida-1',
  tenantId: 'tenant-A',
  passageiroId: 'pass-1',
  motoristaId: null as any,
  status,
  origemEndereco: 'Rua A, 1',
  destinoEndereco: 'Rua B, 2',
  ...overrides,
});

const mockCorridasRepo = {
  findOne: jest.fn(),
  find: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  createQueryBuilder: jest.fn(),
};

const mockMotoristasRepo = { findOne: jest.fn(), increment: jest.fn(), update: jest.fn() };
const mockPassageirosRepo = { increment: jest.fn(), update: jest.fn() };
const mockEmailService   = { corridaFinalizada: jest.fn() };
const mockPricingService = { calculateFare: jest.fn() };
const mockBillingService = { calculateCommission: jest.fn() };
const mockTenantsService = { findByIds: jest.fn().mockResolvedValue([]) };

describe('CorridasService — fluxo crítico (RN-QA-003)', () => {
  let service: CorridasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CorridasService,
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: mockPassageirosRepo },
        { provide: EmailService, useValue: mockEmailService },
        { provide: PricingRulesService, useValue: mockPricingService },
        { provide: BillingPlansService, useValue: mockBillingService },
        { provide: TenantsService, useValue: mockTenantsService },
      ],
    }).compile();

    service = module.get<CorridasService>(CorridasService);
    jest.clearAllMocks();
    mockCorridasRepo.update.mockResolvedValue({ affected: 1 });
    mockMotoristasRepo.increment.mockResolvedValue({ affected: 1 });
    mockMotoristasRepo.update.mockResolvedValue({ affected: 1 });
    mockPassageirosRepo.increment.mockResolvedValue({ affected: 1 });
    mockPassageirosRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('create', () => {
    it('cria corrida com status SOLICITADA', async () => {
      const dto = { tenantId: 'tenant-A', passageiroId: 'pass-1', origemEndereco: 'A', destinoEndereco: 'B' } as any;
      const saved = { ...dto, id: 'new-1', status: CorridaStatus.SOLICITADA };
      mockCorridasRepo.create.mockReturnValue(saved);
      mockCorridasRepo.save.mockResolvedValue(saved);

      const result = await service.create(dto);
      expect(result.status).toBe(CorridaStatus.SOLICITADA);
    });
  });

  describe('aceitar', () => {
    it('aceita corrida com status SOLICITADA → MOTORISTA_ACEITO', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_ACEITO });

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        status: CorridaStatus.MOTORISTA_ACEITO,
      }));
    });

    it('aceita corrida com status BUSCANDO_MOTORISTA → MOTORISTA_ACEITO', async () => {
      const corrida = makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_ACEITO });

      const result = await service.aceitar('corrida-1', 'driver-1', 'veiculo-1');
      expect(result.status).toBe(CorridaStatus.MOTORISTA_ACEITO);
    });

    it('lança BadRequestException ao aceitar corrida já finalizada', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao aceitar corrida cancelada', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.CANCELADA));
      await expect(service.aceitar('corrida-1', 'driver-1', 'veiculo-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('iniciar', () => {
    it('inicia corrida com status MOTORISTA_CHEGOU → EM_ANDAMENTO', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_CHEGOU);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.EM_ANDAMENTO });

      const result = await service.iniciar('corrida-1');
      expect(result.status).toBe(CorridaStatus.EM_ANDAMENTO);
    });

    it('lança BadRequestException quando status não é MOTORISTA_CHEGOU', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_ACEITO));
      await expect(service.iniciar('corrida-1')).rejects.toThrow(BadRequestException);
    });
  });

  describe('finalizar — RN-MON-001/002 (cálculo financeiro)', () => {
    const setupFinalizar = (pricingFare: number | null, commission: { comissaoPlataforma: number; valorMotorista: number }) => {
      const corrida = makeCorrida(CorridaStatus.EM_ANDAMENTO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.FINALIZADA });
      mockPricingService.calculateFare.mockResolvedValue(pricingFare);
      mockBillingService.calculateCommission.mockResolvedValue(commission);
      mockMotoristasRepo.findOne.mockResolvedValue(null); // sem motorista → sem e-mail
    };

    it('usa tarifa calculada pelo PricingRulesService quando disponível', async () => {
      setupFinalizar(25.0, { comissaoPlataforma: 5.0, valorMotorista: 20.0 });
      await service.finalizar('corrida-1', 5, 10, 999); // 999 = valor cliente (deve ser ignorado)
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 25.0, // tarifa server-side, não 999
        comissaoPlataforma: 5.0,
        valorMotorista: 20.0,
      }));
    });

    it('usa valorTotal do cliente como fallback quando PricingRules retorna null', async () => {
      setupFinalizar(null, { comissaoPlataforma: 20.0, valorMotorista: 80.0 });
      await service.finalizar('corrida-1', 5, 10, 100);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        valorTotal: 100, // fallback
      }));
    });

    it('persiste comissaoPlataforma e valorMotorista do BillingPlansService', async () => {
      setupFinalizar(50.0, { comissaoPlataforma: 10.0, valorMotorista: 40.0 });
      await service.finalizar('corrida-1', 10, 20, 50);
      expect(mockBillingService.calculateCommission).toHaveBeenCalledWith('tenant-A', 50.0);
      expect(mockCorridasRepo.update).toHaveBeenCalledWith('corrida-1', expect.objectContaining({
        comissaoPlataforma: 10.0,
        valorMotorista: 40.0,
      }));
    });

    it('lança BadRequestException quando corrida não está EM_ANDAMENTO', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(service.finalizar('corrida-1', 5, 10, 100)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException para corrida já finalizada', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.finalizar('corrida-1', 5, 10, 100)).rejects.toThrow(BadRequestException);
    });
  });

  describe('cancelar', () => {
    const cancelableStatuses = [
      CorridaStatus.SOLICITADA,
      CorridaStatus.BUSCANDO_MOTORISTA,
      CorridaStatus.MOTORISTA_ACEITO,
      CorridaStatus.MOTORISTA_A_CAMINHO,
      CorridaStatus.MOTORISTA_CHEGOU,
    ];

    it.each(cancelableStatuses)('permite cancelar corrida com status %s', async (status) => {
      const corrida = makeCorrida(status);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.CANCELADA });

      const result = await service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU);
      expect(result.status).toBe(CorridaStatus.CANCELADA);
    });

    it('lança BadRequestException ao cancelar corrida FINALIZADA', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.FINALIZADA));
      await expect(service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU)).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao cancelar corrida já CANCELADA', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.CANCELADA));
      await expect(service.cancelar('corrida-1', CancelamentoMotivo.PASSAGEIRO_CANCELOU)).rejects.toThrow(BadRequestException);
    });
  });

  describe('atualizarStatus — máquina de estados (RN-QA-007)', () => {
    it('permite SOLICITADA → BUSCANDO_MOTORISTA', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.BUSCANDO_MOTORISTA });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, tenantAdmin);
      expect(result.status).toBe(CorridaStatus.BUSCANDO_MOTORISTA);
    });

    it('permite MOTORISTA_ACEITO → MOTORISTA_A_CAMINHO', async () => {
      const corrida = makeCorrida(CorridaStatus.MOTORISTA_ACEITO);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.MOTORISTA_A_CAMINHO });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin);
      expect(result.status).toBe(CorridaStatus.MOTORISTA_A_CAMINHO);
    });

    it('lança BadRequestException ao tentar pular etapas (SOLICITADA → FINALIZADA)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.FINALIZADA, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('lança BadRequestException para MOTORISTA_ACEITO/EM_ANDAMENTO/CANCELADA (devem usar endpoint dedicado)', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.BUSCANDO_MOTORISTA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_ACEITO, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança BadRequestException ao tentar retroceder o status', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.MOTORISTA_CHEGOU));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.MOTORISTA_A_CAMINHO, tenantAdmin),
      ).rejects.toThrow(BadRequestException);
    });

    it('lança ForbiddenException quando a corrida pertence a outro tenant', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(makeCorrida(CorridaStatus.SOLICITADA));
      await expect(
        service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, otherTenantAdmin),
      ).rejects.toThrow(ForbiddenException);
      expect(mockCorridasRepo.update).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN sem tenantId consegue atualizar corrida de qualquer tenant', async () => {
      const corrida = makeCorrida(CorridaStatus.SOLICITADA);
      mockCorridasRepo.findOne
        .mockResolvedValueOnce(corrida)
        .mockResolvedValueOnce({ ...corrida, status: CorridaStatus.BUSCANDO_MOTORISTA });

      const result = await service.atualizarStatus('corrida-1', CorridaStatus.BUSCANDO_MOTORISTA, masterAdmin);
      expect(result.status).toBe(CorridaStatus.BUSCANDO_MOTORISTA);
    });
  });

  describe('findOne — isolamento multi-tenant (RN-QA-006)', () => {
    it('lança NotFoundException quando corrida não existe', async () => {
      mockCorridasRepo.findOne.mockResolvedValue(null);
      await expect(service.findOne('inexistente')).rejects.toThrow(NotFoundException);
    });
  });
});
