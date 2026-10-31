import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DriverPaymentMethodsService } from './driver-payment-methods.service';
import { DriverBankAccount, BankAccountType } from './entities/driver-bank-account.entity';
import { DriverPixKey, PixKeyType } from './entities/driver-pix-key.entity';
import { Motorista } from './entities/motorista.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { SiemService } from '../siem/siem.service';
import { SiemAction } from '../siem/entities/siem-event.entity';
import { NotificationsService } from '../notifications/notifications.service';

const mockBankRepo = {
  find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(),
  manager: { transaction: jest.fn() },
};
const mockPixRepo = {
  find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn(), count: jest.fn(),
  manager: { transaction: jest.fn() },
};
const mockMotoristasRepo = { findOne: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockSiemService = { emit: jest.fn() };
const mockNotificationsService = { create: jest.fn() };

const motorista = { id: 'driver-1', userId: 'user-1', tenantId: 'tenant-A' } as Motorista;

describe('DriverPaymentMethodsService', () => {
  let service: DriverPaymentMethodsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DriverPaymentMethodsService,
        { provide: getRepositoryToken(DriverBankAccount), useValue: mockBankRepo },
        { provide: getRepositoryToken(DriverPixKey), useValue: mockPixRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: SiemService, useValue: mockSiemService },
        { provide: NotificationsService, useValue: mockNotificationsService },
      ],
    }).compile();

    service = module.get(DriverPaymentMethodsService);
    jest.clearAllMocks();
    mockMotoristasRepo.findOne.mockResolvedValue(motorista);
    mockBankRepo.create.mockImplementation((v) => v);
    mockBankRepo.save.mockImplementation((v) => Promise.resolve({ id: 'bank-1', ...v }));
    mockPixRepo.create.mockImplementation((v) => v);
    mockPixRepo.save.mockImplementation((v) => Promise.resolve({ id: 'pix-1', ...v }));
    const fakeManager = { getRepository: (entity: any) => (entity === DriverBankAccount ? mockBankRepo : mockPixRepo) };
    mockBankRepo.manager.transaction.mockImplementation(async (cb: any) => cb(fakeManager));
    mockPixRepo.manager.transaction.mockImplementation(async (cb: any) => cb(fakeManager));
  });

  describe('isolamento por motorista (BR-REC-001/002)', () => {
    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.listBankAccounts('user-x')).rejects.toThrow(ForbiddenException);
      await expect(service.listPixKeys('user-x')).rejects.toThrow(ForbiddenException);
    });

    it('lista contas filtrando sempre pelo motorista resolvido do JWT', async () => {
      mockBankRepo.find.mockResolvedValue([]);
      await service.listBankAccounts('user-1');
      expect(mockBankRepo.find).toHaveBeenCalledWith(expect.objectContaining({ where: { driverId: 'driver-1' } }));
    });
  });

  describe('createBankAccount', () => {
    // Conta utilizável pelo gateway de repasse: código do banco + CPF válido.
    const dto = {
      bankCode: '077', bankName: 'Banco Inter', accountType: BankAccountType.CORRENTE,
      agency: '0001', account: '123456', holderName: 'João Silva', holderCpf: '529.982.247-25',
    };

    it('recusa conta que o gateway não aceitaria (CPF inválido, sem código do banco, titular incompleto)', async () => {
      mockBankRepo.count.mockResolvedValue(0);
      await expect(service.createBankAccount('user-1', { ...dto, holderCpf: '12345678900' })).rejects.toThrow(/CPF do titular inválido/);
      await expect(service.createBankAccount('user-1', { ...dto, bankCode: undefined })).rejects.toThrow(/código do banco/);
      await expect(service.createBankAccount('user-1', { ...dto, holderName: 'João' })).rejects.toThrow(/nome completo/);
      expect(mockBankRepo.save).not.toHaveBeenCalled();
    });

    it('grava o CPF do titular só com dígitos', async () => {
      mockBankRepo.count.mockResolvedValue(0);
      await service.createBankAccount('user-1', dto);
      expect(mockBankRepo.create).toHaveBeenCalledWith(expect.objectContaining({ holderCpf: '52998224725', bankCode: '077' }));
    });

    it('marca como principal automaticamente quando é a primeira conta cadastrada', async () => {
      mockBankRepo.count.mockResolvedValue(0);
      const conta = await service.createBankAccount('user-1', dto);
      expect(conta.isPrincipal).toBe(true);
    });

    it('NÃO marca como principal quando já existe outra conta', async () => {
      mockBankRepo.count.mockResolvedValue(1);
      const conta = await service.createBankAccount('user-1', dto);
      expect(conta.isPrincipal).toBe(false);
    });

    it('gera auditoria, log de segurança (SIEM) e notificação (BR-REC-007/008)', async () => {
      mockBankRepo.count.mockResolvedValue(0);
      await service.createBankAccount('user-1', dto);
      expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', action: 'PAYMENT_METHOD_BANK_ACCOUNT_CREATED' }));
      expect(mockSiemService.emit).toHaveBeenCalledWith(expect.objectContaining({ action: SiemAction.PAYMENT_METHOD_CHANGED }));
      expect(mockNotificationsService.create).toHaveBeenCalledWith('user-1', 'tenant-A', expect.any(String), expect.any(String), undefined, 'driver-1', 'payment_method');
    });
  });

  describe('updateBankAccount / deleteBankAccount', () => {
    it('lança NotFoundException ao tentar editar conta de outro motorista', async () => {
      mockBankRepo.findOne.mockResolvedValue({ id: 'bank-1', driverId: 'outro-motorista' });
      await expect(service.updateBankAccount('user-1', 'bank-1', {})).rejects.toThrow(NotFoundException);
    });

    it('bloqueia excluir quando é a única forma de recebimento cadastrada (BR-REC-009/010)', async () => {
      mockBankRepo.findOne.mockResolvedValue({ id: 'bank-1', driverId: 'driver-1', isPrincipal: true, bankName: 'Inter' });
      mockBankRepo.count.mockResolvedValue(1);
      mockPixRepo.count.mockResolvedValue(0);
      await expect(service.deleteBankAccount('user-1', 'bank-1')).rejects.toThrow(BadRequestException);
      expect(mockBankRepo.delete).not.toHaveBeenCalled();
    });

    it('permite excluir quando existe outra forma de recebimento (conta ou pix)', async () => {
      const contas: Record<string, any> = {
        'bank-1': { id: 'bank-1', driverId: 'driver-1', isPrincipal: false, bankName: 'Inter' },
        'bank-2': { id: 'bank-2', driverId: 'driver-1', createdAt: new Date('2026-01-01') },
      };
      mockBankRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.id ? (contas[where.id] ?? null) : contas['bank-2']));
      mockBankRepo.count.mockResolvedValue(2);
      mockPixRepo.count.mockResolvedValue(0);
      await service.deleteBankAccount('user-1', 'bank-1');
      expect(mockBankRepo.delete).toHaveBeenCalledWith('bank-1');
    });

    it('promove automaticamente outra conta a principal ao excluir a que era principal', async () => {
      const contas: Record<string, any> = {
        'bank-1': { id: 'bank-1', driverId: 'driver-1', isPrincipal: true, bankName: 'Inter' },
        'bank-2': { id: 'bank-2', driverId: 'driver-1', createdAt: new Date('2026-01-01') },
      };
      // findOwnBankAccount busca por {where:{id}}; promoverNovaPrincipal busca a
      // mais antiga restante por {where:{driverId}, order:...} — sem "id" no where.
      mockBankRepo.findOne.mockImplementation(({ where }: any) => Promise.resolve(where.id ? (contas[where.id] ?? null) : contas['bank-2']));
      mockBankRepo.count.mockResolvedValue(2);
      mockPixRepo.count.mockResolvedValue(0);

      await service.deleteBankAccount('user-1', 'bank-1');

      expect(mockBankRepo.update).toHaveBeenCalledWith('bank-2', { isPrincipal: true });
    });

    it('promove uma chave Pix a principal quando não sobra nenhuma conta bancária', async () => {
      mockBankRepo.findOne.mockImplementation(({ where }: any) =>
        Promise.resolve(where.id === 'bank-1' ? { id: 'bank-1', driverId: 'driver-1', isPrincipal: true, bankName: 'Inter' } : null),
      );
      mockBankRepo.count.mockResolvedValue(1);
      mockPixRepo.count.mockResolvedValue(1);
      mockPixRepo.findOne.mockResolvedValue({ id: 'pix-1', driverId: 'driver-1', createdAt: new Date('2026-01-01') });

      await service.deleteBankAccount('user-1', 'bank-1');

      expect(mockPixRepo.update).toHaveBeenCalledWith('pix-1', { isPrincipal: true });
    });
  });

  describe('definirContaPrincipal (BR-REC-003)', () => {
    it('desmarca todas as outras contas do motorista antes de marcar a nova principal', async () => {
      mockBankRepo.findOne.mockResolvedValue({ id: 'bank-2', driverId: 'driver-1', bankName: 'Bradesco' });
      await service.definirContaPrincipal('user-1', 'bank-2');
      expect(mockBankRepo.update).toHaveBeenCalledWith({ driverId: 'driver-1' }, { isPrincipal: false });
      expect(mockBankRepo.update).toHaveBeenCalledWith('bank-2', { isPrincipal: true });
    });
  });

  describe('createPixKey / definirPixPrincipal (BR-REC-004)', () => {
    it('marca como principal automaticamente quando é a primeira chave cadastrada', async () => {
      mockPixRepo.count.mockResolvedValue(0);
      const chave = await service.createPixKey('user-1', { keyType: PixKeyType.EMAIL, keyValue: 'a@b.com' });
      expect(chave.isPrincipal).toBe(true);
    });

    it('normaliza a chave no formato do gateway e recusa chave inválida', async () => {
      mockPixRepo.count.mockResolvedValue(0);
      await service.createPixKey('user-1', { keyType: PixKeyType.PHONE, keyValue: '(11) 98765-4321' });
      expect(mockPixRepo.create).toHaveBeenCalledWith(expect.objectContaining({ keyType: 'PHONE', keyValue: '+5511987654321' }));
      await expect(service.createPixKey('user-1', { keyType: PixKeyType.CPF, keyValue: '111.111.111-11' })).rejects.toThrow(/CPF inválida/);
      await expect(service.createPixKey('user-1', { keyType: PixKeyType.RANDOM, keyValue: 'abc' })).rejects.toThrow(/aleatória inválida/);
    });

    it('atualização valida o resultado final (tipo novo com o valor existente)', async () => {
      mockPixRepo.findOne.mockResolvedValue({ id: 'pix-1', driverId: 'driver-1', keyType: PixKeyType.EMAIL, keyValue: 'a@b.com' });
      await expect(service.updatePixKey('user-1', 'pix-1', { keyType: PixKeyType.CPF })).rejects.toThrow(/CPF inválida/);
      expect(mockPixRepo.update).not.toHaveBeenCalled();
    });

    it('definirPixPrincipal desmarca as outras chaves antes de marcar a nova', async () => {
      mockPixRepo.findOne.mockResolvedValue({ id: 'pix-2', driverId: 'driver-1', keyType: PixKeyType.CPF });
      await service.definirPixPrincipal('user-1', 'pix-2');
      expect(mockPixRepo.update).toHaveBeenCalledWith({ driverId: 'driver-1' }, { isPrincipal: false });
      expect(mockPixRepo.update).toHaveBeenCalledWith('pix-2', { isPrincipal: true });
    });
  });
});
