import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { LgpdController } from './lgpd.controller';
import { LgpdService } from './lgpd.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Role } from '../roles/roles.enum';
import { LgpdRequestStatus, LgpdRequestType } from './entities/lgpd-request.entity';

const allowGuard = { canActivate: () => true };
const masterAdmin = { sub: 'u-master', role: Role.MASTER_ADMIN, tenantId: null };
const tenantAdminT1 = { sub: 'u-t1', role: Role.TENANT_ADMIN, tenantId: 't1' };

const mockSvc = {
  findRequests: jest.fn(),
  createRequest: jest.fn(),
  findRequestById: jest.fn(),
  updateRequestStatus: jest.fn(),
  exportUserData: jest.fn(),
  anonymizeUser: jest.fn(),
};

describe('LgpdController', () => {
  let controller: LgpdController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [LgpdController],
      providers: [{ provide: LgpdService, useValue: mockSvc }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<LgpdController>(LgpdController);
    jest.clearAllMocks();
  });

  describe('findAll', () => {
    it('MASTER_ADMIN pode listar solicitações de qualquer tenant', async () => {
      mockSvc.findRequests.mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      await controller.findAll(masterAdmin, 't1');
      expect(mockSvc.findRequests).toHaveBeenCalledWith(undefined, 't1', 1, 20);
    });

    it('TENANT_ADMIN é sempre restrito ao próprio tenant, ignorando query', async () => {
      mockSvc.findRequests.mockResolvedValue({ data: [], meta: { total: 0, page: 1, limit: 20, totalPages: 0 } });
      await controller.findAll(tenantAdminT1, 't2');
      expect(mockSvc.findRequests).toHaveBeenCalledWith(undefined, 't1', 1, 20);
    });
  });

  describe('create', () => {
    it('cria solicitação para o próprio tenant', async () => {
      mockSvc.createRequest.mockResolvedValue({ id: 'r1' });
      const dto = { userId: 'user-1', tenantId: 't1', requestType: LgpdRequestType.ACESSO };
      await expect(controller.create(dto as any, tenantAdminT1)).resolves.toEqual({ success: true, message: 'Solicitação registrada com sucesso', data: { id: 'r1' } });
    });

    it('nega criação de solicitação para outro tenant', async () => {
      const dto = { userId: 'user-1', tenantId: 't2', requestType: LgpdRequestType.ACESSO };
      await expect(controller.create(dto as any, tenantAdminT1)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.createRequest).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('atualiza status da solicitação do próprio tenant', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't1' });
      mockSvc.updateRequestStatus.mockResolvedValue({ id: 'r1', status: LgpdRequestStatus.EM_ANDAMENTO });
      await controller.update('r1', { status: LgpdRequestStatus.EM_ANDAMENTO } as any, tenantAdminT1);
      expect(mockSvc.updateRequestStatus).toHaveBeenCalledWith('r1', 'u-t1', LgpdRequestStatus.EM_ANDAMENTO, undefined);
    });

    it('nega atualização de solicitação de outro tenant', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't2' });
      await expect(controller.update('r1', {} as any, tenantAdminT1)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.updateRequestStatus).not.toHaveBeenCalled();
    });
  });

  describe('export', () => {
    it('exporta dados do titular e conclui a solicitação', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't1', userId: 'user-1' });
      mockSvc.exportUserData.mockResolvedValue({ exportedAt: 'now' });
      mockSvc.updateRequestStatus.mockResolvedValue({ id: 'r1', status: LgpdRequestStatus.CONCLUIDO });
      await controller.export('r1', tenantAdminT1);
      expect(mockSvc.exportUserData).toHaveBeenCalledWith({ id: 'r1', tenantId: 't1', userId: 'user-1' }, tenantAdminT1, 'u-t1');
      expect(mockSvc.updateRequestStatus).toHaveBeenCalledWith('r1', 'u-t1', LgpdRequestStatus.CONCLUIDO);
    });

    it('nega exportação de solicitação de outro tenant', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't2', userId: 'user-1' });
      await expect(controller.export('r1', tenantAdminT1)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.exportUserData).not.toHaveBeenCalled();
    });
  });

  describe('anonymize', () => {
    it('anonimiza titular e conclui a solicitação', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't1', userId: 'user-1' });
      mockSvc.anonymizeUser.mockResolvedValue(undefined);
      mockSvc.updateRequestStatus.mockResolvedValue({ id: 'r1', status: LgpdRequestStatus.CONCLUIDO });
      await controller.anonymize('r1', tenantAdminT1);
      expect(mockSvc.anonymizeUser).toHaveBeenCalledWith({ id: 'r1', tenantId: 't1', userId: 'user-1' }, tenantAdminT1, 'u-t1');
      expect(mockSvc.updateRequestStatus).toHaveBeenCalledWith('r1', 'u-t1', LgpdRequestStatus.CONCLUIDO);
    });

    it('nega anonimização de solicitação de outro tenant', async () => {
      mockSvc.findRequestById.mockResolvedValue({ id: 'r1', tenantId: 't2', userId: 'user-1' });
      await expect(controller.anonymize('r1', tenantAdminT1)).rejects.toThrow(ForbiddenException);
      expect(mockSvc.anonymizeUser).not.toHaveBeenCalled();
    });
  });
});
