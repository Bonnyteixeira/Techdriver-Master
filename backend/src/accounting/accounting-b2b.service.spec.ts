import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { AccountingB2BService } from './accounting-b2b.service';
import { Role } from '../roles/roles.enum';

// Foco unitário: regras de guarda / validação / idempotência do Portal Contábil
// B2B. Os caminhos transacionais (aceite de convite, versão de pacote sob lock)
// são cobertos pelos harnesses reais em scripts/audit/gate72/*.

function qb(result: any = null, count = 0) {
  const b: any = {};
  for (const m of ['select', 'addSelect', 'where', 'andWhere', 'orderBy', 'addOrderBy', 'innerJoin', 'leftJoin', 'skip', 'take', 'offset', 'limit', 'setLock', 'update', 'set']) b[m] = jest.fn(() => b);
  b.getOne = jest.fn(async () => (Array.isArray(result) ? result[0] ?? null : result));
  b.getMany = jest.fn(async () => (Array.isArray(result) ? result : []));
  b.getManyAndCount = jest.fn(async () => [Array.isArray(result) ? result : [], count]);
  b.getRawMany = jest.fn(async () => (Array.isArray(result) ? result : []));
  b.getCount = jest.fn(async () => count);
  b.execute = jest.fn(async () => ({ affected: 0 }));
  return b;
}
const repo = (over: any = {}) => ({
  findOne: jest.fn(), save: jest.fn(async (x) => ({ id: 'new-id', ...x })), create: jest.fn((x) => x),
  update: jest.fn(), createQueryBuilder: jest.fn(() => qb()), ...over,
});

