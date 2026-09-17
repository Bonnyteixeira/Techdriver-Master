import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ContractsService } from './contracts.service';
import { Contract, ContractStatus } from './entities/contract.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockQueryBuilder = {
  where: jest.fn().mockReturnThis(),
  andWhere: jest.fn().mockReturnThis(),
  getMany: jest.fn(),
};

const mockRepo = {
  create: jest.fn(),
  save: jest.fn(),
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  createQueryBuilder: jest.fn(() => mockQueryBuilder),
};

const mockAuditLogsService = { log: jest.fn() };

describe('ContractsService — auditoria (Fase 2 item 6)', () => {
  let service: ContractsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ContractsService,
        { provide: getRepositoryToken(Contract), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
      ],
    }).compile();

    service = module.get<ContractsService>(ContractsService);
    jest.clearAllMocks();
  });

  // Achado real (Auditoria Enterprise Platinum, Fase 4): findAll() sem teto
  // devolvia a tabela inteira sem paginação — reproduzido ao vivo estourando
  // o statement_timeout do Postgres a 1M de linhas (1 tenant). Regressão
  // permanente pro teto de segurança de 1000 linhas.
  it('findAll() limita o resultado a 1000 linhas (teto de segurança)', async () => {
    mockRepo.find.mockResolvedValue([]);
    await service.findAll();
    expect(mockRepo.find).toHaveBeenCalledWith(expect.objectContaining({ take: 1000 }));
  });

  it('findAll() combina os filtros de tenantId, contractType e status quando informados', async () => {
    mockRepo.find.mockResolvedValue([]);
    await service.findAll({ tenantId: 't1', contractType: 'FRANQUIA', status: ContractStatus.ATIVO });
    expect(mockRepo.find).toHaveBeenCalledWith(
      expect.objectContaining({ where: { tenantId: 't1', contractType: 'FRANQUIA', status: ContractStatus.ATIVO } }),
    );
  });

  it('checkExpiring() filtra contratos ATIVO com expires_at dentro da janela', async () => {
    mockQueryBuilder.getMany.mockResolvedValue([{ id: 'c-1' }]);
    const result = await service.checkExpiring(30);
    expect(mockRepo.createQueryBuilder).toHaveBeenCalledWith('c');
    expect(mockQueryBuilder.where).toHaveBeenCalledWith('c.status = :status', { status: ContractStatus.ATIVO });
    expect(mockQueryBuilder.andWhere).toHaveBeenCalledWith('c.expires_at IS NOT NULL');
    expect(result).toEqual([{ id: 'c-1' }]);
  });

  it('create() grava auditoria CONTRACT_CRIACAO com o tenant do contrato', async () => {
    const contract = { id: 'c-1', tenantId: 'tenant-A', title: 'Contrato X' };
    mockRepo.create.mockReturnValue(contract);
    mockRepo.save.mockResolvedValue(contract);

    await service.create({ title: 'Contrato X' } as any, 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith({
      tenantId: 'tenant-A', userId: 'user-1', action: 'CONTRACT_CRIACAO', resource: 'contracts', resourceId: 'c-1',
    });
  });

  it('update() grava CONTRACT_EDICAO', async () => {
    const contract = { id: 'c-1', tenantId: 'tenant-A', title: 'Old' };
    mockRepo.findOne.mockResolvedValue(contract);
    mockRepo.save.mockResolvedValue({ ...contract, title: 'New' });

    await service.update('c-1', { title: 'New' }, 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTRACT_EDICAO', resourceId: 'c-1' }),
    );
  });

  // Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real,
  // reproduzido ao vivo: PATCH /contracts/:id com tenantId no corpo movia o
  // contrato de dono de verdade. Trava o comportamento corrigido mesmo se
  // alguém chamar o service direto (defesa em profundidade, não só o DTO).
  it('update() nunca move o contrato de tenant, mesmo se tenantId vier no payload', async () => {
    const contract = { id: 'c-1', tenantId: 'tenant-A', title: 'Old' };
    mockRepo.findOne.mockResolvedValue(contract);
    mockRepo.save.mockImplementation((c: any) => Promise.resolve(c));

    const saved = await service.update('c-1', { tenantId: 'tenant-B', title: 'New' } as any, 'user-1');

    expect(saved.tenantId).toBe('tenant-A');
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ tenantId: 'tenant-A' }),
    );
  });

  it('sign() grava CONTRACT_ASSINATURA', async () => {
    const contract = { id: 'c-1', tenantId: 'tenant-A', status: ContractStatus.PENDENTE_ASSINATURA };
    mockRepo.findOne.mockResolvedValue(contract);
    mockRepo.save.mockImplementation((c) => Promise.resolve(c));

    await service.sign('c-1', 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTRACT_ASSINATURA' }),
    );
  });

  it('renew() grava CONTRACT_RENOVACAO no id da nova versão', async () => {
    const contract = { id: 'c-1', tenantId: 'tenant-A', version: 1, status: ContractStatus.ATIVO };
    mockRepo.findOne.mockResolvedValue(contract);
    mockRepo.create.mockReturnValue({ ...contract, id: 'c-2', version: 2 });
    mockRepo.save.mockResolvedValue({ ...contract, id: 'c-2', version: 2 });

    await service.renew('c-1', new Date(), 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTRACT_RENOVACAO', resourceId: 'c-2' }),
    );
  });

  it('updateStatus() grava CONTRACT_STATUS_<status>', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'c-1', tenantId: 'tenant-A', status: ContractStatus.CANCELADO });

    await service.updateStatus('c-1', ContractStatus.CANCELADO, 'user-1');

    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTRACT_STATUS_CANCELADO' }),
    );
  });

  it('remove() grava CONTRACT_EXCLUSAO antes de deletar', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'c-1', tenantId: 'tenant-A' });

    await service.remove('c-1', 'user-1');

    expect(mockRepo.delete).toHaveBeenCalledWith('c-1');
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CONTRACT_EXCLUSAO', resourceId: 'c-1' }),
    );
  });
});
