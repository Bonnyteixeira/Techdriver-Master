import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { In, IsNull } from 'typeorm';
import { SettingsService } from './settings.service';
import { Setting } from './entities/setting.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { IntegrationsService } from '../integrations/integrations.service';

// RN-QA-006: isolamento multi-tenant em configurações
// Global (tenant_id NULL) = configuração da plataforma, definida por MASTER/SUPER admin
// (que não têm tenant próprio); uma franquia pode sobrepor com seu próprio valor.

// mutateJsonList (create/testar/remove de IA) roda dentro de uma transação —
// o mock executa o callback com um "mgr" cujo query()/getRepository() são
// controláveis por teste, pra poder asserir o advisory lock e a
// leitura+mutação+escrita atômica (ver LanguagesService pro mesmo padrão).
const mockMgrRepo = { findOne: jest.fn(), update: jest.fn(), save: jest.fn(), create: jest.fn() };
const mockMgrQuery = jest.fn();
const mockRepo = {
  find: jest.fn(),
  findOne: jest.fn(),
  update: jest.fn(),
  save: jest.fn(),
  create: jest.fn(),
  manager: {
    transaction: jest.fn((cb: any) => cb({ query: mockMgrQuery, getRepository: () => mockMgrRepo })),
  },
};

const mockAuditLogsService = { log: jest.fn() };
const mockIntegrationsService = { testAI: jest.fn() };

