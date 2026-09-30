import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountingService } from './accounting.service';
import { AccountingFirm } from './entities/accounting-firm.entity';
import { AccountingUser } from './entities/accounting-user.entity';
import { AccountingFirmTenant, AccountingFirmTenantStatus } from './entities/accounting-firm-tenant.entity';
import { AccountingUserGrant } from './entities/accounting-user-grant.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { FiscalObligation } from './entities/fiscal-obligation.entity';
import { PayrollEntry } from './entities/payroll-entry.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// GATE 7.1 — Portal Contábil Multi-Franquia. O escritório é entidade GLOBAL
// (CNPJ único); a autorização vive em accounting_firm_tenants (relação) e
// accounting_user_grants (usuário↔franquia). Este spec cobre a camada de
// serviço da franquia; o isolamento do portal está em accounting-portal.service.spec.

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

function makeQB(rowsOrEntity: any = null) {
  const qb: any = {
    where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
    innerJoin: jest.fn().mockReturnThis(), addSelect: jest.fn().mockReturnThis(),
    select: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(),
    offset: jest.fn().mockReturnThis(), limit: jest.fn().mockReturnThis(),
    skip: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(),
    getOne: jest.fn().mockResolvedValue(rowsOrEntity),
    getMany: jest.fn().mockResolvedValue(Array.isArray(rowsOrEntity) ? rowsOrEntity : []),
    getRawMany: jest.fn().mockResolvedValue(Array.isArray(rowsOrEntity) ? rowsOrEntity : []),
    getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
    getRawAndEntities: jest.fn().mockResolvedValue({ entities: [], raw: [] }),
    getCount: jest.fn().mockResolvedValue(0),
  };
  return qb;
}

const firmRepo: any = { findOne: jest.fn(), save: jest.fn((x) => ({ id: 'firm-1', ...x })), create: jest.fn((x) => x), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB(null)) };
const accUserRepo: any = { findOne: jest.fn(), save: jest.fn((x) => ({ id: 'au-1', ...x })), create: jest.fn((x) => x), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB([])) };
const firmTenantRepo: any = { findOne: jest.fn(), save: jest.fn((x) => ({ id: 'rel-1', ...x })), create: jest.fn((x) => x), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB(null)) };
const grantRepo: any = { findOne: jest.fn(), save: jest.fn((x) => ({ id: 'g-1', ...x })), create: jest.fn((x) => x), update: jest.fn(), delete: jest.fn() };
const docRepo: any = { findOne: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB([])) };
const obligationRepo: any = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB([])) };
const payrollRepo: any = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), save: jest.fn(), create: jest.fn((x) => x), count: jest.fn().mockResolvedValue(0), createQueryBuilder: jest.fn(() => makeQB([])) };
const employeeRepo: any = { find: jest.fn().mockResolvedValue([]) };
const usersService: any = { create: jest.fn(), update: jest.fn(), updatePasswordHash: jest.fn() };
const emailService: any = { credenciaisFuncionario: jest.fn() };
const auditLogsService: any = { log: jest.fn() };
const configService: any = { get: jest.fn().mockReturnValue('http://localhost:3000') };

