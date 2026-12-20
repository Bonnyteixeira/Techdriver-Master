import { BadRequestException } from '@nestjs/common';
import { EntityManager } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  Histórico de Atividades (Painel → Motoristas / Passageiros) — motor único.
//  Fonte = audit log (append-only, hash-chain) da rede inteira, que cresce sem
//  parar (várias cidades × milhares de cadastros × todo evento auditado). Por
//  isso: janela de tempo obrigatória (padrão 7 dias, máx. 366), filtros e
//  paginação no SQL, e nome/foto/cidade/autor resolvidos só para as linhas da
//  página. Cada entidade entra com uma config (tabela, recursos auditados,
//  catálogo de eventos) e um par de índices parciais no audit_logs cujo
//  predicado é EXATAMENTE `resource IN (<recursos na mesma ordem>)`.
// ─────────────────────────────────────────────────────────────────────────────

export interface EventoCatalogo<G extends string> { rotulo: string; grupo: G }

export interface ConfigHistorico<G extends string> {
  /** Tabela do cadastro (constante do código, nunca entrada do usuário). */
  tabela: 'motoristas' | 'passageiros';
  /** Recursos do audit log — mesma ordem do predicado dos índices parciais. */
  recursos: readonly string[];
  catalogo: Record<string, EventoCatalogo<G>>;
  /** Todos os grupos, com 'OUTROS' (complemento do catálogo). */
  grupos: readonly G[];
  /** Grupos de alto volume que ficam fora do "Tudo" (só quando escolhidos). */
  foraDoPadrao: readonly G[];
  /** Complemento legível montado a partir do metadata (ex.: "Visa final 4242"). */
  complemento?: (acao: string, metadata: Record<string, unknown>) => string | null;
}

export interface FiltroHistorico<G extends string = string> {
  alvoId?: string;
  grupo?: G;
  busca?: string;
  de?: Date;
  ate?: Date;
  page?: number;
  limit?: number;
  /** Uso interno (app, sempre com alvoId): ignora a janela de tempo. */
  todoPeriodo?: boolean;
  /** Uso interno: inclui os grupos fora do padrão no "Tudo". */
  incluirForaDoPadrao?: boolean;
}

export type TipoAutor = 'PAINEL' | 'PROPRIO' | 'SISTEMA';

export interface ItemHistorico<G extends string = string> {
  id: string;
  data: Date;
  alvoId: string;
  alvoNome: string | null;
  alvoFoto: string | null;
  /** Cadastro excluído (soft delete) ou inexistente — a tela não cria link. */
  alvoExcluido: boolean;
  tenantId: string | null;
  cidade: string | null;
  tipo: string;
  rotulo: string;
  grupo: G;
  descricao: string;
  motivo: string | null;
  ator: { tipo: TipoAutor; nome: string | null; papel: string | null };
}

export interface PaginaHistorico<G extends string = string> {
  data: ItemHistorico<G>[];
  meta: { total: number; page: number; limit: number; totalPages: number; de: string; ate: string };
  resumo: { porGrupo: Record<G, number>; totalPadrao: number };
}

export const HISTORICO_JANELA_PADRAO_DIAS = 7;
export const HISTORICO_JANELA_MAX_DIAS = 366;
export const HISTORICO_LIMITE_MAX = 100;
const DIA_MS = 86_400_000;
const PAPEIS_DE_APP = new Set(['DRIVER', 'PASSENGER']);
const UUID_RE = `'^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'`;

export function acoesDoGrupo<G extends string>(cfg: ConfigHistorico<G>, grupo: G): string[] {
  return Object.entries(cfg.catalogo).filter(([, v]) => v.grupo === grupo).map(([k]) => k);
}

export function descreverAcao<G extends string>(cfg: ConfigHistorico<G>, acao: string): EventoCatalogo<G> {
  const conhecida = cfg.catalogo[acao];
  if (conhecida) return conhecida;
  const humanizado = acao.toLowerCase().replace(/_/g, ' ');
  return { rotulo: humanizado.charAt(0).toUpperCase() + humanizado.slice(1), grupo: 'OUTROS' as G };
}

