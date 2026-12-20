import { BadRequestException } from '@nestjs/common';
import { ConfigHistorico, consultarHistorico, dataDaQuery, descreverAcao } from './historico-atividades';

type G = 'CADASTRO' | 'STATUS' | 'ACESSOS' | 'OUTROS';
const CFG: ConfigHistorico<G> = {
  tabela: 'motoristas',
  recursos: ['motorista', 'motoristas'],
  catalogo: {
    CADASTRO: { rotulo: 'Cadastro pelo painel', grupo: 'CADASTRO' },
    DRIVER_APPROVED: { rotulo: 'Cadastro aprovado', grupo: 'STATUS' },
    BLOQUEIO: { rotulo: 'Bloqueio', grupo: 'STATUS' },
    VISUALIZACAO_DOCUMENTO: { rotulo: 'Documento visualizado', grupo: 'ACESSOS' },
  },
  grupos: ['CADASTRO', 'STATUS', 'ACESSOS', 'OUTROS'],
  foraDoPadrao: ['ACESSOS'],
  complemento: (acao, meta) => (acao === 'BLOQUEIO' && meta.codigo ? `Código ${meta.codigo}` : null),
};

describe('consultarHistorico', () => {
  const query = jest.fn();
  const manager = { query } as any;

  const linha = (over: Record<string, unknown> = {}) => ({
    id: 'log-1', action: 'DRIVER_APPROVED', resource_id: 'alvo-1', tenant_id: 'tenant-1', user_id: 'admin-1',
    created_at: new Date('2026-01-01'), metadata: { descricao: 'João: PENDENTE → ATIVO' },
    alvo_nome: 'João Silva', alvo_foto: null, alvo_user_id: 'user-joao', alvo_excluido: false,
    tenant_nome: 'Franquia X', tenant_cidade: 'Catanduva', tenant_uf: 'SP', ator_nome: 'Ana', ator_papel: 'TENANT_ADMIN', ...over,
  });
  const responder = (linhas: unknown[], total: number, porAcao: Array<{ action: string; total: number }>) => {
    query.mockReset();
    query.mockResolvedValueOnce(linhas).mockResolvedValueOnce([{ total }]).mockResolvedValueOnce(porAcao);
  };

  it('pagina no SQL, dentro da janela padrão de 7 dias, travada no tenant e sem os grupos fora do padrão', async () => {
    responder([linha()], 31, [{ action: 'DRIVER_APPROVED', total: 30 }, { action: 'VISUALIZACAO_DOCUMENTO', total: 5 }, { action: 'ACAO_NOVA', total: 1 }]);

    const r = await consultarHistorico(manager, CFG, 'tenant-1', { page: 2, limit: 10 });

    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain(`log.resource IN ('motorista', 'motoristas')`);
    expect(sql).toContain('LEFT JOIN motoristas a');
    expect(sql).toContain('log.tenant_id = $3');
    expect(sql).toContain('log.action <> ALL($4::text[])');
    expect(params[3]).toEqual(['VISUALIZACAO_DOCUMENTO']);
    expect(params.slice(-2)).toEqual([10, 10]);
    expect((params[1] as Date).getTime() - (params[0] as Date).getTime()).toBe(7 * 86_400_000);
    expect(r.meta).toEqual(expect.objectContaining({ total: 31, page: 2, limit: 10, totalPages: 4 }));
    expect(r.resumo.porGrupo).toEqual({ CADASTRO: 0, STATUS: 30, ACESSOS: 5, OUTROS: 1 });
    expect(r.resumo.totalPadrao).toBe(31);
    expect(r.data[0]).toEqual(expect.objectContaining({
      alvoId: 'alvo-1', alvoNome: 'João Silva', alvoExcluido: false, rotulo: 'Cadastro aprovado', grupo: 'STATUS',
      cidade: 'Catanduva/SP', descricao: 'João: PENDENTE → ATIVO', ator: { tipo: 'PAINEL', nome: 'Ana', papel: 'TENANT_ADMIN' },
    }));
  });

  it('autor = o próprio cadastro quando o user do log é o dele; sem user = sistema; rede sem trava de tenant', async () => {
    responder([linha({ user_id: 'user-joao' }), linha({ id: 'log-2', user_id: null })], 2, []);
    const r = await consultarHistorico(manager, CFG, null, {});
    expect(r.data[0].ator.tipo).toBe('PROPRIO');
    expect(r.data[1].ator.tipo).toBe('SISTEMA');

    // Cadastro já excluído (sem alvo_user_id), mas o autor é um usuário de app → titular.
    responder([linha({ alvo_user_id: null, alvo_nome: null, alvo_excluido: true, ator_papel: 'PASSENGER' })], 1, []);
    expect((await consultarHistorico(manager, CFG, null, {})).data[0].ator.tipo).toBe('PROPRIO');
    expect(query.mock.calls[0][0]).not.toContain('log.tenant_id = ');
  });

  it('descrição: metadata.descricao → complemento da config → rótulo; motivo e cadastro excluído', async () => {
    responder([
      linha({ action: 'BLOQUEIO', metadata: { codigo: 7, motivo: 'Fraude' }, alvo_excluido: true }),
      linha({ id: 'log-2', action: 'CADASTRO', metadata: null }),
    ], 2, []);
    const r = await consultarHistorico(manager, CFG, null, {});
    expect(r.data[0]).toEqual(expect.objectContaining({ descricao: 'Código 7', motivo: 'Fraude', alvoExcluido: true }));
    expect(r.data[1]).toEqual(expect.objectContaining({ descricao: 'Cadastro pelo painel', motivo: null }));
  });

  it('grupo filtra pelas ações do catálogo; OUTROS é o complemento; busca escapa curingas e respeita o tenant', async () => {
    responder([], 0, []);
    await consultarHistorico(manager, CFG, 'tenant-1', { grupo: 'STATUS', busca: '50%_off' });
    const [sql, params] = query.mock.calls[0];
    expect(sql).toContain('FROM motoristas b');
    expect(sql).toContain('b.tenant_id = $3');
    expect(params).toContain('%50\\%\\_off%');
    expect(params).toContainEqual(['DRIVER_APPROVED', 'BLOQUEIO']);

    responder([], 0, []);
    await consultarHistorico(manager, CFG, 'tenant-1', { grupo: 'OUTROS' });
    expect(query.mock.calls[0][0]).toContain('log.action <> ALL(');
  });

  it('todo o período (app) só com alvo, e inclui os grupos fora do padrão quando pedido', async () => {
    responder([], 0, []);
    await consultarHistorico(manager, CFG, 't', { alvoId: 'a1', todoPeriodo: true, incluirForaDoPadrao: true, de: new Date('2000-01-01') });
    const sql = query.mock.calls[0][0];
    expect(sql).toContain('$1::timestamptz IS NOT NULL');
    expect(sql).not.toContain('log.action <> ALL(');
  });

  it('recusa período invertido, maior que 366 dias e grupo desconhecido; limita a página a 100', async () => {
    await expect(consultarHistorico(manager, CFG, null, { de: new Date('2026-02-01'), ate: new Date('2026-01-01') })).rejects.toThrow(BadRequestException);
    await expect(consultarHistorico(manager, CFG, null, { de: new Date('2024-01-01'), ate: new Date('2026-01-01') })).rejects.toThrow(BadRequestException);
    await expect(consultarHistorico(manager, CFG, null, { grupo: 'XPTO' as G })).rejects.toThrow(BadRequestException);
    responder([], 0, []);
    expect((await consultarHistorico(manager, CFG, null, { limit: 5000 })).meta.limit).toBe(100);
  });

  it('ação fora do catálogo vira "Outros" com nome humanizado; data inválida na query = 400', () => {
    expect(descreverAcao(CFG, 'ACAO_NOVA_X')).toEqual({ rotulo: 'Acao nova x', grupo: 'OUTROS' });
    expect(dataDaQuery(undefined)).toBeUndefined();
    expect(() => dataDaQuery('xpto')).toThrow(BadRequestException);
  });
});
