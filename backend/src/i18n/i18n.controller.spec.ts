import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { I18nController } from './i18n.controller';
import { I18nService } from './i18n.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';

const allowGuard = { canActivate: () => true };

const mockI18nService = {
  getLocale: jest.fn(),
  upsert: jest.fn(),
};

describe('I18nController', () => {
  let controller: I18nController;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [I18nController],
      providers: [{ provide: I18nService, useValue: mockI18nService }],
    })
      .overrideGuard(JwtAuthGuard).useValue(allowGuard)
      .overrideGuard(RolesGuard).useValue(allowGuard)
      .compile();

    controller = module.get<I18nController>(I18nController);
    jest.clearAllMocks();
  });

  describe('getLocale', () => {
    it('retorna o locale do tenant do usuário atual', async () => {
      mockI18nService.getLocale.mockResolvedValue({ language: 'pt-BR', currency: 'BRL', timezone: 'America/Sao_Paulo' });

      const result = await controller.getLocale('t1');

      expect(mockI18nService.getLocale).toHaveBeenCalledWith('t1');
      expect(result).toEqual({ success: true, data: { language: 'pt-BR', currency: 'BRL', timezone: 'America/Sao_Paulo' } });
    });
  });

  describe('upsertLocale', () => {
    it('atualiza o locale repassando tenantId, userId e dto', async () => {
      const dto = { language: 'en-US', currency: 'USD', timezone: 'America/New_York' } as any;
      mockI18nService.upsert.mockResolvedValue(dto);

      const result = await controller.upsertLocale('t1', 'u1', dto);

      expect(mockI18nService.upsert).toHaveBeenCalledWith('t1', 'u1', dto);
      expect(result).toEqual({ success: true, message: 'Locale atualizado com sucesso', data: dto });
    });

    it('usuário sem franquia (Matriz) → 400, sem gravar', async () => {
      mockI18nService.upsert.mockClear();
      await expect(controller.upsertLocale(null as any, 'u1', {} as any)).rejects.toThrow(BadRequestException);
      expect(mockI18nService.upsert).not.toHaveBeenCalled();
    });
  });
});
