import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';
import { User, UserStatus } from '../../users/entities/user.entity';
import { Tenant, TenantStatus } from '../../tenants/entities/tenant.entity';

// RBAC-04 (RBAC Platform Review): a estratégia revalida o USUÁRIO por request.
// RBAC Closure Audit (item 5 §10): e agora também o TENANT por request.
describe('JwtStrategy.validate — revalidação por request', () => {
  let strategy: JwtStrategy;
  const usersRepo = { findOne: jest.fn() };
  const tenantsRepo = { findOne: jest.fn() };

  beforeEach(async () => {
    const mod: TestingModule = await Test.createTestingModule({
      providers: [
        JwtStrategy,
        { provide: ConfigService, useValue: { get: () => 'test-secret' } },
        { provide: getRepositoryToken(User), useValue: usersRepo },
        { provide: getRepositoryToken(Tenant), useValue: tenantsRepo },
      ],
    }).compile();
    strategy = mod.get(JwtStrategy);
    jest.clearAllMocks();
    // por padrão o tenant existe e está ATIVO
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.ATIVO });
  });

  it('usuário ATIVO + tenant ATIVO + papel igual ao token → passa, role/tenant vêm do banco', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    const res = await strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN', tenantId: 't1' });
    expect(res).toEqual({ sub: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1' });
  });

  it('administrador de franquia sem MFA configurado → 401 na sessão antiga', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: false });
    await expect(strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('papel global da Matriz (sem tenantId) → não consulta tenant', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'MASTER_ADMIN', tenantId: null, status: UserStatus.ATIVO, mfaEnabled: true });
    const res = await strategy.validate({ sub: 'u1', role: 'MASTER_ADMIN' });
    expect(res).toEqual({ sub: 'u1', email: 'a@x', role: 'MASTER_ADMIN', tenantId: null });
    expect(tenantsRepo.findOne).not.toHaveBeenCalled();
  });

  it('usuário BLOQUEADO → 401 (token antigo não vale mais)', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.BLOQUEADO });
    await expect(strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('usuário INATIVO → 401', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'MANAGER', tenantId: 't1', status: UserStatus.INATIVO });
    await expect(strategy.validate({ sub: 'u1', role: 'MANAGER' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('conta não encontrada (soft-deleted / removida) → 401', async () => {
    usersRepo.findOne.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u-ghost', role: 'DRIVER' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('papel rebaixado desde a emissão do token → 401', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'DRIVER', tenantId: 't1', status: UserStatus.ATIVO });
    await expect(strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('sub ausente → 401', async () => {
    await expect(strategy.validate({})).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tenant SUSPENSO → 401 imediato (item 5 §10)', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.SUSPENSO });
    await expect(strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tenant BLOQUEADO → 401 imediato', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'MANAGER', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.BLOQUEADO });
    await expect(strategy.validate({ sub: 'u1', role: 'MANAGER' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tenant ENCERRADO → 401 imediato', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'FRANCHISEE', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.ENCERRADO });
    await expect(strategy.validate({ sub: 'u1', role: 'FRANCHISEE' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tenant sumiu do banco → 401', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    tenantsRepo.findOne.mockResolvedValue(null);
    await expect(strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('tenant EM_ANALISE → passa (ainda é um estado operável, mesmo critério do login)', async () => {
    usersRepo.findOne.mockResolvedValue({ id: 'u1', email: 'a@x', role: 'TENANT_ADMIN', tenantId: 't1', status: UserStatus.ATIVO, mfaEnabled: true });
    tenantsRepo.findOne.mockResolvedValue({ id: 't1', status: TenantStatus.EM_ANALISE });
    const res = await strategy.validate({ sub: 'u1', role: 'TENANT_ADMIN' });
    expect(res.tenantId).toBe('t1');
  });

  // GATE 11.5 (FASE 9): banco de auth fora (timeout/pool) NÃO é "sessão
  // expirada" — é 503, senão o cliente desloga o usuário num blip de infra.
  it('erro de infra no lookup (DB timeout) → 503, não 401', async () => {
    const dbErr = Object.assign(new Error('Connection terminated due to connection timeout'), { code: 'ETIMEDOUT' });
    usersRepo.findOne.mockRejectedValue(dbErr);
    await expect(strategy.validate({ sub: 'u1', role: 'DRIVER' })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
