import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { BrandingService } from './branding.service';
import { Tenant, TenantStatus, TenantType } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

const mockRepo     = { findOne: jest.fn(), update: jest.fn() };
const mockAudit    = { log: jest.fn() };

const makeTenant = (overrides: Partial<Tenant> = {}): Partial<Tenant> => ({
  id: 'tenant-1',
  name: 'Move Brasil',
  slug: 'move-brasil',
  tenantType: TenantType.WHITE_LABEL,
  status: TenantStatus.ATIVO,
  appName: 'Move Brasil',
  logoUrl: 'https://cdn.example.com/logo.png',
  iconUrl: null as any,
  splashUrl: null as any,
  primaryColor: '#0055FF',
  secondaryColor: '#111111',
  accentColor: '#FF6600',
  fontFamily: 'Inter',
  ...overrides,
});

describe('BrandingService — doc/8 White Label', () => {
  let service: BrandingService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        BrandingService,
        { provide: getRepositoryToken(Tenant), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAudit },
      ],
    }).compile();

    service = module.get<BrandingService>(BrandingService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('findBySlug — endpoint público (RN-WL-001)', () => {
    it('retorna payload de branding pelo slug', async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant());
      const result = await service.findBySlug('move-brasil');
      expect(result.slug).toBe('move-brasil');
      expect(result.primaryColor).toBe('#0055FF');
      expect(result.tenantId).toBe('tenant-1');
    });

    it('usa name como fallback quando appName não está definido', async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant({ appName: null as any }));
      const result = await service.findBySlug('move-brasil');
      expect(result.appName).toBe('Move Brasil');
    });

    it('lança NotFoundException para slug inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findBySlug('nao-existe')).rejects.toThrow(NotFoundException);
    });
  });

  describe('findByTenantId', () => {
    it('retorna payload completo de branding', async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant());
      const result = await service.findByTenantId('tenant-1');
      expect(result.primaryColor).toBe('#0055FF');
      expect(result.secondaryColor).toBe('#111111');
      expect(result.accentColor).toBe('#FF6600');
      expect(result.fontFamily).toBe('Inter');
    });

    it('lança NotFoundException para tenant inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.findByTenantId('ghost')).rejects.toThrow(NotFoundException);
    });
  });

  describe('update — RN-WL-005 (versionamento via auditoria)', () => {
    it('persiste campos de branding atualizados', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant())                                   // verificação inicial
        .mockResolvedValueOnce(makeTenant({ primaryColor: '#FF0000' }));       // retorno pós-update

      const result = await service.update('tenant-1', 'user-1', { primaryColor: '#FF0000' });

      expect(mockRepo.update).toHaveBeenCalledWith('tenant-1', { primaryColor: '#FF0000' });
      expect(result.primaryColor).toBe('#FF0000');
    });

    it('registra BRANDING_UPDATED no AuditLog (RN-WL-005)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant())
        .mockResolvedValueOnce(makeTenant({ appName: 'Move SP' }));

      await service.update('tenant-1', 'user-1', { appName: 'Move SP' });

      await new Promise(setImmediate);
      expect(mockAudit.log).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'BRANDING_UPDATED',
          tenantId: 'tenant-1',
          userId: 'user-1',
          resource: 'tenants',
        }),
      );
    });

    it('lança NotFoundException para tenant inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.update('ghost', 'user-1', {})).rejects.toThrow(NotFoundException);
    });

    it('isolamento — update de tenant-A não afeta tenant-B (RN-WL-002)', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant({ id: 'tenant-A' }))
        .mockResolvedValueOnce(makeTenant({ id: 'tenant-A', primaryColor: '#AAAAAA' }));

      await service.update('tenant-A', 'user-1', { primaryColor: '#AAAAAA' });

      expect(mockRepo.update).toHaveBeenCalledWith('tenant-A', expect.any(Object));
      expect(mockRepo.update).not.toHaveBeenCalledWith('tenant-B', expect.any(Object));
    });
  });
});
