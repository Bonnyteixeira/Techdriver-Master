import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException } from '@nestjs/common';
import { DynamicFaresService } from './dynamic-fares.service';
import { DynamicFareRule, DynamicFareStatus } from './entities/dynamic-fare-rule.entity';
import { Role } from '../roles/roles.enum';

// RN-QA-011: isolamento multi-tenant em Tarifas Dinâmicas — achado real de auditoria
// (controller inteiro sem @Roles nem checagem de tenant, impacto financeiro direto).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockRepo = { findOne: jest.fn(), save: jest.fn(), create: jest.fn((x: any) => x), update: jest.fn(), delete: jest.fn() };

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
