import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { VeiculosService } from './veiculos.service';
import { Veiculo } from './entities/veiculo.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Corrida } from '../corridas/entities/corrida.entity';
import { Tenant } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-011: isolamento multi-tenant em veículos (achado real de auditoria).

const tenantA = { role: Role.TENANT_ADMIN, tenantId: 'tenant-A', sub: 'ua' };
const tenantB = { role: Role.TENANT_ADMIN, tenantId: 'tenant-B', sub: 'ub' };
const master = { role: Role.MASTER_ADMIN, tenantId: undefined, sub: 'um' };

const mockRepo = { findOne: jest.fn(), update: jest.fn(), save: jest.fn(), create: jest.fn((v: any) => v), softDelete: jest.fn(), count: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn() };
const mockServiceCategoryRepo = { findOne: jest.fn() };
const mockCorridasRepo = { count: jest.fn() };
const mockTenantsRepo = { findOne: jest.fn() };
const mockAudit = { log: jest.fn() };

describe('VeiculosService — isolamento multi-tenant (RN-QA-011)', () => {
  let service: VeiculosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VeiculosService,
        { provide: getRepositoryToken(Veiculo), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoryRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantsRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<VeiculosService>(VeiculosService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.softDelete.mockResolvedValue({ affected: 1 });
    mockCorridasRepo.count.mockResolvedValue(0);
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
  });

  it('TELA-40: idDoVeiculoDoMotorista resolve pelo motorista do JWT, no tenant dele; sem vínculo = 404', async () => {
    mockMotoristasRepo.findOne.mockResolvedValue({ id: 'ma', tenantId: 'tenant-A' });
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.idDoVeiculoDoMotorista('user-motorista')).resolves.toBe('v1');
    expect(mockMotoristasRepo.findOne).toHaveBeenCalledWith({ where: { userId: 'user-motorista' } });
    expect(mockRepo.findOne).toHaveBeenCalledWith({ where: { motoristaId: 'ma', tenantId: 'tenant-A' } });

    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.idDoVeiculoDoMotorista('user-motorista')).rejects.toThrow(NotFoundException);
    mockMotoristasRepo.findOne.mockResolvedValue(null);
    await expect(service.idDoVeiculoDoMotorista('user-passageiro')).rejects.toThrow(NotFoundException);
  });

  it('findOne sem requester não checa tenant (uso interno)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1')).resolves.toBeDefined();
  });

  it('findOne com requester de outro tenant lança ForbiddenException', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1', tenantB)).rejects.toThrow(ForbiddenException);
  });

  it('MASTER_ADMIN acessa qualquer tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.findOne('v1', master)).resolves.toBeDefined();
  });

  it('update nega edição de veículo de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
    await expect(service.update('v1', {} as any, tenantB)).rejects.toThrow(ForbiddenException);
    expect(mockRepo.update).not.toHaveBeenCalled();
  });

  // ── Ressalva 2 — trocar a categoria de corrida (serviceCategoryId) ──────────
  describe('update — categoria de corrida do veículo (Ressalva 2)', () => {
    const veiculo = { id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', serviceCategoryId: 'cat-antiga' };

    it('A — troca dentro do mesmo tenant → sucesso + auditoria com diff', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(veiculo)                                   // findOne(id, requester)
        .mockResolvedValueOnce({ ...veiculo, serviceCategoryId: 'cat-nova' }); // findOne(id) pós-update
      mockServiceCategoryRepo.findOne.mockResolvedValue({ id: 'cat-nova', tenantId: 'tenant-A' });

      await service.update('v1', { serviceCategoryId: 'cat-nova' } as any, { ...tenantA, sub: 'u1' } as any);

      expect(mockRepo.update).toHaveBeenCalledWith('v1', expect.objectContaining({ serviceCategoryId: 'cat-nova' }));
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({
        action: 'VEHICLE_CATEGORY_UPDATED',
        tenantId: 'tenant-A',
        metadata: expect.objectContaining({ serviceCategoryId: { de: 'cat-antiga', para: 'cat-nova' } }),
      }));
    });

    it('B — categoria de outro tenant → NotFound e nada é gravado', async () => {
      mockRepo.findOne.mockResolvedValue(veiculo);
      mockServiceCategoryRepo.findOne.mockResolvedValue(null); // where {id, tenantId: 'tenant-A'} não acha a de outro tenant
      await expect(service.update('v1', { serviceCategoryId: 'cat-de-B' } as any, tenantA as any)).rejects.toThrow(NotFoundException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('C/D/E — categoria inexistente / inativa / arquivada → NotFound', async () => {
      mockRepo.findOne.mockResolvedValue(veiculo);
      mockServiceCategoryRepo.findOne.mockResolvedValue(null);
      await expect(service.update('v1', { serviceCategoryId: 'ghost' } as any, tenantA as any)).rejects.toThrow(NotFoundException);
    });

    it('não propaga tenantId do corpo (não move o veículo de franquia)', async () => {
      mockRepo.findOne.mockResolvedValueOnce(veiculo).mockResolvedValueOnce(veiculo);
      await service.update('v1', { tenantId: 'tenant-B', cor: 'Preto' } as any, tenantA as any);
      const patch = mockRepo.update.mock.calls[0][1];
      expect(patch).not.toHaveProperty('tenantId');
      expect(patch).toEqual(expect.objectContaining({ cor: 'Preto' }));
    });

    it('não audita categoria quando serviceCategoryId não muda', async () => {
      mockRepo.findOne.mockResolvedValueOnce(veiculo).mockResolvedValueOnce(veiculo);
      await service.update('v1', { serviceCategoryId: 'cat-antiga' } as any, tenantA as any);
      expect(mockAudit.log).not.toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_CATEGORY_UPDATED' }));
      expect(mockServiceCategoryRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('create — V-01 / V-01b', () => {
    it('categoria inválida na criação → NotFound', async () => {
      mockRepo.findOne.mockResolvedValue(null); // placa/renavam/chassi livres
      mockServiceCategoryRepo.findOne.mockResolvedValue(null);
      await expect(
        service.create({ placa: 'NEW1A11', serviceCategoryId: 'ghost' } as any, tenantA as any),
      ).rejects.toThrow(NotFoundException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('V-01: TENANT_ADMIN ignora dto.tenantId e usa o tenant do JWT', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.save.mockImplementation(async (v: any) => ({ id: 'v-novo', ...v }));
      await service.create({ tenantId: 'tenant-OUTRO', placa: 'AAA1B22', marca: 'X', modelo: 'Y', ano: 2022, cor: 'Preto', categoria: 'ECONOMICO' } as any, tenantA as any);
      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
    });

    it('V-01: tenant inexistente → BadRequest', async () => {
      mockTenantsRepo.findOne.mockResolvedValue(null);
      await expect(service.create({ placa: 'X' } as any, master as any)).rejects.toThrow(BadRequestException);
    });

    it('V-01: tenant não-ATIVO → BadRequest', async () => {
      mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'SUSPENSO' });
      await expect(service.create({ placa: 'X' } as any, tenantA as any)).rejects.toThrow(BadRequestException);
    });

    it('V-01b: placa já existente → Conflict', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: 'outro', placa: 'DUP1A11' });
      await expect(service.create({ placa: 'DUP1A11' } as any, tenantA as any)).rejects.toThrow(ConflictException);
    });

    it('V-01b: motoristaId no corpo é ignorado (não vincula na criação)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.save.mockImplementation(async (v: any) => ({ id: 'v-novo', ...v }));
      await service.create({ placa: 'AAA1B22', motoristaId: 'motorista-de-outro-tenant' } as any, tenantA as any);
      const criado = mockRepo.create.mock.calls[0][0];
      expect(criado).not.toHaveProperty('motoristaId');
    });
  });

  // ── V-02: PATCH — whitelist + unicidade ──────────────────────────────────
  describe('update — V-02', () => {
    it('V-02: motoristaId no PATCH é ignorado (whitelist)', async () => {
      const veiculo = { id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', motoristaId: 'ma' };
      mockRepo.findOne.mockResolvedValueOnce(veiculo).mockResolvedValueOnce(veiculo);
      await service.update('v1', { motoristaId: 'mb-de-outro-tenant', cor: 'Verde' } as any, tenantA as any);
      const patch = mockRepo.update.mock.calls[0][1];
      expect(patch).not.toHaveProperty('motoristaId');
      expect(patch).toEqual({ cor: 'Verde' });
    });

    it('V-02: placa já usada por outro veículo → Conflict', async () => {
      const veiculo = { id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23' };
      mockRepo.findOne
        .mockResolvedValueOnce(veiculo)                          // findOne(id, requester)
        .mockResolvedValueOnce({ id: 'v-outro', placa: 'XYZ9K88' }); // assertIdentidadeUnica
      await expect(service.update('v1', { placa: 'XYZ9K88' } as any, tenantA as any)).rejects.toThrow(ConflictException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  // ── V-03 / V-05: vinculação ─────────────────────────────────────────────
  describe('vincularMotorista — V-03 / V-05', () => {
    const veiculo = { id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', motoristaId: null };

    it('nega vínculo em veículo de outro tenant', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A' });
      await expect(service.vincularMotorista('v1', 'driver-1', tenantB as any)).rejects.toThrow(ForbiddenException);
    });

    it('V-05: motorista inexistente → NotFound (não 500)', async () => {
      mockRepo.findOne.mockResolvedValue(veiculo);
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.vincularMotorista('v1', 'ghost', tenantA as any)).rejects.toThrow(NotFoundException);
    });

    it('V-03: motorista de outro tenant → Forbidden', async () => {
      mockRepo.findOne.mockResolvedValue(veiculo);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'mb', tenantId: 'tenant-B', status: 'ATIVO' });
      await expect(service.vincularMotorista('v1', 'mb', tenantA as any)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('V-03: motorista não-ATIVO → Conflict', async () => {
      mockRepo.findOne.mockResolvedValue(veiculo);
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'ma', tenantId: 'tenant-A', status: 'SUSPENSO' });
      await expect(service.vincularMotorista('v1', 'ma', tenantA as any)).rejects.toThrow(ConflictException);
    });

    it('V-03: motorista que já tem veículo → Conflict', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(veiculo)                                        // findOne(id, requester)
        .mockResolvedValueOnce({ id: 'v-outro', motoristaId: 'ma' });          // outroVeiculo
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'ma', tenantId: 'tenant-A', status: 'ATIVO', name: 'MA' });
      await expect(service.vincularMotorista('v1', 'ma', tenantA as any)).rejects.toThrow(ConflictException);
    });

    it('vínculo válido no mesmo tenant → audita VEHICLE_ASSIGNED', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(veiculo)
        .mockResolvedValueOnce(null)                        // outroVeiculo — nenhum
        .mockResolvedValueOnce({ ...veiculo, motoristaId: 'ma' }); // findOne pós-update
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'ma', tenantId: 'tenant-A', status: 'ATIVO', name: 'MA' });
      await service.vincularMotorista('v1', 'ma', { ...tenantA, sub: 'u1' } as any);
      expect(mockRepo.update).toHaveBeenCalledWith('v1', { motoristaId: 'ma' });
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_ASSIGNED' }));
    });
  });

  // ── V-04: máquina de estados ────────────────────────────────────────────
  describe('estados — V-04', () => {
    it('V-04: TENANT_ADMIN não desbloqueia veículo BLOQUEADO', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', status: 'BLOQUEADO' });
      await expect(service.activate('v1', tenantA as any)).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('V-04: MASTER desbloqueia veículo', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', status: 'BLOQUEADO' });
      await service.activate('v1', master as any);
      expect(mockRepo.update).toHaveBeenCalledWith('v1', { status: 'ATIVO', blockReason: null });
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_ACTIVATED' }));
    });

    it('V-04: transição inválida (BLOQUEADO → EM_MANUTENCAO) → BadRequest', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', status: 'BLOQUEADO' });
      await expect(service.setManutencao('v1', master as any)).rejects.toThrow(BadRequestException);
    });
  });

  // ── V-07: delete ────────────────────────────────────────────────────────
  describe('softDelete — V-07', () => {
    it('bloqueia exclusão de veículo em corrida ativa → Conflict', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23' });
      mockCorridasRepo.count.mockResolvedValue(1);
      await expect(service.softDelete('v1', tenantA as any, '1.2.3.4')).rejects.toThrow(ConflictException);
      expect(mockRepo.softDelete).not.toHaveBeenCalled();
    });

    it('exclusão normal → softDelete + auditoria VEHICLE_DELETED', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', motoristaId: null });
      mockCorridasRepo.count.mockResolvedValue(0);
      await service.softDelete('v1', { ...tenantA, sub: 'u1' } as any, '1.2.3.4');
      expect(mockRepo.softDelete).toHaveBeenCalledWith('v1');
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'VEHICLE_DELETED', ip: '1.2.3.4' }));
    });
  });

  // ── V-06: teto de paginação ─────────────────────────────────────────────
  it('V-06: findAll aplica teto de limit (999999 → 100)', async () => {
    const qb: any = {
      where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
      skip: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(), getCount: jest.fn().mockResolvedValue(0), getMany: jest.fn().mockResolvedValue([]),
    };
    (mockRepo as any).createQueryBuilder = jest.fn().mockReturnValue(qb);
    const res = await service.findAll(tenantA as any, undefined, undefined, undefined, undefined, 1, 999999);
    expect(res.meta.limit).toBe(100);
    expect(qb.take).toHaveBeenCalledWith(100);
  });

  it('lança NotFoundException quando o veículo não existe', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.findOne('inexistente', tenantA)).rejects.toThrow(NotFoundException);
  });
});

