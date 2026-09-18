import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, ForbiddenException } from '@nestjs/common';
import { ComunicadosService } from './comunicados.service';
import { Comunicado, CategoriaComunicado } from './entities/comunicado.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UsersService } from '../users/users.service';

// P8 (hardening): "Comunicados oficiais" era uma tela de CRUD completa que
// aparentava produção real, mas só existia em localStorage — cada
// "publicação" só era visível a quem a criou, no próprio navegador.

const mockRepo = { find: jest.fn(), findOne: jest.fn(), create: jest.fn(), save: jest.fn(), delete: jest.fn() };
const mockAuditLogsService = { log: jest.fn() };
const mockUsersService = { findOne: jest.fn() };

describe('ComunicadosService (P8 — hardening)', () => {
  let service: ComunicadosService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComunicadosService,
        { provide: getRepositoryToken(Comunicado), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: UsersService, useValue: mockUsersService },
      ],
    }).compile();

    service = module.get(ComunicadosService);
    jest.clearAllMocks();
    mockRepo.create.mockImplementation((v: any) => v);
    mockUsersService.findOne.mockResolvedValue({ id: 'user-1', name: 'Ana Diretora' });
  });

  it('cria um comunicado real (persistido, não localStorage) com o nome real do autor', async () => {
    mockRepo.save.mockResolvedValue({ id: 'com-1', titulo: 'Nova política', autorNome: 'Ana Diretora' });

    const result = await service.create('tenant-A', { titulo: 'Nova política', categoria: CategoriaComunicado.OPERACOES, descricao: 'x' } as any, { sub: 'user-1', tenantId: 'tenant-A' });

    expect(mockRepo.save).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-A', autorId: 'user-1', autorNome: 'Ana Diretora' }));
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'COMUNICADO_PUBLICACAO' }));
    expect(result.id).toBe('com-1');
  });

  it('list() mescla comunicados de rede (tenantId nulo) com os do próprio tenant', async () => {
    mockRepo.find
      .mockResolvedValueOnce([{ id: 'rede-1', tenantId: null, dataPublicacao: new Date('2026-01-01') }])
      .mockResolvedValueOnce([{ id: 'proprio-1', tenantId: 'tenant-A', dataPublicacao: new Date('2026-02-01') }]);

    const result = await service.list('tenant-A');

    expect(result).toHaveLength(2);
    expect(result[0].id).toBe('proprio-1'); // mais recente primeiro
  });

  it('create() sem requester.sub: autor null, autorId "desconhecido", autorNome "Usuário"', async () => {
    mockRepo.save.mockImplementation(async (x: any) => ({ id: 'com-2', ...x }));
    const out = await service.create('tenant-A', { titulo: 'X', categoria: CategoriaComunicado.OPERACOES, descricao: 'y' } as any, {});
    expect(mockUsersService.findOne).not.toHaveBeenCalled();
    expect(out.autorId).toBe('desconhecido');
    expect(out.autorNome).toBe('Usuário');
  });

  it('create() com usersService.findOne falhando: segue com autorNome "Usuário" (catch → null)', async () => {
    mockUsersService.findOne.mockRejectedValue(new Error('timeout'));
    mockRepo.save.mockImplementation(async (x: any) => ({ id: 'com-3', ...x }));
    const out = await service.create('tenant-A', { titulo: 'X', categoria: CategoriaComunicado.OPERACOES, descricao: 'y' } as any, { sub: 'user-1' });
    expect(out.autorNome).toBe('Usuário');
  });

  it('create() com dataPublicacao explícita converte para Date; tenantId null audita sem tenant', async () => {
    mockRepo.save.mockImplementation(async (x: any) => ({ id: 'com-4', ...x }));
    const out = await service.create(null, { titulo: 'X', categoria: CategoriaComunicado.OPERACOES, descricao: 'y', dataPublicacao: '2026-01-15' } as any, { sub: 'user-1' });
    expect(out.dataPublicacao).toEqual(new Date('2026-01-15'));
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ tenantId: undefined }));
  });

  it('list() sem tenantId (Matriz) só retorna os comunicados de rede', async () => {
    mockRepo.find.mockResolvedValueOnce([{ id: 'rede-1', tenantId: null, dataPublicacao: new Date() }]);
    const result = await service.list(null);
    expect(result).toHaveLength(1);
    expect(mockRepo.find).toHaveBeenCalledTimes(1);
  });

  it('remove() — dono do tenant apaga o próprio comunicado e audita', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-1', tenantId: 'tenant-A' });
    await service.remove('com-1', { sub: 'user-1', role: 'TENANT_ADMIN', tenantId: 'tenant-A' });
    expect(mockRepo.delete).toHaveBeenCalledWith('com-1');
    expect(mockAuditLogsService.log).toHaveBeenCalledWith(expect.objectContaining({ action: 'COMUNICADO_EXCLUSAO' }));
  });

  // RBAC-03: papel de franquia não remove comunicado de outra operação nem de rede.
  it('remove() — 403 quando o comunicado é de outro tenant', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-b', tenantId: 'tenant-B' });
    await expect(service.remove('com-b', { sub: 'u', role: 'TENANT_ADMIN', tenantId: 'tenant-A' })).rejects.toThrow(ForbiddenException);
    expect(mockRepo.delete).not.toHaveBeenCalled();
  });

  it('remove() — 403 quando franquia tenta remover comunicado de rede (tenantId null)', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-rede', tenantId: null });
    await expect(service.remove('com-rede', { sub: 'u', role: 'MANAGER', tenantId: 'tenant-A' })).rejects.toThrow(ForbiddenException);
  });

  it('remove() — Matriz (MASTER_ADMIN) remove qualquer comunicado', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-rede', tenantId: null });
    await service.remove('com-rede', { sub: 'm', role: 'MASTER_ADMIN', tenantId: null });
    expect(mockRepo.delete).toHaveBeenCalledWith('com-rede');
  });

  it('remove() — requester sem role definido nunca é tratado como admin', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-b', tenantId: 'tenant-B' });
    await expect(service.remove('com-b', { sub: 'u', tenantId: 'tenant-A' })).rejects.toThrow(ForbiddenException);
  });

  it('remove() — tenantId undefined (requester) normaliza igual a null (comunicado de rede, mesma "operação")', async () => {
    mockRepo.findOne.mockResolvedValue({ id: 'com-rede' });
    await service.remove('com-rede', { sub: 'u', role: 'TENANT_ADMIN' });
    expect(mockRepo.delete).toHaveBeenCalledWith('com-rede');
  });

  it('lança NotFoundException ao remover comunicado inexistente', async () => {
    mockRepo.findOne.mockResolvedValue(null);
    await expect(service.remove('inexistente', { sub: 'user-1', role: 'MASTER_ADMIN' })).rejects.toThrow(NotFoundException);
  });
});
