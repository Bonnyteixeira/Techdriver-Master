import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { In } from 'typeorm';
import { DynamicFaresService } from './dynamic-fares.service';
import { DynamicFareRule, DynamicFareStatus, DynamicFareApplication } from './entities/dynamic-fare-rule.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-011: isolamento multi-tenant em Tarifas Dinâmicas — achado real de auditoria
// (controller inteiro sem @Roles nem checagem de tenant, impacto financeiro direto).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = { findOne: jest.fn(), find: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };

describe('DynamicFaresService — isolamento multi-tenant (RN-QA-011)', () => {
  let service: DynamicFaresService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DynamicFaresService, { provide: getRepositoryToken(DynamicFareRule), useValue: mockRepo }],
    }).compile();

    service = module.get<DynamicFaresService>(DynamicFaresService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  it('create nega criação em tenant diferente do requester', async () => {
    await expect(service.create('tenant-B', {} as any, franquiaA)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('update nega edição de regra de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-A', status: DynamicFareStatus.ATIVO });
    await expect(service.update('r1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  it('toggleActive nega para tenant diferente', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-A', status: DynamicFareStatus.ATIVO });
    await expect(service.toggleActive('r1', franquiaB)).rejects.toThrow(ForbiddenException);
  });

  it('remove nega exclusão de regra de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'tenant-A' });
    await expect(service.remove('r1', franquiaB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });

  it('MASTER_ADMIN cria/edita em qualquer tenant', async () => {
    mockRepo.save.mockResolvedValue({ id: 'r1', tenantId: 'tenant-B' });
    await expect(service.create('tenant-B', {} as any, matriz)).resolves.toBeDefined();
  });
});

describe('DynamicFaresService.calcularAcrescimoTotal (P4 — hardening)', () => {
  let service: DynamicFaresService;

  // Quinta-feira, 22:00 (getDay() === 4)
  const QUINTA_22H = new Date('2026-07-30T22:00:00');

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [DynamicFaresService, { provide: getRepositoryToken(DynamicFareRule), useValue: mockRepo }],
    }).compile();
    service = module.get(DynamicFaresService);
    jest.clearAllMocks();
  });

  it('soma o percentual de uma regra ativa cujo dia e horário batem com o momento informado', async () => {
    mockRepo.find.mockResolvedValue([{
      dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 30 }],
      aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO,
    }]);

    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);

    expect(total).toBe(30);
    expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-A', status: DynamicFareStatus.ATIVO }),
    }));
  });

  it('não aplica regra de dia diferente do momento informado', async () => {
    mockRepo.find.mockResolvedValue([{
      dias: ['Sexta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 30 }],
      aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO,
    }]);

    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(0);
  });

  it('não aplica regra fora da janela de horário', async () => {
    mockRepo.find.mockResolvedValue([{
      dias: ['Quinta-feira'], horarios: [{ horaInicio: '06:00', horaFim: '09:00', percentual: 20 }],
      aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO,
    }]);

    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(0);
  });

  it('aplica corretamente janela que cruza a meia-noite (wraparound)', async () => {
    mockRepo.find.mockResolvedValue([{
      dias: ['Quinta-feira'], horarios: [{ horaInicio: '22:00', horaFim: '05:00', percentual: 25 }],
      aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO,
    }]);

    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(25);
  });

  it('soma o percentual de múltiplas regras/faixas ativas simultaneamente', async () => {
    mockRepo.find.mockResolvedValue([
      { dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 15 }], aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO },
      { dias: ['Quinta-feira'], horarios: [{ horaInicio: '20:00', horaFim: '23:59', percentual: 10 }], aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO },
    ]);

    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(25);
  });

  it('sem categoriaId, só busca aplicacao TODAS (ESPECIFICAS não é sequer consultada, comportamento honesto)', async () => {
    mockRepo.find.mockResolvedValue([]);
    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(0);
    expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ status: DynamicFareStatus.ATIVO, aplicacao: In([DynamicFareApplication.TODAS]) }),
    }));
  });

  it('sem nenhuma regra cadastrada, retorna 0 (multiplicador neutro)', async () => {
    mockRepo.find.mockResolvedValue([]);
    const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H);
    expect(total).toBe(0);
  });

  // P7 (hardening — certificação nacional): ESPECIFICAS agora tem efeito real
  // no fechamento de corrida, quando a corrida carrega uma categoriaId real.
  describe('ESPECIFICAS (com categoriaId)', () => {
    it('aplica regra ESPECIFICAS cuja categoriasIds contém a categoria da corrida', async () => {
      mockRepo.find.mockResolvedValue([{
        dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 40 }],
        aplicacao: DynamicFareApplication.ESPECIFICAS, categoriasIds: ['cat-moto'], status: DynamicFareStatus.ATIVO,
      }]);

      const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H, 'cat-moto');

      expect(total).toBe(40);
      expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ aplicacao: In([DynamicFareApplication.TODAS, DynamicFareApplication.ESPECIFICAS]) }),
      }));
    });

    it('NÃO aplica regra ESPECIFICAS cuja categoriasIds não contém a categoria real da corrida', async () => {
      mockRepo.find.mockResolvedValue([{
        dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 40 }],
        aplicacao: DynamicFareApplication.ESPECIFICAS, categoriasIds: ['cat-carro'], status: DynamicFareStatus.ATIVO,
      }]);

      const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H, 'cat-moto');
      expect(total).toBe(0);
    });

    it('soma TODAS + ESPECIFICAS quando ambas se aplicam à corrida', async () => {
      mockRepo.find.mockResolvedValue([
        { dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 15 }], aplicacao: DynamicFareApplication.TODAS, status: DynamicFareStatus.ATIVO },
        { dias: ['Quinta-feira'], horarios: [{ horaInicio: '18:00', horaFim: '23:00', percentual: 40 }], aplicacao: DynamicFareApplication.ESPECIFICAS, categoriasIds: ['cat-moto'], status: DynamicFareStatus.ATIVO },
      ]);

      const total = await service.calcularAcrescimoTotal('tenant-A', QUINTA_22H, 'cat-moto');
      expect(total).toBe(55);
    });
  });
});