// Foto principal (fotoUrl): antes o create recusava o campo (400 por
// forbidNonWhitelisted) e o update gravava qualquer string sem checar.
jest.mock('../common/utils/clamav-client.util', () => ({ scanBuffer: jest.fn().mockResolvedValue({ status: 'clean' }) }));

describe('VeiculosService — foto principal validada', () => {
  let service: VeiculosService;
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const base = { placa: 'ABC1D23', marca: 'Fiat', modelo: 'Argo', ano: 2022, cor: 'Prata', categoria: 'ECONOMICO' as any };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VeiculosService,
        { provide: getRepositoryToken(Veiculo), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: mockServiceCategoryRepo },
        { provide: getRepositoryToken(Corrida), useValue: mockCorridasRepo },
        { provide: getRepositoryToken(Tenant), useValue: mockTenantsRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();
    service = module.get<VeiculosService>(VeiculosService);
    jest.clearAllMocks();
    mockRepo.findOne.mockResolvedValue(null);
    mockRepo.save.mockImplementation(async (v: any) => ({ id: 'v-novo', ...v }));
    mockTenantsRepo.findOne.mockResolvedValue({ id: 'tenant-A', status: 'ATIVO' });
  });

  it('create aceita foto (data URL de imagem real) e grava com o mime conferido pelos bytes', async () => {
    const declaradoErrado = PNG.replace('image/png', 'image/jpeg');
    await service.create({ ...base, fotoUrl: declaradoErrado }, tenantA as any);
    expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ fotoUrl: expect.stringMatching(/^data:image\/png;base64,/) }));
  });

  it('create recusa arquivo que não é imagem e endereço javascript:', async () => {
    const html = `data:image/png;base64,${Buffer.from('<html><script>x</script>').toString('base64')}`;
    await expect(service.create({ ...base, fotoUrl: html }, tenantA as any)).rejects.toThrow(BadRequestException);
    await expect(service.create({ ...base, fotoUrl: 'javascript:alert(1)' }, tenantA as any)).rejects.toThrow(BadRequestException);
    expect(mockRepo.save).not.toHaveBeenCalled();
  });

  it('update com fotoUrl null remove a foto (antes "remover" no formulário não tinha efeito)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'v1', tenantId: 'tenant-A', placa: 'ABC1D23', fotoUrl: PNG });
    await service.update('v1', { fotoUrl: null as any }, tenantA as any);
    expect(mockRepo.update).toHaveBeenCalledWith('v1', expect.objectContaining({ fotoUrl: null }));
  });
});