describe('SettingsService', () => {
  let service: SettingsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SettingsService,
        { provide: getRepositoryToken(Setting), useValue: mockRepo },
        { provide: AuditLogsService, useValue: mockAuditLogsService },
        { provide: IntegrationsService, useValue: mockIntegrationsService },
      ],
    }).compile();

    service = module.get<SettingsService>(SettingsService);
    jest.clearAllMocks();
    mockRepo.update.mockResolvedValue({ affected: 1 });
    mockRepo.find.mockResolvedValue([]); // sem globais por padrão, exceto quando o teste sobrescreve
    mockRepo.manager.transaction.mockImplementation((cb: any) => cb({ query: mockMgrQuery, getRepository: () => mockMgrRepo }));
    mockMgrRepo.findOne.mockReset();
    mockMgrRepo.update.mockReset();
    mockMgrRepo.save.mockReset();
    mockMgrRepo.create.mockImplementation((v: any) => v);
  });

  // Achado real (auditoria RLS Fase C, 2026-09-30): GET/PUT /settings entregavam
  // a franquia a chave privada Firebase da Matriz (FCM_PRIVATE_KEY) — a mescla
  // global+tenant ia crua na resposta HTTP.
  describe('findAllParaResposta', () => {
    const globais = [
      { key: 'GOOGLE_MAPS_API_KEY', value: 'AIza-global', tenantId: null },
      { key: 'FCM_PRIVATE_KEY', value: '-----BEGIN PRIVATE KEY-----', tenantId: null },
      { key: 'FCM_CLIENT_EMAIL', value: 'firebase-adminsdk@x', tenantId: null },
      { key: 'GATEWAY_LAST_WEBHOOK_ASAAS', value: '2026-08-22', tenantId: null },
      { key: 'CONTROLADORIA_MOEDA', value: 'BRL', tenantId: null },
    ];
    beforeEach(() => {
      mockRepo.find.mockImplementation(({ where }: any) =>
        Promise.resolve(where.tenantId === 'tenant-A' ? [{ key: 'FCM_PROJECT_ID', value: 'proj-da-franquia', tenantId: 'tenant-A' }]
          : where.tenantId && typeof where.tenantId === 'object' ? globais : []));
    });

    it('franquia recebe as próprias chaves + só as globais herdáveis — nunca FCM_* nem marcadores internos da Matriz', async () => {
      const r = await service.findAllParaResposta('tenant-A', 'TENANT_ADMIN');
      expect(r).toEqual({ GOOGLE_MAPS_API_KEY: 'AIza-global', CONTROLADORIA_MOEDA: 'BRL', FCM_PROJECT_ID: 'proj-da-franquia' });
      expect(JSON.stringify(r)).not.toContain('PRIVATE KEY');
    });

    it('Matriz (MASTER_ADMIN) continua vendo o conjunto global completo', async () => {
      const r = await service.findAllParaResposta(null, 'MASTER_ADMIN');
      expect(r.FCM_PRIVATE_KEY).toBe('-----BEGIN PRIVATE KEY-----');
    });
  });

  describe('findAll', () => {
    it('retorna mapa key→value apenas do tenant solicitante quando não há configuração global (RN-QA-006)', async () => {
      mockRepo.find.mockImplementation(({ where }: any) =>
        where.tenantId === 'tenant-A'
          ? Promise.resolve([
              { key: 'cor_primaria', value: '#FF0000', tenantId: 'tenant-A' },
              { key: 'nome_app', value: 'AppA', tenantId: 'tenant-A' },
            ])
          : Promise.resolve([]),
      );

      const result = await service.findAll('tenant-A');

      expect(result).toEqual({ cor_primaria: '#FF0000', nome_app: 'AppA' });
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: IsNull() } });
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: 'tenant-A' } });
    });

    it('retorna objeto vazio quando tenant e a plataforma não têm configurações', async () => {
      const result = await service.findAll('tenant-novo');
      expect(result).toEqual({});
    });

    it('sem tenantId (MASTER/SUPER admin) retorna só as configurações globais', async () => {
      mockRepo.find.mockResolvedValue([{ key: 'GOOGLE_MAPS_API_KEY', value: 'AIza-global', tenantId: null }]);

      const result = await service.findAll(null);

      expect(result).toEqual({ GOOGLE_MAPS_API_KEY: 'AIza-global' });
      expect(mockRepo.find).toHaveBeenCalledTimes(1); // não busca por tenant quando não há tenantId
    });

    it('franquia sobrepõe a chave global com seu próprio valor', async () => {
      mockRepo.find.mockImplementation(({ where }: any) =>
        where.tenantId === 'tenant-A'
          ? Promise.resolve([{ key: 'GOOGLE_MAPS_API_KEY', value: 'AIza-franquia', tenantId: 'tenant-A' }])
          : Promise.resolve([{ key: 'GOOGLE_MAPS_API_KEY', value: 'AIza-global', tenantId: null }]),
      );

      const result = await service.findAll('tenant-A');

      expect(result.GOOGLE_MAPS_API_KEY).toBe('AIza-franquia');
    });
  });

  // Achado real de segurança (Auditoria Identity/Access/Governance, 2026-09):
  // GET /settings mesclava PLATFORM_AI_INTEGRATIONS (credenciais reais de IA
  // cadastradas pela Matriz como default de plataforma) em texto puro na
  // resposta de qualquer papel autorizado a chamar o controller — inclusive
  // TENANT_ADMIN, um papel de franquia, não de Matriz. sanitizeForRole é o
  // filtro que passou a ficar entre findAll() e a resposta HTTP.
  describe('sanitizeForRole', () => {
    const listaComSegredo = JSON.stringify([
      { id: 'ia-1', nome: 'OpenAI Prod', fornecedor: 'OpenAI', apiKey: 'sk-abcdefgh1234', modelo: 'gpt-4o', status: 'ATIVO', ultimoTeste: null, criadoEm: '2026-01-01' },
    ]);

    it('MASTER_ADMIN/SUPER_ADMIN (Matriz) veem a apiKey em claro — precisam pra gerenciar a integração', () => {
      const data = { PLATFORM_AI_INTEGRATIONS: listaComSegredo };
      expect(service.sanitizeForRole(data, 'MASTER_ADMIN')).toEqual(data);
      expect(service.sanitizeForRole(data, 'SUPER_ADMIN')).toEqual(data);
    });

    it('TENANT_ADMIN (franquia) recebe a apiKey mascarada, só com os últimos 4 caracteres visíveis', () => {
      const resultado = service.sanitizeForRole({ PLATFORM_AI_INTEGRATIONS: listaComSegredo }, 'TENANT_ADMIN');
      const lista = JSON.parse(resultado.PLATFORM_AI_INTEGRATIONS);
      expect(lista[0].apiKey).not.toContain('sk-abcdefgh1234');
      expect(lista[0].apiKey.endsWith('1234')).toBe(true);
      expect(lista[0].apiKey).toHaveLength('sk-abcdefgh1234'.length);
      expect(lista[0].apiKey.slice(0, -4)).toBe('•'.repeat('sk-abcdefgh1234'.length - 4));
      // Nenhum outro campo da integração muda — só o segredo.
      expect(lista[0].fornecedor).toBe('OpenAI');
      expect(lista[0].nome).toBe('OpenAI Prod');
    });

    it('sem role (nunca deveria acontecer atrás do JwtAuthGuard, mas fail-safe) também mascara', () => {
      const resultado = service.sanitizeForRole({ PLATFORM_AI_INTEGRATIONS: listaComSegredo }, undefined);
      expect(JSON.parse(resultado.PLATFORM_AI_INTEGRATIONS)[0].apiKey).not.toContain('sk-abcdefgh1234');
    });

    it('não mexe em outras chaves (ex.: GOOGLE_MAPS_API_KEY continua visível pra qualquer papel, por design)', () => {
      const data = { GOOGLE_MAPS_API_KEY: 'AIzaXXX', PLATFORM_AI_INTEGRATIONS: listaComSegredo };
      const resultado = service.sanitizeForRole(data, 'TENANT_ADMIN');
      expect(resultado.GOOGLE_MAPS_API_KEY).toBe('AIzaXXX');
    });

    it('sem PLATFORM_AI_INTEGRATIONS no payload, devolve os dados como vieram', () => {
      const data = { GOOGLE_MAPS_API_KEY: 'AIzaXXX' };
      expect(service.sanitizeForRole(data, 'TENANT_ADMIN')).toEqual(data);
    });

    it('valor inesperado (não é a lista de IntegracaoIA) não quebra — devolve como veio', () => {
      const data = { PLATFORM_AI_INTEGRATIONS: 'não é json válido' };
      expect(service.sanitizeForRole(data, 'TENANT_ADMIN')).toEqual(data);
    });
  });

  describe('upsertMany', () => {
    it('atualiza configuração existente (update, não insert)', async () => {
      mockRepo.find.mockResolvedValue([{ id: 'cfg-1', key: 'cor_primaria', value: '#000', tenantId: 'tenant-A' }]);

      const result = await service.upsertMany('tenant-A', { cor_primaria: '#FF0000' });

      expect(mockRepo.update).toHaveBeenCalledWith('cfg-1', { value: '#FF0000' });
      expect(mockRepo.save).not.toHaveBeenCalled();
      void result;
    });

    it('insere nova configuração quando chave não existe', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const newSetting = { id: 'cfg-new', key: 'nova_key', value: 'valor', tenantId: 'tenant-A' };
      mockRepo.create.mockReturnValue(newSetting);
      mockRepo.save.mockResolvedValue(newSetting);

      await service.upsertMany('tenant-A', { nova_key: 'valor' });

      expect(mockRepo.save).toHaveBeenCalled();
      expect(mockRepo.create).toHaveBeenCalledWith({ tenantId: 'tenant-A', key: 'nova_key', value: 'valor' });
    });

    // Achado real de concorrência (Auditoria Enterprise Platinum): reproduzido
    // ao vivo com N requisições simultâneas gravando a MESMA chave nova — o
    // SELECT em lote é check-then-act, então todas concluem que a chave não
    // existe e disputam o INSERT. Antes deste fix, quem perdia a corrida
    // recebia um 500 genérico em vez de ter a própria escrita aplicada.
    it('concorrência: 23505 no insert vira UPDATE sobre a linha vencedora, nunca propaga 500', async () => {
      // find() (checagem em lote) já default pra [] no beforeEach — ninguém
      // existe ainda quando o loop começa. findOne() só é chamado dentro do
      // catch, reconsultando a linha que a OUTRA requisição concorrente
      // acabou de inserir.
      mockRepo.findOne.mockResolvedValueOnce({ id: 'cfg-vencedora', key: 'nova_key', value: 'outro-request-ganhou', tenantId: 'tenant-A' });
      mockRepo.create.mockReturnValue({ tenantId: 'tenant-A', key: 'nova_key', value: 'meu-valor' });
      mockRepo.save.mockRejectedValueOnce(Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' }));

      await expect(service.upsertMany('tenant-A', { nova_key: 'meu-valor' })).resolves.toBeDefined();

      expect(mockRepo.update).toHaveBeenCalledWith('cfg-vencedora', { value: 'meu-valor' });
    });

    it('concorrência: propaga o erro se não for 23505 (não mascara falhas reais de banco)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockReturnValue({ tenantId: 'tenant-A', key: 'nova_key', value: 'valor' });
      mockRepo.save.mockRejectedValueOnce(Object.assign(new Error('connection terminated'), { code: '57P01' }));

      await expect(service.upsertMany('tenant-A', { nova_key: 'valor' })).rejects.toThrow('connection terminated');
    });

    it('tenant-A não sobrescreve configurações de tenant-B (RN-QA-006)', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      let savedTenantId: string | null = null;
      mockRepo.create.mockImplementation((data: any) => { savedTenantId = data.tenantId; return data; });
      mockRepo.save.mockImplementation((data: any) => Promise.resolve({ id: 'cfg-x', ...data }));

      await service.upsertMany('tenant-A', { chave: 'valor' });

      expect(savedTenantId).toBe('tenant-A');
    });

    it('MASTER/SUPER admin (sem tenantId) salva como configuração global (tenant_id NULL) — regressão do bug de save silencioso', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      const saved = { id: 'cfg-global', key: 'GOOGLE_MAPS_API_KEY', value: 'AIzaXXX', tenantId: null };
      mockRepo.create.mockReturnValue(saved);
      mockRepo.save.mockResolvedValue(saved);

      await service.upsertMany(null, { GOOGLE_MAPS_API_KEY: 'AIzaXXX' }, 'user-1', 'MASTER_ADMIN');

      expect(mockRepo.create).toHaveBeenCalledWith({ tenantId: null, key: 'GOOGLE_MAPS_API_KEY', value: 'AIzaXXX' });
      expect(mockRepo.find).toHaveBeenCalledWith({ where: { tenantId: IsNull(), key: In(['GOOGLE_MAPS_API_KEY']) } });
    });

    it('SUPER_ADMIN (sem tenantId) também pode salvar configuração global', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((data: any) => data);
      mockRepo.save.mockImplementation((data: any) => Promise.resolve({ id: 'cfg-x', ...data }));

      await expect(service.upsertMany(null, { GOOGLE_MAPS_API_KEY: 'AIzaXXX' }, 'user-1', 'SUPER_ADMIN')).resolves.toBeDefined();
    });

    it('RN-SEC: rejeita gravação global (tenant_id NULL) de papel que não é MASTER_ADMIN/SUPER_ADMIN', async () => {
      await expect(service.upsertMany(null, { GOOGLE_MAPS_API_KEY: 'AIzaXXX' }, 'user-1', 'FINANCIAL_ADMIN')).rejects.toThrow(
        'Apenas MASTER_ADMIN ou SUPER_ADMIN podem alterar configurações globais da plataforma.',
      );
      expect(mockRepo.save).not.toHaveBeenCalled();
      expect(mockRepo.update).not.toHaveBeenCalled();
    });

    it('RN-SEC: rejeita gravação global quando nenhum papel é informado', async () => {
      await expect(service.upsertMany(null, { GOOGLE_MAPS_API_KEY: 'AIzaXXX' })).rejects.toThrow(
        'Apenas MASTER_ADMIN ou SUPER_ADMIN podem alterar configurações globais da plataforma.',
      );
    });

    it('RN-SEC: não exige papel específico para gravação escopada a um tenant real', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((data: any) => data);
      mockRepo.save.mockImplementation((data: any) => Promise.resolve({ id: 'cfg-x', ...data }));

      await expect(service.upsertMany('tenant-A', { chave: 'valor' })).resolves.toBeDefined();
    });

    it('registra auditoria por chave alterada, com o nome da chave mas nunca o valor (segredo)', async () => {
      mockRepo.findOne.mockResolvedValue({ id: 'cfg-1', key: 'ASAAS_API_KEY', value: 'old', tenantId: 'tenant-A' });

      await service.upsertMany('tenant-A', { ASAAS_API_KEY: 'super-secret-key' }, 'user-1');

      expect(mockAuditLogsService.log).toHaveBeenCalledWith({
        tenantId: 'tenant-A',
        userId: 'user-1',
        action: 'SETTINGS_ATUALIZACAO',
        resource: 'settings',
        resourceId: 'ASAAS_API_KEY',
      });
      const loggedCall = mockAuditLogsService.log.mock.calls[0][0];
      expect(JSON.stringify(loggedCall)).not.toContain('super-secret-key');
    });

    it('grava um log de auditoria por chave quando múltiplas chaves são atualizadas de uma vez', async () => {
      mockRepo.findOne.mockResolvedValue(null);
      mockRepo.create.mockImplementation((data: any) => data);
      mockRepo.save.mockImplementation((data: any) => Promise.resolve({ id: 'cfg-x', ...data }));

      await service.upsertMany('tenant-A', { chave1: 'v1', chave2: 'v2' }, 'user-1');

      expect(mockAuditLogsService.log).toHaveBeenCalledTimes(2);
    });
  });

  // Achado real de concorrência (Auditoria Enterprise Platinum — Inteligência
  // Artificial): create/testar/remove eram um read-modify-write feito PELO
  // FRONTEND (GET+PUT da lista inteira) — 2 cadastros concorrentes podiam
  // apagar um ao outro silenciosamente. Reproduzido ao vivo antes do fix.
  describe('IA — mutateJsonList (create/testar/remove atômicos)', () => {
    it('createIaIntegration: adquire o advisory lock, lê a lista atual e grava com o novo item anexado', async () => {
      mockMgrRepo.findOne.mockResolvedValue({ id: 'row-1', value: JSON.stringify([{ id: 'existente' }]) });

      const criada = await service.createIaIntegration(null, { nome: 'OpenAI Prod', fornecedor: 'OpenAI', apiKey: 'sk-x', modelo: 'gpt-4o' }, 'u1', 'MASTER_ADMIN');

      expect(mockMgrQuery).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['GLOBAL:PLATFORM_AI_INTEGRATIONS']);
      expect(criada).toMatchObject({ nome: 'OpenAI Prod', fornecedor: 'OpenAI', status: 'INATIVO', ultimoTeste: null });
      expect(criada.id).toBeTruthy();
      const salvo = JSON.parse((mockMgrRepo.update.mock.calls[0][1] as any).value);
      expect(salvo).toHaveLength(2);
      expect(salvo[0]).toEqual({ id: 'existente' });
      expect(salvo[1].nome).toBe('OpenAI Prod');
    });

    it('createIaIntegration: cria a linha quando ainda não existe nenhuma (lista vazia)', async () => {
      mockMgrRepo.findOne.mockResolvedValue(null);

      await service.createIaIntegration('tenant-A', { nome: 'Anthropic', fornecedor: 'Anthropic', apiKey: 'sk-y', modelo: 'claude' }, 'u1', 'TENANT_ADMIN');

      expect(mockMgrRepo.save).toHaveBeenCalled();
      expect(mockMgrRepo.update).not.toHaveBeenCalled();
    });

    it('createIaIntegration: rejeita escopo global de papel que não é MASTER/SUPER admin', async () => {
      await expect(
        service.createIaIntegration(null, { nome: 'x', fornecedor: 'OpenAI', apiKey: 'k', modelo: 'm' }, 'u1', 'TENANT_ADMIN'),
      ).rejects.toThrow('Apenas MASTER_ADMIN ou SUPER_ADMIN');
      expect(mockMgrRepo.save).not.toHaveBeenCalled();
      expect(mockMgrRepo.update).not.toHaveBeenCalled();
    });

    it('testarIaIntegration: testa contra o provedor real e grava o resultado atomicamente', async () => {
      const lista = [{ id: 'ia-1', nome: 'X', fornecedor: 'OpenAI', apiKey: 'sk-x', modelo: 'gpt-4o', status: 'INATIVO', ultimoTeste: null, criadoEm: '2026-01-01' }];
      mockRepo.find.mockResolvedValue([{ key: 'PLATFORM_AI_INTEGRATIONS', value: JSON.stringify(lista) }]);
      mockMgrRepo.findOne.mockResolvedValue({ id: 'row-1', value: JSON.stringify(lista) });
      mockIntegrationsService.testAI.mockResolvedValue({ valid: true, message: 'ok' });

      const resultado = await service.testarIaIntegration(null, 'ia-1', 'u1', 'MASTER_ADMIN');

      expect(mockIntegrationsService.testAI).toHaveBeenCalledWith('OpenAI', 'sk-x');
      expect(resultado.status).toBe('ATIVO');
      expect(resultado.ultimoTeste).toBeTruthy();
      const salvo = JSON.parse((mockMgrRepo.update.mock.calls[0][1] as any).value);
      expect(salvo[0].status).toBe('ATIVO');
    });

    it('testarIaIntegration: lança NotFoundException se a integração não existir', async () => {
      mockRepo.find.mockResolvedValue([{ key: 'PLATFORM_AI_INTEGRATIONS', value: JSON.stringify([]) }]);
      await expect(service.testarIaIntegration(null, 'nao-existe', 'u1', 'MASTER_ADMIN')).rejects.toThrow('Integração de IA não encontrada');
      expect(mockIntegrationsService.testAI).not.toHaveBeenCalled();
    });

    it('removeIaIntegration: adquire o lock e grava a lista sem o item removido', async () => {
      const lista = [{ id: 'ia-1' }, { id: 'ia-2' }];
      mockMgrRepo.findOne.mockResolvedValue({ id: 'row-1', value: JSON.stringify(lista) });

      await service.removeIaIntegration(null, 'ia-1', 'u1', 'MASTER_ADMIN');

      expect(mockMgrQuery).toHaveBeenCalledWith('SELECT pg_advisory_xact_lock(hashtext($1)::bigint)', ['GLOBAL:PLATFORM_AI_INTEGRATIONS']);
      const salvo = JSON.parse((mockMgrRepo.update.mock.calls[0][1] as any).value);
      expect(salvo).toEqual([{ id: 'ia-2' }]);
    });
  });
});
