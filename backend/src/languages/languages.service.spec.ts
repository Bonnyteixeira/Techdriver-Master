import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { LanguagesService } from './languages.service';
import { AppLanguage } from './entities/app-language.entity';

const mockManagerUpdate = jest.fn();
const mockManagerQuery = jest.fn();
const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  save: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  manager: {
    // update()/padrao roda dentro de uma transação (ver
    // LanguagesService.applyDefaultChangeAtomic) — o mock executa o callback
    // com um "mgr" cujo query()/update() são os mesmos mocks, pra poder
    // asserir o advisory lock e as 2 chamadas (zera outros + seta este).
    transaction: jest.fn((cb: any) => cb({ query: mockManagerQuery, update: mockManagerUpdate })),
  },
};

describe('LanguagesService', () => {
  let service: LanguagesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [LanguagesService, { provide: getRepositoryToken(AppLanguage), useValue: mockRepo }],
    }).compile();

    service = module.get<LanguagesService>(LanguagesService);
    jest.clearAllMocks();
    mockRepo.manager.transaction.mockImplementation((cb: any) => cb({ query: mockManagerQuery, update: mockManagerUpdate }));
  });

  describe('listAll', () => {
    it('lista todos os idiomas ordenados', async () => {
      mockRepo.find.mockResolvedValue([{ id: '1' }]);
      const result = await service.listAll();
      expect(mockRepo.find).toHaveBeenCalledWith({ order: { ordem: 'ASC' } });
      expect(result).toEqual([{ id: '1' }]);
    });
  });

  describe('listActive', () => {
    it('lista só idiomas ativos', async () => {
      mockRepo.find.mockResolvedValue([{ id: '1', ativo: true }]);
      await service.listActive();
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { ativo: true }, order: { ordem: 'ASC' } });
    });
  });

  describe('getDefault', () => {
    it('devolve o idioma marcado como padrão quando existe', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: '1', padrao: true });
      const result = await service.getDefault();
      expect(result).toEqual({ id: '1', padrao: true });
    });

    it('cai pro primeiro ativo quando nenhum é padrão', async () => {
      mockRepo.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: '2', ativo: true });
      const result = await service.getDefault();
      expect(result).toEqual({ id: '2', ativo: true });
    });
  });

  describe('create', () => {
    it('cria o idioma já ativo', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockImplementation((v: any) => Promise.resolve({ id: '1', ...v }));

      const result = await service.create({ codigo: 'fr-FR', nome: 'Français', bandeira: '🇫🇷' } as any);

      expect(mockRepo.create).toHaveBeenCalledWith(expect.objectContaining({ codigo: 'fr-FR', ativo: true }));
      expect(result.ativo).toBe(true);
    });

    it('rejeita código duplicado', async () => {
      mockRepo.findOne.mockResolvedValue({ id: '1', codigo: 'fr-FR' });
      await expect(service.create({ codigo: 'fr-FR', nome: 'Français', bandeira: '🇫🇷' } as any)).rejects.toThrow(BadRequestException);
    });

    // Achado real de concorrência: 2 cadastros do MESMO código passam os dois
    // pela checagem findOne() (ainda null pros dois) antes de qualquer um
    // salvar — sem este catch, quem perde a corrida do INSERT recebia um 500
    // genérico em vez do mesmo 400 de negócio que o outro caminho já dá.
    it('concorrência: 23505 no insert vira o mesmo 400 de código duplicado, não um 500', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((v: any) => v);
      mockRepo.save.mockRejectedValue(Object.assign(new Error('duplicate key'), { code: '23505' }));

      await expect(service.create({ codigo: 'fr-FR', nome: 'Français', bandeira: '🇫🇷' } as any)).rejects.toThrow(BadRequestException);
    });
  });

  describe('update', () => {
    it('lança NotFoundException se o idioma não existir', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.update('x', { nome: 'Novo' })).rejects.toThrow(NotFoundException);
    });

    it('desmarca o padrão anterior antes de aplicar um novo padrão, numa transação serializada', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: '1' }).mockResolvedValueOnce({ id: '1', padrao: true });
      await service.update('1', { padrao: true });
      expect(mockRepo.manager.transaction).toHaveBeenCalledTimes(1);
      // Achado real de concorrência (Auditoria Enterprise Platinum):
      // reproduzido ao vivo — 2 PATCH concorrentes marcando idiomas
      // DIFERENTES como padrão terminavam com AMBOS padrao=true. O advisory
      // lock precisa ser adquirido ANTES das 2 escritas, dentro da mesma
      // transação, pra serializar de verdade a troca de padrão (retry
      // otimista sozinho ainda esgotava tentativas sob rajada real de 8
      // requisições concorrentes — ver histórico do commit).
      expect(mockManagerQuery).toHaveBeenCalledWith("SELECT pg_advisory_xact_lock(hashtext('app_languages_default')::bigint)");
      expect(mockManagerUpdate).toHaveBeenCalledWith(AppLanguage, { padrao: true }, { padrao: false });
      expect(mockManagerUpdate).toHaveBeenCalledWith(AppLanguage, '1', { padrao: true });
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('não mexe no padrão quando o payload não pede padrão=true (fora da transação)', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: '1' }).mockResolvedValueOnce({ id: '1', nome: 'Editado' });
      await service.update('1', { nome: 'Editado' });
      expect(mockRepo.manager.transaction).not.toHaveBeenCalled();
      expect(mockRepo.update).toHaveBeenCalledTimes(1);
      expect(mockRepo.update).toHaveBeenCalledWith('1', { nome: 'Editado' });
    });

    it('concorrência: propaga o erro se a transação falhar (não mascara falhas reais de banco)', async () => {
      mockRepo.findOne.mockResolvedValueOnce({ id: '1' });
      mockRepo.manager.transaction.mockImplementation(() => {
        throw Object.assign(new Error('connection terminated'), { code: '57P01' });
      });

      await expect(service.update('1', { padrao: true })).rejects.toThrow('connection terminated');
      expect(mockRepo.manager.transaction).toHaveBeenCalledTimes(1);
    });
  });

  describe('remove', () => {
    it('lança NotFoundException se o idioma não existir', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      await expect(service.remove('x')).rejects.toThrow(NotFoundException);
    });

    it('bloqueia a remoção do idioma padrão', async () => {
      mockRepo.findOne.mockResolvedValue({ id: '1', padrao: true });
      await expect(service.remove('1')).rejects.toThrow(BadRequestException);
      expect(mockRepo.delete).not.toHaveBeenCalled();
    });

    it('remove normalmente um idioma que não é o padrão', async () => {
      mockRepo.findOne.mockResolvedValue({ id: '1', padrao: false });
      await service.remove('1');
      expect(mockRepo.delete).toHaveBeenCalledWith('1');
    });
  });
});