/** Converte `?de=`/`?ate=` da query; data inválida = 400. */
export function dataDaQuery(v?: string): Date | undefined {
  if (!v) return undefined;
  const d = new Date(v);
  if (isNaN(d.getTime())) throw new BadRequestException('Data inválida no filtro de período.');
  return d;
}

export async function consultarHistorico<G extends string>(
  manager: EntityManager,
  cfg: ConfigHistorico<G>,
  tenantId: string | null,
  filtros: FiltroHistorico<G> = {},
): Promise<PaginaHistorico<G>> {
  const limit = Math.min(Math.max(Math.trunc(filtros.limit ?? 25) || 25, 1), HISTORICO_LIMITE_MAX);
  const page = Math.max(Math.trunc(filtros.page ?? 1) || 1, 1);
  const ate = filtros.ate && !isNaN(filtros.ate.getTime()) ? filtros.ate : new Date();
  const de = filtros.de && !isNaN(filtros.de.getTime()) ? filtros.de : new Date(ate.getTime() - HISTORICO_JANELA_PADRAO_DIAS * DIA_MS);
  if (de > ate) throw new BadRequestException('A data inicial precisa ser anterior à final.');
  if (!filtros.todoPeriodo && ate.getTime() - de.getTime() > HISTORICO_JANELA_MAX_DIAS * DIA_MS) {
    throw new BadRequestException(`O período máximo do histórico é de ${HISTORICO_JANELA_MAX_DIAS} dias.`);
  }
  if (filtros.grupo && !cfg.grupos.includes(filtros.grupo)) throw new BadRequestException('Grupo de atividade inválido.');

  // Condições comuns (sem o grupo) — reaproveitadas pelo resumo por grupo.
  // Recursos e tabela vão literais (constantes do código) para o planner casar
  // com os índices parciais.
  const recursos = cfg.recursos.map((r) => `'${r}'`).join(', ');
  const params: unknown[] = [de, ate];
  const semJanela = !!(filtros.todoPeriodo && filtros.alvoId);
  const conds = [`log.resource IN (${recursos})`, semJanela ? '$1::timestamptz IS NOT NULL' : 'log.created_at >= $1', 'log.created_at <= $2'];
  if (tenantId) { params.push(tenantId); conds.push(`log.tenant_id = $${params.length}`); }
  if (filtros.alvoId) { params.push(filtros.alvoId); conds.push(`log.resource_id = $${params.length}`); }
  const busca = filtros.busca?.trim();
  if (busca) {
    params.push(`%${busca.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    const pBusca = `$${params.length}`;
    const escopo = tenantId ? ` AND b.tenant_id = $3` : '';
    conds.push(`log.resource_id IN (SELECT b.id::text FROM ${cfg.tabela} b WHERE (b.name ILIKE ${pBusca} OR b.email ILIKE ${pBusca} OR b.phone ILIKE ${pBusca})${escopo})`);
  }

  const condsPagina = [...conds];
  const paramsPagina = [...params];
  if (filtros.grupo === ('OUTROS' as G)) {
    paramsPagina.push(Object.keys(cfg.catalogo));
    condsPagina.push(`log.action <> ALL($${paramsPagina.length}::text[])`);
  } else if (filtros.grupo) {
    paramsPagina.push(acoesDoGrupo(cfg, filtros.grupo));
    condsPagina.push(`log.action = ANY($${paramsPagina.length}::text[])`);
  } else if (!filtros.incluirForaDoPadrao && cfg.foraDoPadrao.length) {
    paramsPagina.push(cfg.foraDoPadrao.flatMap((g) => acoesDoGrupo(cfg, g)));
    condsPagina.push(`log.action <> ALL($${paramsPagina.length}::text[])`);
  }
  const where = condsPagina.join(' AND ');

  paramsPagina.push(limit, (page - 1) * limit);
  const pLimit = `$${paramsPagina.length - 1}`;
  const pOffset = `$${paramsPagina.length}`;
  const [linhas, totalRows, porAcao] = await Promise.all([
    manager.query(
      `WITH pagina AS (
         SELECT log.id, log.action, log.resource_id, log.tenant_id, log.user_id, log.metadata, log.created_at
           FROM audit_logs log
          WHERE ${where}
          ORDER BY log.created_at DESC, log.id DESC
          LIMIT ${pLimit} OFFSET ${pOffset}
       )
       SELECT p.id, p.action, p.resource_id, p.tenant_id, p.user_id, p.created_at, p.metadata,
              a.name AS alvo_nome, a.profile_photo_url AS alvo_foto, a.user_id AS alvo_user_id,
              (a.id IS NULL OR a.deleted_at IS NOT NULL) AS alvo_excluido,
              t.name AS tenant_nome, t.city AS tenant_cidade, t.state AS tenant_uf,
              u.name AS ator_nome, u.role AS ator_papel
         FROM pagina p
         LEFT JOIN ${cfg.tabela} a
           ON a.id = CASE WHEN p.resource_id ~* ${UUID_RE} THEN p.resource_id::uuid END
         LEFT JOIN tenants t ON t.id = p.tenant_id
         LEFT JOIN users u ON u.id = p.user_id
        ORDER BY p.created_at DESC, p.id DESC`,
      paramsPagina,
    ) as Promise<Array<Record<string, any>>>,
    manager.query(`SELECT count(*)::int AS total FROM audit_logs log WHERE ${where}`, paramsPagina.slice(0, -2)) as Promise<Array<{ total: number }>>,
    manager.query(
      `SELECT log.action, count(*)::int AS total FROM audit_logs log WHERE ${conds.join(' AND ')} GROUP BY log.action`,
      params,
    ) as Promise<Array<{ action: string; total: number }>>,
  ]);

  const porGrupo = Object.fromEntries(cfg.grupos.map((g) => [g, 0])) as Record<G, number>;
  for (const r of porAcao) porGrupo[descreverAcao(cfg, r.action).grupo] += Number(r.total);
  const totalPadrao = cfg.grupos.filter((g) => !cfg.foraDoPadrao.includes(g)).reduce((s, g) => s + porGrupo[g], 0);

  const total = Number(totalRows[0]?.total ?? 0);
  const data = linhas.map((r): ItemHistorico<G> => {
    const { rotulo, grupo } = descreverAcao(cfg, r.action);
    const meta = (r.metadata ?? {}) as Record<string, unknown>;
    const texto = (v: unknown) => (typeof v === 'string' && v.trim() ? v : null);
    const ator = !r.user_id
      ? { tipo: 'SISTEMA' as const, nome: null, papel: null }
      // Titular: o user do log é o do cadastro — ou, com o cadastro já
      // excluído, um usuário de app (motorista/passageiro), nunca do painel.
      : (r.alvo_user_id && r.user_id === r.alvo_user_id) || PAPEIS_DE_APP.has(r.ator_papel)
        ? { tipo: 'PROPRIO' as const, nome: r.alvo_nome ?? null, papel: null }
        : { tipo: 'PAINEL' as const, nome: r.ator_nome ?? null, papel: r.ator_papel ?? null };
    return {
      id: r.id,
      data: r.created_at,
      alvoId: r.resource_id ?? '',
      alvoNome: r.alvo_nome ?? null,
      alvoFoto: r.alvo_foto ?? null,
      alvoExcluido: !!r.alvo_excluido,
      tenantId: r.tenant_id ?? null,
      cidade: r.tenant_cidade ? `${r.tenant_cidade}${r.tenant_uf ? `/${r.tenant_uf}` : ''}` : (r.tenant_nome ?? null),
      tipo: r.action,
      rotulo,
      grupo,
      descricao: texto(meta.descricao) ?? cfg.complemento?.(r.action, meta) ?? rotulo,
      motivo: texto(meta.motivo) ?? texto(meta.motivoReprovacao),
      ator,
    };
  });

  return {
    data,
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), de: de.toISOString(), ate: ate.toISOString() },
    resumo: { porGrupo, totalPadrao },
  };
}
