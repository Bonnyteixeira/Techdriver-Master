import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { SettingsService } from './settings.service';
import { Setting } from './entities/setting.entity';

// RN-QA-006: isolamento multi-tenant em configurações

const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
};

describe('SettingsService', () => {
  let service: SettingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: getRepositoryToken(Setting), useValue: mockRepo },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
  });

  describe('findAll', () => {
    it('retorna mapa key→value apenas do tenant solicitante (RN-QA-006)', async () => {
      mockRepo.find.mockResolvedValue([
        { key: 'cor_primaria', value: '#FF0000', tenantId: 'tenant-A' },
        { key: 'nome_app', value: 'AppA', tenantId: 'tenant-A' },
      ]);

      const result = await service.findAll('tenant-A');

      expect(result).toEqual({ cor_primaria: '#FF0000', nome_app: 'AppA' });
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: 'tenant-A' } });
    });

    it('retorna objeto vazio quando tenant não tem configurações', async () => {
      mockRepo.find.mockResolvedValue([]);
      const result = await service.findAll('tenant-novo');
      expect(result).toEqual({});
    });
  });

  describe('upsertMany', () => {
    it('atualiza configuração existente (update, não insert)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cfg-1', key: 'cor_primaria', value: '#000', tenantId: 'tenant-A' });
      mockRepo.find.mockResolvedValue([{ key: 'cor_primaria', value: '#FF0000', tenantId: 'tenant-A' }]);

      const result = await service.upsertMany('tenant-A', { cor_primaria: '#FF0000' });

      expect(mockRepo.update).toHaveBeenCalledWith('cfg-1', { value: '#FF0000' });
      expect(mockRepo.save).not.toHaveBeenCalled();
      expect(result.cor_primaria).toBe('#FF0000');
    });

    it('insere nova configuração quando chave não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const newSetting = { id: 'cfg-new', key: 'nova_key', value: 'valor', tenantId: 'tenant-A' };
      mockRepo.create.mockReturnValue(newSetting);
      mockRepo.save.mockResolvedValue(newSetting);
      mockRepo.find.mockResolvedValue([newSetting]);

      const result = await service.upsertMany('tenant-A', { nova_key: 'valor' });

      expect(mockRepo.save).toHaveBeenCalled();
      expect(result.nova_key).toBe('valor');
    });

    it('tenant-A não sobrescreve configurações de tenant-B (RN-QA-006)', async () => {
      // findOne retorna null → insert, mas com tenantId correto
      mockRepo.findOne.mockResolvedValue(null);
      let savedTenantId: string | null = null;
      mockRepo.create.mockImplementation((data: any) => { savedTenantId = data.tenantId; return data; });
      mockRepo.save.mockImplementation((data: any) => Promise.resolve({ id: 'cfg-x', ...data }));
      mockRepo.find.mockResolvedValue([]);

      await service.upsertMany('tenant-A', { chave: 'valor' });

      expect(savedTenantId).toBe('tenant-A');
    });
  });
});
