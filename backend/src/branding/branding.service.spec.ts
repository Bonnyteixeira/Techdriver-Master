import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { BrandingService } from './branding.service';
import { Tenant, TenantStatus, TenantType } from '../tenants/entities/tenant.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { StorageService } from '../storage/storage.service';
import { User } from '../users/entities/user.entity';
import { BrandAsset } from './entities/brand-asset.entity';

const mockRepo     = { findOne: jest.fn(), update: jest.fn() };
const mockAudit    = { log: jest.fn(), findAll: jest.fn() };
const mockAssets   = { create: jest.fn((x) => x), save: jest.fn(async (x) => ({ ...x, id: 'asset-1' })), createQueryBuilder: jest.fn() };
const mockUsers    = { find: jest.fn() };
const mockStorage  = { upload: jest.fn(async () => ({ url: 'data:image/png;base64,AAA', key: null, provider: 'local' })) };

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
        { provide: getRepositoryToken(BrandAsset), useValue: mockAssets },
        { provide: getRepositoryToken(User), useValue: mockUsers },
        { provide: StorageService, useValue: mockStorage },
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

    // Auditoria Minha Marca — MM-06: o log agora carrega o diff.
    it('registra no AuditLog o diff (campo, de → para) dos campos que mudaram', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant({ appName: 'Antigo', primaryColor: '#0055FF' }))
        .mockResolvedValueOnce(makeTenant({ appName: 'Novo', primaryColor: '#FF0000' }));

      await service.update('tenant-1', 'user-1', { appName: 'Novo', primaryColor: '#FF0000', secondaryColor: '#111111' });
      await new Promise(setImmediate);

      const call = mockAudit.log.mock.calls[0][0];
      expect(call.metadata.camposAlterados.sort()).toEqual(['appName', 'primaryColor']); // secondaryColor não mudou
      expect(call.metadata.diff.appName).toEqual({ de: 'Antigo', para: 'Novo' });
      expect(call.metadata.diff.primaryColor).toEqual({ de: '#0055FF', para: '#FF0000' });
    });

    it('MM-06 — só grava as colunas de branding (whitelist do serviço), nunca campos fora do conjunto', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant())
        .mockResolvedValueOnce(makeTenant());

      await service.update('tenant-1', 'user-1', { status: 'BLOQUEADO', slug: 'roubado', primaryColor: '#123456' } as any);

      const patch = mockRepo.update.mock.calls[0][1];
      expect(patch).toEqual({ primaryColor: '#123456' });
      expect(patch).not.toHaveProperty('status');
      expect(patch).not.toHaveProperty('slug');
    });

    it('dto vazio (nenhum campo) não dispara UPDATE no banco', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(makeTenant())
        .mockResolvedValueOnce(makeTenant());

      await service.update('tenant-1', 'user-1', {});
      expect(mockRepo.update).not.toHaveBeenCalled();
    });
  });

  // Minha Marca é exclusiva de operações White Label.
  describe("exclusividade White Label", () => {
    const PNG = "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString("base64");

    it("payload informa tipo da operação e se é White Label", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant({ tenantType: TenantType.FRANQUIA }));
      const r = await service.findByTenantId("tenant-1");
      expect(r.tenantType).toBe(TenantType.FRANQUIA);
      expect(r.whiteLabel).toBe(false);
    });

    it("autosserviço (exigirWhiteLabel) recusa franquia comum com 403 e não grava", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant({ tenantType: TenantType.FRANQUIA }));
      await expect(service.update("tenant-1", "u1", { primaryColor: "#000000" }, { exigirWhiteLabel: true })).rejects.toThrow(ForbiddenException);
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it("caminho da Matriz (Detalhes da franquia) continua valendo para qualquer tipo", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant({ tenantType: TenantType.FRANQUIA }));
      await service.update("tenant-1", "u1", { primaryColor: "#000000" });
      expect(mockRepo.update).toHaveBeenCalled();
    });

    it("envio de imagem recusa operação que não é White Label", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant({ tenantType: TenantType.PROPRIA }));
      await expect(service.enviarImagem("tenant-1", "LOGO", PNG, "logo.png", "u1")).rejects.toThrow(ForbiddenException);
      expect(mockStorage.upload).not.toHaveBeenCalled();
    });

    it("envio de imagem White Label: guarda no storage e devolve a URL pública curta (aceita pelo DTO)", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant());
      const r = await service.enviarImagem("tenant-1", "LOGO", PNG, "logo.png", "u1");
      expect(mockStorage.upload).toHaveBeenCalledWith(expect.objectContaining({ mimeType: "image/png", folder: "marca/tenant-1" }));
      expect(r.url).toBe("/api/v1/branding/public/assets/asset-1");
      expect(mockAudit.log).toHaveBeenCalledWith(expect.objectContaining({ action: "BRANDING_ASSET_UPLOADED", tenantId: "tenant-1" }));
    });

    it("envio de imagem recusa arquivo que não é imagem pelos bytes (ex.: SVG/HTML renomeado)", async () => {
      mockRepo.findOne.mockResolvedValue(makeTenant());
      const svg = "data:image/png;base64," + Buffer.from("<svg onload=alert(1)>").toString("base64");
      await expect(service.enviarImagem("tenant-1", "LOGO", svg, "x.png", "u1")).rejects.toThrow(BadRequestException);
    });
  });

  describe("historico (RN-WL-005)", () => {
    it("lista só alterações reais, com o nome de quem alterou", async () => {
      mockAudit.findAll.mockResolvedValue({ data: [
        { id: "l1", userId: "u1", createdAt: new Date("2026-10-01"), metadata: { camposAlterados: ["primaryColor"], diff: { primaryColor: { de: "#111111", para: "#222222" } } } },
        { id: "l2", userId: "u1", createdAt: new Date("2026-09-01"), metadata: { camposAlterados: [], diff: {} } },
      ] });
      mockUsers.find.mockResolvedValue([{ id: "u1", name: "Ana" }]);
      const h = await service.historico("tenant-1");
      expect(mockAudit.findAll).toHaveBeenCalledWith(expect.objectContaining({ tenantId: "tenant-1", actions: ["BRANDING_UPDATED"] }));
      expect(h).toHaveLength(1);
      expect(h[0]).toMatchObject({ autor: "Ana", camposAlterados: ["primaryColor"] });
    });
  });
});
