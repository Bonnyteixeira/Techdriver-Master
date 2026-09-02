import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccountingService } from './accounting.service';
import { AccountingFirm } from './entities/accounting-firm.entity';
import { AccountingUser } from './entities/accounting-user.entity';
import { AccountingDocument } from './entities/accounting-document.entity';
import { FiscalObligation } from './entities/fiscal-obligation.entity';
import { PayrollEntry } from './entities/payroll-entry.entity';
import { HrEmployee } from '../hr/entities/hr-employee.entity';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Role } from '../roles/roles.enum';

// RN-QA-009: isolamento multi-tenant em Contabilidade — achado real de auditoria
// (resetarSenha/bloquearAcesso/etc. não checavam tenantId antes desta correção,
// permitindo account-takeover de escritório contábil de outro tenant).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockFirmRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), save: jest.fn((x) => ({ id: 'firm-1', ...x })), create: jest.fn((x) => x), count: jest.fn().mockResolvedValue(0) };
const mockAccUserRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), save: jest.fn((x) => x), create: jest.fn((x) => x), count: jest.fn().mockResolvedValue(0) };
const mockDocRepo = { findOne: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0) };
const mockObligationRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0) };
const mockPayrollRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), save: jest.fn(), create: jest.fn((x) => x), count: jest.fn().mockResolvedValue(0) };
const mockEmployeeRepo = { find: jest.fn().mockResolvedValue([]) };
const mockUsersService = { create: jest.fn(), update: jest.fn(), updatePasswordHash: jest.fn() };
const mockEmailService = { credenciaisFuncionario: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue('http://localhost:3000') };

const makeFirm = (overrides: Partial<AccountingFirm> = {}): Partial<AccountingFirm> => ({
  id: 'firm-1',
  tenantId: 'tenant-A',
  userId: 'user-1',
  nomeFantasia: 'Contábil X',
  emailPrincipal: 'contato@contabilx.com',
  emailAcesso: 'contato@contabilx.com',
  login: 'contabilx',
  ...overrides,
});

