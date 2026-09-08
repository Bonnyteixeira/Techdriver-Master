import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HrService } from './hr.service';
import { HrDepartment } from './entities/hr-department.entity';
import { HrFuncao } from './entities/hr-funcao.entity';
import { HrEmployee, HrStatusAcesso } from './entities/hr-employee.entity';
import { UsersService } from '../users/users.service';
import { EmailService } from '../email/email.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { Role } from '../roles/roles.enum';

// RN-QA-008: isolamento multi-tenant em RH — achado real de auditoria (nenhum endpoint
// de :id checava tenantId antes desta correção).

const franquiaA = { sub: 'u1', role: Role.TENANT_ADMIN, tenantId: 'tenant-A' };
const franquiaB = { sub: 'u2', role: Role.TENANT_ADMIN, tenantId: 'tenant-B' };
const matriz = { sub: 'u3', role: Role.MASTER_ADMIN, tenantId: null };

const mockDeptRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockFuncaoRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), save: jest.fn(), create: jest.fn(), count: jest.fn().mockResolvedValue(0) };
const mockEmpRepo = { findOne: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn().mockResolvedValue(0), save: jest.fn(), create: jest.fn() };
const mockUsersService = {
  findByIds: jest.fn().mockResolvedValue([]), update: jest.fn(), updatePasswordHash: jest.fn(),
  setMustChangePassword: jest.fn(), findAll: jest.fn().mockResolvedValue({ data: [] }), create: jest.fn(),
};
const mockEmailService = { credenciaisFuncionario: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockConfigService = { get: jest.fn().mockReturnValue('http://localhost:3000') };
// GATE HR — Configurações real enforcement: sem nenhuma política gravada no
// tenant, getPolicy() cai nos defaults (DEFAULT_HR_SECURITY_POLICY) — mesmo
// comportamento que o front antigo tinha no primeiro acesso ao localStorage.
const mockSettingsService = { findOwn: jest.fn().mockResolvedValue({}), upsertMany: jest.fn() };
const mockNotificationsService = { create: jest.fn() };

const makeEmployee = (overrides: Partial<HrEmployee> = {}): Partial<HrEmployee> => ({
  id: 'emp-1',
  tenantId: 'tenant-A',
  userId: 'user-1',
  nome: 'Ana',
  email: 'ana@empresa.com',
  emailAcesso: 'ana@empresa.com',
  login: 'ana',
  statusAcesso: HrStatusAcesso.ATIVO,
  permissoes: {},
  ...overrides,
});

describe('HrService — isolamento multi-tenant (RN-QA-008)', () => {
  let service: HrService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HrService,
        { provide: getRepositoryToken(HrDepartment), useValue: mockDeptRepo },
        { provide: getRepositoryToken(HrFuncao), useValue: mockFuncaoRepo },
        { provide: getRepositoryToken(HrEmployee), useValue: mockEmpRepo },
        { provide: UsersService, useValue: mockUsersService },
        { provide: EmailService, useValue: mockEmailService },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: ConfigService, useValue: mockConfigService },
        { provide: SettingsService, useValue: mockSettingsService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get<HrService>(HrService);
    jest.clearAllMocks();
    mockDeptRepo.update.mockResolvedValue({ affected: 1 });
    mockFuncaoRepo.update.mockResolvedValue({ affected: 1 });
    mockEmpRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('departamentos', () => {
    it('updateDepartment lança ForbiddenException para tenant diferente', async () => {
      mockDeptRepo.findOne.mockResolvedValue({ id: 'dep1', tenantId: 'tenant-A' });
      await expect(service.updateDepartment('dep1', { nome: 'X' } as any, franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockDeptRepo.update).not.toHaveBeenCalled();
    });

    it('updateDepartment permite quando o tenant bate', async () => {
      mockDeptRepo.findOne.mockResolvedValue({ id: 'dep1', tenantId: 'tenant-A' });
      await expect(service.updateDepartment('dep1', { nome: 'X' } as any, franquiaA)).resolves.toBeDefined();
    });

    it('MASTER_ADMIN passa por qualquer tenant', async () => {
      mockDeptRepo.findOne.mockResolvedValue({ id: 'dep1', tenantId: 'tenant-A' });
      await expect(service.removeDepartment('dep1', matriz)).resolves.not.toThrow();
    });
  });

  describe('funcionários — endpoints sensíveis', () => {
    it('getEmployee (com requester) lança ForbiddenException para tenant diferente', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.getEmployee('emp-1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('getEmployee sem requester (uso interno) não checa tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.getEmployee('emp-1')).resolves.toBeDefined();
    });

    it('bloquearAcesso nega bloqueio de funcionário de outro tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.bloquearAcesso('emp-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.update).not.toHaveBeenCalled();
    });

    it('resetarSenha nega reset de senha de funcionário de outro tenant — bug de account-takeover corrigido', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.resetarSenha('emp-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockUsersService.updatePasswordHash).not.toHaveBeenCalled();
    });

    it('resetarSenha permite quando o requester é do mesmo tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      await expect(service.resetarSenha('emp-1', franquiaA)).resolves.toBeDefined();
      expect(mockUsersService.updatePasswordHash).toHaveBeenCalled();
    });

    it('reenviarCredenciais nega para tenant diferente', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.reenviarCredenciais('emp-1', franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('removeEmployee nega exclusão de funcionário de outro tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.removeEmployee('emp-1', franquiaB)).rejects.toThrow(ForbiddenException);
      expect(mockEmpRepo.delete).not.toHaveBeenCalled();
    });

    it('updateEmployee nega edição de funcionário de outro tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      await expect(service.updateEmployee('emp-1', {} as any, franquiaB)).rejects.toThrow(ForbiddenException);
    });

    it('MASTER_ADMIN consegue resetar senha de funcionário de qualquer tenant', async () => {
      mockEmpRepo.findOne.mockResolvedValue(makeEmployee());
      mockUsersService.updatePasswordHash.mockResolvedValue(undefined);
      await expect(service.resetarSenha('emp-1', matriz)).resolves.toBeDefined();
    });

    it('lança NotFoundException quando o funcionário não existe', async () => {
      mockEmpRepo.findOne.mockResolvedValue(null);
      await expect(service.getEmployee('inexistente', franquiaA)).rejects.toThrow(NotFoundException);
    });
  });
});
