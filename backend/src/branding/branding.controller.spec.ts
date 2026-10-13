import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { BrandingController } from './branding.controller';
import { BrandingService } from './branding.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockBrandingService = {
  findBySlug: jest.fn(),
  findByTenantId: jest.fn(),
  update: jest.fn(),
};

describe('BrandingController', () => {
  let controller: BrandingController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [BrandingController],
      providers: [{ provide: BrandingService, useValue: mockBrandingService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<BrandingController>(BrandingController);
    jest.clearAllMocks();
  });

  describe('findPublic', () => {
    it('retorna a identidade visual pelo slug, sem autenticação', async () => {
      mockBrandingService.findBySlug.mockResolvedValue({ appName: 'TaxiSP', primaryColor: '#000' });

      const result = await controller.findPublic('taxi-sp');

      expect(mockBrandingService.findBySlug).toHaveBeenCalledWith('taxi-sp');
      expect(result).toEqual({ success: true, data: { appName: 'TaxiSP', primaryColor: '#000' } });
    });
  });

  describe('findOwn', () => {
    it('retorna a identidade visual do tenant do usuário logado', async () => {
      mockBrandingService.findByTenantId.mockResolvedValue({ appName: 'TaxiSP' });

      const result = await controller.findOwn('t1');

      expect(mockBrandingService.findByTenantId).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { appName: 'TaxiSP' } });
    });
  });

  describe('update', () => {
    it('atualiza a identidade visual repassando tenantId, userId e dto', async () => {
      const dto = { primaryColor: '#FF0000' } as any;
      mockBrandingService.update.mockResolvedValue({ appName: 'TaxiSP', ...dto });

      const result = await controller.update('t1', 'u1', dto);

      // Autosserviço Minha Marca: exclusivo White Label (o serviço confere o tipo do tenant).
      expect(mockBrandingService.update).toHaveBeenCalledWith('t1', 'u1', dto, { exigirWhiteLabel: true });
      expect(result).toEqual({ success: true, data: { appName: 'TaxiSP', ...dto } });
    });
  });

  // Papel sem franquia (Matriz/contador global) — antes o null chegava ao
  // `where` do TypeORM e a resposta era 500.
  describe('usuário sem franquia vinculada', () => {
    it('GET → 404, sem consultar o banco', async () => {
      mockBrandingService.findByTenantId.mockClear();
      await expect(controller.findOwn(null)).rejects.toThrow(NotFoundException);
      expect(mockBrandingService.findByTenantId).not.toHaveBeenCalled();
    });

    it('PATCH → 400, sem consultar o banco', async () => {
      mockBrandingService.update.mockClear();
      await expect(controller.update(null as any, 'u1', {} as any)).rejects.toThrow(BadRequestException);
      expect(mockBrandingService.update).not.toHaveBeenCalled();
    });
  });
});