describe('AccountingService — Gate 7.1 (multi-franquia)', () => {
  let service: AccountingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountingService,
        { provide: getRepositoryToken(AccountingFirm), useValue: firmRepo },
        { provide: getRepositoryToken(AccountingUser), useValue: accUserRepo },
        { provide: getRepositoryToken(AccountingFirmTenant), useValue: firmTenantRepo },
        { provide: getRepositoryToken(AccountingUserGrant), useValue: grantRepo },
        { provide: getRepositoryToken(AccountingDocument), useValue: docRepo },
        { provide: getRepositoryToken(FiscalObligation), useValue: obligationRepo },
        { provide: getRepositoryToken(PayrollEntry), useValue: payrollRepo },
        { provide: getRepositoryToken(HrEmployee), useValue: employeeRepo },
        { provide: UsersService, useValue: usersService },
        { provide: EmailService, useValue: emailService },
        { provide: AuditLogsService, useValue: auditLogsService },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();
    service = module.get(AccountingService);
    jest.clearAllMocks();
    firmRepo.createQueryBuilder.mockReturnValue(makeQB(null));
    accUserRepo.createQueryBuilder.mockReturnValue(makeQB([]));
    firmTenantRepo.createQueryBuilder.mockReturnValue(makeQB(null));
    docRepo.createQueryBuilder.mockReturnValue(makeQB([]));
  });

  describe('createFirm — escritório global + relação', () => {
    const dto = () => ({
      razaoSocial: 'ABC', nomeFantasia: 'ABC Contabilidade', cnpj: '11.222.333/0001-81',
      telefoneComercial: '1', whatsapp: '1', emailPrincipal: 'abc@x.test',
      logradouro: 'r', numero: '1', bairro: 'b', cidade: 'c', estado: 'SP',
      responsavelNome: 'r', responsavelCpf: '1', responsavelCrc: '1', responsavelTelefone: '1',
      responsavelWhatsapp: '1', responsavelEmail: 'r@x.test',
      possuiAcesso: true, emailAcesso: 'joao@abc.test', login: 'joao', perfilAcesso: 'CONTADOR',
      permissoes: { controladoria: { view: true } },
    });

    it('CNPJ novo: cria firm + relação ATIVA + usuário do escritório com role CONTADOR + grant', async () => {
      firmRepo.createQueryBuilder.mockReturnValue(makeQB(null)); // nenhum firm com esse CNPJ
      firmRepo.findOne.mockResolvedValue({ id: 'firm-1' });
      firmTenantRepo.findOne.mockResolvedValue(null);
      accUserRepo.findOne.mockResolvedValue(null);
      grantRepo.findOne.mockResolvedValue(null);
      usersService.create.mockResolvedValue({ id: 'login-joao' });

      await service.createFirm('tenant-A', dto() as any, 'u1');

      expect(usersService.create).toHaveBeenCalledWith(expect.objectContaining({ role: Role.CONTADOR }));
      expect(firmTenantRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', status: AccountingFirmTenantStatus.ATIVO }));
      expect(grantRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A' }));
    });

    it('CNPJ existente: REUSA o escritório, só cria a relação (não duplica firm)', async () => {
      firmRepo.createQueryBuilder.mockReturnValue(makeQB({ id: 'firm-existente', cnpj: '11222333000181' }));
      firmTenantRepo.findOne.mockResolvedValue(null);
      accUserRepo.findOne.mockResolvedValue({ id: 'au-existente' });
      grantRepo.findOne.mockResolvedValue(null);
      firmRepo.findOne.mockResolvedValue({ id: 'firm-existente' });

      await service.createFirm('tenant-A', dto() as any, 'u1');

      expect(firmRepo.save).not.toHaveBeenCalled(); // não duplica
      expect(firmTenantRepo.save).toHaveBeenCalledWith(expect.objectContaining({ accountingFirmId: 'firm-existente' }));
    });

    it('perfilAcesso operacional cru é rejeitado', async () => {
      firmRepo.createQueryBuilder.mockReturnValue(makeQB(null));
      firmTenantRepo.findOne.mockResolvedValue(null);
      accUserRepo.findOne.mockResolvedValue(null);
      await expect(service.createFirm('tenant-A', { ...dto(), perfilAcesso: 'TENANT_ADMIN' } as any, 'u1'))
        .rejects.toThrow(BadRequestException);
    });
  });

  describe('getFirm — relação obrigatória', () => {
    it('franquia sem relação com o escritório → Forbidden', async () => {
      firmRepo.findOne.mockResolvedValue({ id: 'firm-1' });
      firmTenantRepo.findOne.mockResolvedValue(null);
      await expect(service.getFirm('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
    });
    it('franquia com relação → ok', async () => {
      firmRepo.findOne.mockResolvedValue({ id: 'firm-1' });
      firmTenantRepo.findOne.mockResolvedValue({ id: 'rel-1' });
      await expect(service.getFirm('firm-1', franquiaA)).resolves.toBeDefined();
    });
    it('MASTER não precisa de relação', async () => {
      firmRepo.findOne.mockResolvedValue({ id: 'firm-1' });
      await expect(service.getFirm('firm-1', matriz)).resolves.toBeDefined();
    });
    it('escritório inexistente → NotFound', async () => {
      firmRepo.findOne.mockResolvedValue(null);
      await expect(service.getFirm('x', franquiaA)).rejects.toThrow(NotFoundException);
    });
    // Papel não-Matriz sem tenant (ex.: SUPPORT_ADMIN): antes ia
    // `tenantId: undefined` para o where e o TypeORM 1.x lançava erro (500).
    it('papel não-Matriz sem tenant → Forbidden, sem consultar relação', async () => {
      firmRepo.findOne.mockResolvedValue({ id: 'firm-1' });
      firmTenantRepo.findOne.mockClear();
      await expect(service.getFirm('firm-1', { role: Role.SUPPORT_ADMIN, tenantId: null } as any)).rejects.toThrow(ForbiddenException);
      expect(firmTenantRepo.findOne).not.toHaveBeenCalled();
    });
  });

  describe('mudarStatusRelacao — por franquia, independente', () => {
    it('revogar a relação de A não requer nada de B; marca revogadoEm', async () => {
      firmTenantRepo.findOne.mockResolvedValue({ id: 'rel-1', accountingFirmId: 'firm-1', tenantId: 'tenant-A' });
      await service.mudarStatusRelacao('firm-1', 'tenant-A', AccountingFirmTenantStatus.REVOGADO, franquiaA);
      expect(firmTenantRepo.update).toHaveBeenCalledWith('rel-1', expect.objectContaining({ status: 'REVOGADO', revogadoEm: expect.any(Date) }));
    });
    it('tenant diferente do requester → Forbidden', async () => {
      await expect(service.mudarStatusRelacao('firm-1', 'tenant-A', AccountingFirmTenantStatus.SUSPENSO, franquiaB))
        .rejects.toThrow(ForbiddenException);
    });
    it('relação inexistente → NotFound', async () => {
      firmTenantRepo.findOne.mockResolvedValue(null);
      await expect(service.mudarStatusRelacao('firm-1', 'tenant-A', AccountingFirmTenantStatus.SUSPENSO, franquiaA))
        .rejects.toThrow(NotFoundException);
    });
  });

  describe('createAccountingUser — cross-tenant', () => {
    it('escritório sem relação com a franquia → Forbidden', async () => {
      firmRepo.findOne.mockResolvedValue({ id: 'firm-x' });
      firmTenantRepo.findOne.mockResolvedValue(null);
      await expect(service.createAccountingUser('tenant-A', { escritorioId: 'firm-x', nome: 'n', email: 'n@x.test' } as any, 'u1'))
        .rejects.toThrow(ForbiddenException);
    });
  });

  describe('removeAccountingUser — §29 desativa o login inteiro', () => {
    it('desativa o User vinculado e marca INATIVO', async () => {
      accUserRepo.findOne.mockResolvedValue({ id: 'au-1', escritorioId: 'firm-1', userId: 'login-1' });
      firmTenantRepo.findOne.mockResolvedValue({ id: 'rel-1' });
      await service.removeAccountingUser('au-1', franquiaA);
      expect(usersService.update).toHaveBeenCalledWith('login-1', expect.objectContaining({ status: expect.anything() }));
      expect(accUserRepo.delete).not.toHaveBeenCalled();
    });
  });

  describe('folha de pagamento — calcularValorLiquido', () => {
    it('descontos > salário + benefícios → BadRequest', async () => {
      await expect(service.createPayrollEntry('tenant-A', { salarioBase: 1000, descontoInss: 800, descontoIrrf: 500, valeTransporte: 100 } as any, 'u1'))
        .rejects.toThrow(BadRequestException);
    });
    it('líquido positivo calcula normal', async () => {
      payrollRepo.save.mockImplementation((x: any) => Promise.resolve({ id: 'pay-1', ...x }));
      payrollRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', funcionarioId: 'emp-1' });
      const r = await service.createPayrollEntry('tenant-A', { salarioBase: 3000, descontoInss: 300, descontoIrrf: 200, valeTransporte: 150 } as any, 'u1');
      expect(r.valorLiquido).toBe(2650);
    });
  });
});