describe('AccountingService — isolamento multi-tenant (RN-QA-009)', () => {
  let service: AccountingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AccountingService,
        { provide: getRepositoryToken(AccountingFirm), useValue: mockFirmRepo },
        { provide: getRepositoryToken(AccountingUser), useValue: mockAccUserRepo },
        { provide: getRepositoryToken(AccountingDocument), useValue: mockDocRepo },
        { provide: getRepositoryToken(FiscalObligation), useValue: mockObligationRepo },
        { provide: getRepositoryToken(PayrollEntry), useValue: mockPayrollRepo },
        { provide: getRepositoryToken(HrEmployee), useValue: mockEmployeeRepo },
        { provide: UsersService, useValue: mockUsersService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AccountingService>(AccountingService);
    jest.clearAllMocks();
    mockFirmRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('getFirm', () => {
    it('lança ForbiddenException para tenant diferente quando requester é informado', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.getFirm('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('sem requester (uso interno) não checa tenant', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.getFirm('firm-1')).resolves.toBeDefined();
    });

    it('lança NotFoundException quando o escritório não existe', async () => {
      mockFirmRepo.findOne.mockResolvedValue(null);
      await expect(service.getFirm('inexistente', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });

  describe('endpoints sensíveis de conta (account-takeover corrigido)', () => {
    it('resetarSenha nega reset de senha de escritório de outro tenant', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.resetarSenha('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('resetarSenha permite quando o requester é do mesmo tenant', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      await expect(service.resetarSenha('firm-1', franquiaA)).resolves.toBeDefined();
      expect(mockUsersService.updatePasswordHash).toHaveBeenCalled();
    });

    it('reenviarCredenciais nega para tenant diferente', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.reenviarCredenciais('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('bloquearAcesso/desbloquearAcesso negam para tenant diferente', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.bloquearAcesso('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.desbloquearAcesso('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.update).not.toHaveBeenCalled();
    });

    it('updateFirm/removeFirm negam para tenant diferente', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.updateFirm('firm-1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      await expect(service.removeFirm('firm-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockFirmRepo.delete).not.toHaveBeenCalled();
    });

    it('MASTER_ADMIN consegue resetar senha de escritório de qualquer tenant', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm());
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      await expect(service.resetarSenha('firm-1', matriz)).resolves.toBeDefined();
    });
  });

  describe('GATE 7 — login do escritório e ciclo de vida do vínculo', () => {
    it('CTB-001/002: createFirm com acesso provisiona User com role CONTADOR (nunca TENANT_ADMIN)', async () => {
      mockUsersService.create.mockResolvedValue({ id: 'user-new' });
      await service.createFirm('tenant-A', {
        nomeFantasia: 'XYZ', emailAcesso: 'j@x.test', login: 'j', perfilAcesso: 'CONTADOR',
        possuiAcesso: true, permissoes: { contabilidade: { visualizar: true } },
      } as any, 'u1');
      expect(mockUsersService.create).toHaveBeenCalledWith(expect.objectContaining({ role: Role.CONTADOR }));
    });

    it('CTB-002: perfilAcesso operacional cru ("TENANT_ADMIN") é rejeitado', async () => {
      await expect(service.createFirm('tenant-A', {
        nomeFantasia: 'X', emailAcesso: 'e@x.test', login: 'e', perfilAcesso: 'TENANT_ADMIN', possuiAcesso: true,
      } as any, 'u1')).rejects.toThrow(BadRequestException);
      expect(mockUsersService.create).not.toHaveBeenCalled();
    });

    it('CTB-003: removeFirm com histórico NÃO faz hard delete — revoga (status REVOGADO) e desativa o User', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm({ userId: 'user-1' }));
      mockDocRepo.count.mockResolvedValue(3);
      await service.removeFirm('firm-1', franquiaA);
      expect(mockFirmRepo.delete).not.toHaveBeenCalled();
      expect(mockUsersService.update).toHaveBeenCalledWith('user-1', expect.objectContaining({ status: expect.anything() }));
      expect(mockFirmRepo.update).toHaveBeenCalledWith('firm-1', expect.objectContaining({ status: 'REVOGADO' }));
    });

    it('CTB-004: desativarFirm também suspende o login', async () => {
      mockFirmRepo.findOne.mockResolvedValue(makeFirm({ userId: 'user-1' }));
      await service.desativarFirm('firm-1', franquiaA);
      expect(mockUsersService.update).toHaveBeenCalledWith('user-1', expect.objectContaining({ status: expect.anything() }));
    });

    it('CTB-007: createAccountingUser rejeita escritorioId de outro tenant', async () => {
      mockFirmRepo.findOne.mockResolvedValue({ id: 'firm-x', tenantId: 'tenant-B' });
      await expect(service.createAccountingUser('tenant-A', { escritorioId: 'firm-x', nome: 'n', email: 'n@x.test' } as any, 'u1'))
        .rejects.toThrow(ForbiddenException);
    });

    it('CTB-006: listDocuments não devolve o binário (arquivo)', async () => {
      const qb: any = {
        select: jest.fn().mockReturnThis(), orderBy: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(),
        where: jest.fn().mockReturnThis(), getMany: jest.fn().mockResolvedValue([{ id: 'd1', nome: 'x' }]),
      };
      (mockDocRepo as any).createQueryBuilder = jest.fn(() => qb);
      const rows = await service.listDocuments('tenant-A');
      expect(qb.select).toHaveBeenCalled();
      expect(JSON.stringify(rows)).not.toContain('arquivo');
    });
  });

  describe('folha de pagamento — calcularValorLiquido (achado de auditoria financeira)', () => {
    it('lança BadRequestException quando descontos superam salário + benefícios', async () => {
      const dto = { salarioBase: 1000, descontoInss: 800, descontoIrrf: 500, valeTransporte: 100 } as any;
      await expect(service.createPayrollEntry('tenant-A', dto, 'u1')).rejects.toThrow(BadRequestException);
      expect(mockPayrollRepo.save).not.toHaveBeenCalled();
    });

    it('calcula líquido normalmente quando o resultado é positivo', async () => {
      mockPayrollRepo.save.mockImplementation((x: any) => Promise.resolve({ id: 'pay-1', ...x }));
      mockPayrollRepo.findOne.mockResolvedValue({ id: 'pay-1', tenantId: 'tenant-A', funcionarioId: 'emp-1' });
      const dto = { salarioBase: 3000, descontoInss: 300, descontoIrrf: 200, valeTransporte: 150 } as any;
      const result = await service.createPayrollEntry('tenant-A', dto, 'u1');
      expect(result.valorLiquido).toBe(2650);
    });
  });
});
