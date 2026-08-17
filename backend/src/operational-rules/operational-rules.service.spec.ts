import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { OperationalRulesService } from './operational-rules.service';
import { OperationalRule, ModeloOperacao, ModoSaque } from './entities/operational-rule.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), update: jest.fn(), delete: jest.fn() };
const mockMotoristasRepo = { findOne: jest.fn() };

describe('OperationalRulesService', () => {
  let service: OperationalRulesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OperationalRulesService,
        { provide: getRepositoryToken(OperationalRule), useValue: mockRepo },
        { provide: getRepositoryToken(Motorista), useValue: mockMotoristasRepo },
      ],
    }).compile();

    service = module.get(OperationalRulesService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v) => v);
  });

  describe('resolve (cascata)', () => {
    it('usa a regra padrão de fábrica quando nada foi configurado', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.percentualMotorista).toBe(80);
      expect(result.modoSaque).toBe(ModoSaque.MANUAL);
    });

    it('prioriza a regra mais específica (tenant+categoria+cidade) sobre o default global', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'regra-especifica', percentualMotorista: 70 });
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-especifica');
      expect(mockRepo.findOne).toHaveBeenCalledTimes(1);
    });

    it('cai pra regra do tenant quando não há regra específica de categoria+cidade', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null) // tenant+categoria+cidade
        .mockResolvedValueOnce(null) // tenant+categoria
        .mockResolvedValueOnce(null) // tenant+cidade
        .mockResolvedValueOnce({ id: 'regra-tenant', percentualMotorista: 75 }); // tenant só
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-tenant');
    });

    it('cai pra regra global da Matriz quando o tenant não tem nada configurado', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValueOnce(null)
        .mockResolvedValueOnce({ id: 'regra-global', percentualMotorista: 82 });
      const result = await service.resolve('tenant-1', 'SUV', 'São Paulo');
      expect(result.id).toBe('regra-global');
    });
  });

  describe('upsert', () => {
    it('cria uma regra nova validando que os percentuais somam 100%', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.save.mockResolvedValue({ id: 'regra-1' });

      await service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5, modeloOperacao: ModeloOperacao.PERCENTUAL });

      expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 }));
    });

    it('rejeita quando os percentuais não somam 100%', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.upsert('tenant-1', { percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 10 })).rejects.toThrow(BadRequestException);
      expect(mockRepo.save).not.toHaveBeenCalled();
    });

    it('atualiza a regra existente do mesmo escopo em vez de duplicar', async () => {
      mockRepo.findOne
        .mockResolvedValueOnce({ id: 'regra-1', percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5 })
        .mockResolvedValueOnce({ id: 'regra-1', percentualMotorista: 70, percentualFranquia: 25, percentualMatriz: 5 });

      const result = await service.upsert('tenant-1', { percentualMotorista: 70, percentualFranquia: 25, percentualMatriz: 5 });

      expect(mockRepo.update).toHaveBeenCalledWith('regra-1', expect.objectContaining({ percentualMotorista: 70 }));
      expect(result.id).toBe('regra-1');
    });
  });

  describe('remove', () => {
    it('lança NotFoundException pra regra inexistente', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('x')).rejects.toThrow(NotFoundException);
    });
  });

  describe('resolveComoMotorista', () => {
    it('resolve a regra do tenant do motorista logado (sem categoria/cidade)', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue({ id: 'motorista-1', userId: 'user-1', tenantId: 'tenant-1' });
      mockRepo.findOne.mockResolvedValueOnce({ id: 'regra-tenant', percentualMotorista: 78 });

      const result = await service.resolveComoMotorista('user-1');

      expect(result.id).toBe('regra-tenant');
      expect(mockRepo.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1' }) }),
      );
    });

    it('lança ForbiddenException quando o usuário logado não é motorista', async () => {
      mockMotoristasRepo.findOne.mockResolvedValue(null);
      await expect(service.resolveComoMotorista('user-1')).rejects.toThrow(ForbiddenException);
    });
  });
});