describe('AccountingB2BService', () => {
  let svc: AccountingB2BService;
  let inviteRepo: any, requestRepo: any, packageRepo: any, exportRepo: any, firmRepo: any, firmTenantRepo: any, accUserRepo: any, grantRepo: any;
  let portal: any, controladoria: any, audit: any, dataSource: any;

  const franquiaUser = { sub: 'u-fr', role: Role.TENANT_ADMIN, tenantId: 'T-A' };
  const masterUser = { sub: 'u-m', role: Role.MASTER_ADMIN, tenantId: null };

  beforeEach(() => {
    inviteRepo = repo(); requestRepo = repo(); packageRepo = repo(); exportRepo = repo();
    firmRepo = repo(); firmTenantRepo = repo(); accUserRepo = repo(); grantRepo = repo();
    portal = { assertPortalAccess: jest.fn(async () => ({ accountingUserId: 'au-1', firmId: 'firm-1', tenantId: 'T-A', permissoes: {} })) };
    controladoria = {
      dreTenant: jest.fn(async () => ({ periodo: '2026-07', resultadoOperacional: 100, receitaBruta: 200, linhas: [{ conta: 'x', valor: 1, grupo: 'RECEITA' }] })),
      fluxoCaixa: jest.fn(async () => ({ saldoFinal: 5 })),
      indicadores: jest.fn(async () => ({ margem: 0.5 })),
    };
    audit = { log: jest.fn() };
    dataSource = { transaction: jest.fn(async (cb) => cb({ save: jest.fn(async (x) => x), create: jest.fn((_e, x) => x), findOne: jest.fn(), createQueryBuilder: jest.fn(() => qb()) })), query: jest.fn(async () => [{ status: 'ABERTO', name: 'Franquia X' }]) };
    const inviteNotifier = { sendInvite: jest.fn(async () => undefined) };
    const config = { get: jest.fn((_k: string, d?: string) => d ?? 'http://localhost:5173') };
    svc = new AccountingB2BService(inviteRepo, requestRepo, packageRepo, exportRepo, firmRepo, firmTenantRepo, accUserRepo, grantRepo, portal, controladoria, audit, dataSource, inviteNotifier as never, config as never);
  });

  describe('assertFranquia (via criarConvite)', () => {
    it('franquia só convida para o PRÓPRIO tenant', async () => {
      firmRepo.createQueryBuilder = jest.fn(() => qb(null));
      await expect(svc.criarConvite({ ...franquiaUser, tenantId: 'T-A' }, 'T-B', { cnpj: '11444777000161', emailConvidado: 'x@y.com' }))
        .rejects.toBeInstanceOf(ForbiddenException);
    });
    it('Matriz (MASTER) pode convidar para qualquer tenant', async () => {
      firmRepo.createQueryBuilder = jest.fn(() => qb(null));
      const r = await svc.criarConvite(masterUser, 'T-A', { cnpj: '11444777000161', emailConvidado: 'x@y.com' });
      expect(r.token).toEqual(expect.any(String));
      expect(r.tokenHash).toBeUndefined(); // o hash nunca vaza
    });
  });

  describe('criarConvite — validação e dedup', () => {
    it('rejeita CNPJ com != 14 dígitos', async () => {
      await expect(svc.criarConvite(franquiaUser, 'T-A', { cnpj: '123', emailConvidado: 'x@y.com' }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
    it('rejeita e-mail inválido', async () => {
      await expect(svc.criarConvite(franquiaUser, 'T-A', { cnpj: '11444777000161', emailConvidado: 'semarroba' }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
    it('rejeita quando já há relação ATIVA para o CNPJ nesta franquia', async () => {
      firmRepo.createQueryBuilder = jest.fn(() => qb({ id: 'firm-1' }));
      firmTenantRepo.findOne.mockResolvedValue({ id: 'rel-1', status: 'ATIVO' });
      await expect(svc.criarConvite(franquiaUser, 'T-A', { cnpj: '11.444.777/0001-61', emailConvidado: 'x@y.com' }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('criarExportacao — idempotência e validação de módulo', () => {
    it('módulo não suportado → 400', async () => {
      await expect(svc.criarExportacao(franquiaUser, 'T-A', { modulo: 'folha_secreta' }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
    it('mesma chave de idempotência → devolve o registro existente sem recriar', async () => {
      const existente = { id: 'exp-existente', status: 'DISPONIVEL' };
      exportRepo.findOne.mockResolvedValue(existente);
      const r = await svc.criarExportacao(franquiaUser, 'T-A', { modulo: 'dre', formato: 'CSV', filtros: { ano: 2026, mes: 7 } });
      expect(r).toBe(existente);
      expect(exportRepo.save).not.toHaveBeenCalled();
    });
    it('exige a permissão exportacoes.create (fail-closed)', async () => {
      portal.assertPortalAccess.mockRejectedValueOnce(new ForbiddenException());
      await expect(svc.criarExportacao(franquiaUser, 'T-A', { modulo: 'dre' })).rejects.toBeInstanceOf(ForbiddenException);
      expect(portal.assertPortalAccess).toHaveBeenCalledWith(franquiaUser, 'T-A', { modulo: 'exportacoes', acao: 'create' });
    });
  });

  describe('solicitações — sempre passam por assertPortalAccess', () => {
    it('criarSolicitacao exige solicitacoes.create', async () => {
      await svc.criarSolicitacao(franquiaUser, 'T-A', { assunto: 'abc', descricao: 'def' });
      expect(portal.assertPortalAccess).toHaveBeenCalledWith(franquiaUser, 'T-A', { modulo: 'solicitacoes', acao: 'create' });
    });
    it('responderSolicitacao (lado franquia) trava no próprio tenant', async () => {
      requestRepo.findOne.mockResolvedValue({ id: 'r1', tenantId: 'T-OUTRO', status: 'OPEN', historico: [] });
      await expect(svc.responderSolicitacao(franquiaUser, 'T-A', 'r1', { texto: 'x' }))
        .rejects.toBeInstanceOf(Error); // NotFound: tenant não bate
    });
  });

  describe('pacotes — hash determinístico e estável', () => {
    it('gerarPacote monta conteúdo dos serviços OFICIAIS e grava hash de 64 hex', async () => {
      dataSource.transaction = jest.fn(async (cb) => cb({
        createQueryBuilder: jest.fn(() => qb(null)),
        save: jest.fn(async (x: any) => ({ id: 'pkg-1', ...x })),
        create: jest.fn((_e: any, x: any) => x),
      }));
      const pkg: any = await svc.gerarPacote(franquiaUser, 'T-A', 2026, 7, 'competencia');
      expect(controladoria.dreTenant).toHaveBeenCalled();
      expect(pkg.conteudoHash).toMatch(/^[0-9a-f]{64}$/);
      expect(pkg.versao).toBe(1);
    });
  });
});
