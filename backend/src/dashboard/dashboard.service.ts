import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { TrackingService } from '../tracking/tracking.service';
import { Role } from '../roles/roles.enum';
import { DashboardCacheService } from './dashboard-cache.service';

// Chamada interna server-side (não vem de um requester HTTP autenticado): o
// `tenantId` já chega pra este service pré-resolvido/escopado pelo controller
// chamador, então usamos um requester "master" só para não re-filtrar aqui —
// mesmo padrão de backend/src/analytics/analytics.service.ts.
const INTERNAL_REQUESTER = { role: Role.MASTER_ADMIN, tenantId: undefined };

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

export type PeriodoEvolucao = '7D' | '30D' | '90D' | '12M';
type Granularidade = 'DIA' | 'SEMANA' | 'MES';
export type GranularidadeCorridas = 'HORA' | 'DIA' | 'SEMANA' | 'MES';
export type GranularidadeReceita = 'DIARIA' | 'SEMANAL' | 'MENSAL';
export type ModoRanking = 'RECEITA' | 'CRESCIMENTO' | 'CORRIDAS' | 'MOTORISTAS';

/** Filtros da seção "Categorias Mais Utilizadas" — período próprio + Cidade/Modelo
 *  vindos da barra de filtros global do Dashboard Corporativo. */
export interface CategoriasFiltro {
  periodo?: PeriodoEvolucao;
  cidade?: string;
  modelo?: string;
}

export interface EvolucaoRedeData {
  motoristas: BarDatum[];
  passageiros: BarDatum[];
  franquias: BarDatum[];
  cidades: BarDatum[];
}

export interface FranquiaRanking {
  tenantId: string;
  nome: string;
  cidade: string | null;
  corridas: number;
  motoristas: number;
  receita: number;
  crescimento: number | null;
}

export interface CrescimentoRedeData {
  percentual: number | null;
  atual: number;
  anterior: number;
}

export interface AlertaInteligente {
  id: string;
  tipo: 'CRITICO' | 'ALTO' | 'MEDIO';
  titulo: string;
  descricao: string;
}

export interface AtividadeRecente {
  id: string;
  tipo: string;
  titulo: string;
  descricao: string;
  dataHora: string;
}

export interface ResumoFinanceiroData {
  receitaMes: number;
  receitaOntem: number;
  receitaHoje: number;
  ticketMedio: number;
  receitaPorCorrida: number;
}

export interface ExecutivoData {
  /** Corridas FINALIZADA hoje (por finalizado_at) — volume operacional, sem canceladas/solicitadas. */
  corridasHoje: number;
  /** Corridas FINALIZADA no mês corrente (por finalizado_at). */
  corridasMes: number;
  motoristasAtivos: number;
  motoristasOnline: number;
  passageirosAtivos: number;
  /** Cidades distintas com franquia ATIVO. */
  cidadesOperando: number;
  /** Receita oficial: SUM(corridas.valor_total) FINALIZADA no mês, todos os métodos de pagamento. */
  receitaBruta: number;
  /** Take da plataforma: SUM(corridas.comissao_plataforma) sobre as mesmas corridas. */
  receitaLiquida: number;
  receitaPorFranquia: BarDatum[];
}

// CAT-09 — o nome da categoria já vem de `service_categories.name` (texto
// livre por tenant); não há mapa de rótulo legado.

// LEDGER FINANCEIRO OFICIAL DA REDE (Sprint de Hardening — Etapas 1/2/3):
// receita = corridas.valor_total das corridas FINALIZADA, contabilizadas pela
// data de finalização (finalizado_at). NUNCA payments.amount — payments é só o
// registro do gateway (cartão/PIX) e não existe pra dinheiro/carteira; além
// disso nasce com o valor estimado. finalizar() agora reconcilia payments →
// corridas (ver corridas.service.ts), mas a fonte de verdade do Dashboard é
// sempre a corrida finalizada, pra que TODO método de pagamento seja
// contabilizado igualmente e o número bata com Settlement/Royalties.
const RECEITA_COL = 'valor_total';
const RECEITA_STATUS = 'FINALIZADA';
const RECEITA_DATE_COL = 'finalizado_at';

// Cache do painel (Etapa 15 + Sprint Final de Hardening) — agora COMPARTILHADO
// via Redis (DashboardCacheService), consistente entre réplicas atrás de um
// load balancer, com fallback local seguro e proteção anti-avalanche. TTL curto
// pra absorver o polling (bloco principal recarrega a cada 30s, várias abas) sem
// marretar o Postgres. A chave inclui o tenant/contexto — visão Matriz e visão
// franquia nunca se misturam.
const CACHE_TTL_SEC = 45;

// Todo agregado deste service roda como query SQL (COUNT/SUM/GROUP BY no Postgres),
// nunca busca listas inteiras pra somar em memória — é exatamente o problema que
// existia antes (services *-mock.service.ts no frontend buscavam até 500 linhas e
// agregavam no navegador, dando total errado em qualquer rede com mais de 500
// corridas/pagamentos). tenantId ausente = visão global da rede (Matriz).
@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Corrida)
    private readonly corridaRepo: Repository<Corrida>,
    private readonly motoristasService: MotoristasService,
    private readonly passageirosService: PassageirosService,
    private readonly trackingService: TrackingService,
    private readonly cache: DashboardCacheService,
  ) {}

  private get db() {
    return this.corridaRepo.manager;
  }

  private ck(...parts: (string | undefined)[]): string {
    return parts.map((p) => p ?? '~').join(':');
  }

  private configPeriodo(periodo: PeriodoEvolucao): { granularidade: Granularidade; quantidade: number } {
    if (periodo === '7D') return { granularidade: 'DIA', quantidade: 7 };
    if (periodo === '30D') return { granularidade: 'DIA', quantidade: 30 };
    if (periodo === '90D') return { granularidade: 'SEMANA', quantidade: 13 };
    return { granularidade: 'MES', quantidade: 12 };
  }

  /** Janela em dias de um PeriodoEvolucao — usada por agregados que só precisam
   *  de um recorte "desde X dias atrás", sem buckets. 12M ≈ 365 dias. */
  private diasPeriodo(periodo: PeriodoEvolucao): number {
    if (periodo === '7D') return 7;
    if (periodo === '30D') return 30;
    if (periodo === '90D') return 90;
    return 365;
  }

  // Espelha a geração de buckets do antigo dashboard-corporativo-mock.service.ts
  // (mesmos rótulos pt-BR), só que agora usados para consultar o banco em vez de
  // filtrar arrays já carregados no navegador.
  private gerarBuckets(granularidade: Granularidade, quantidade: number): { label: string; inicio: Date; fim: Date }[] {
    const hoje = new Date();

    // Os pontos de corte (fim de cada bucket). O último é "agora".
    const fins = Array.from({ length: quantidade }).map((_, idx) => {
      const i = quantidade - 1 - idx;
      const fim = new Date(hoje);
      if (granularidade === 'DIA') fim.setDate(hoje.getDate() - i);
      else if (granularidade === 'SEMANA') fim.setDate(hoje.getDate() - i * 7);
      else fim.setMonth(hoje.getMonth() - i);
      return fim;
    });

    return fins.map((fim, k) => {
      // Etapa 6 — o início de um bucket é EXATAMENTE o fim do anterior: zero
      // lacuna e zero sobreposição, independente de meses terem 28/30/31 dias
      // (o `setMonth` sozinho estourava o dia e criava um gap de alguns dias
      // entre buckets consecutivos quando "hoje" era dia 29-31).
      let inicio: Date;
      if (k > 0) {
        inicio = new Date(fins[k - 1]);
      } else {
        inicio = new Date(fim);
        if (granularidade === 'DIA') inicio.setDate(fim.getDate() - 1);
        else if (granularidade === 'SEMANA') inicio.setDate(fim.getDate() - 7);
        else inicio.setMonth(fim.getMonth() - 1);
      }

      const label = granularidade === 'MES'
        ? fim.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' })
        : fim.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      return { label, inicio, fim };
    });
  }

  // Contagem cumulativa (criados até o fim de cada bucket) — usada pela Evolução da
  // Rede. Uma única query por entidade via UNNEST...WITH ORDINALITY, não N queries.
  private async cumulativeCounts(table: string, tenantId: string | undefined, ends: Date[]): Promise<number[]> {
    const scoped = table !== 'tenants';
    const clause = scoped ? 'AND ($2::uuid IS NULL OR t.tenant_id = $2)' : '';
    const params = scoped ? [ends, tenantId ?? null] : [ends];
    const rows = await this.db.query(
      `SELECT idx, (SELECT COUNT(*) FROM ${table} t WHERE t.created_at <= b.fim ${clause}) AS value
       FROM UNNEST($1::timestamptz[]) WITH ORDINALITY AS b(fim, idx)
       ORDER BY idx`,
      params,
    );
    return rows.map((r: any) => Number(r.value));
  }

  // Cidades distintas com franquia ATIVO, acumuladas até o fim de cada bucket
  // (Etapa 4). Uma cidade "entra" quando o primeiro tenant ATIVO nela foi criado.
  private async cumulativeCidadesTenants(tenantId: string | undefined, ends: Date[]): Promise<number[]> {
    const rows = await this.db.query(
      `SELECT idx, (
         SELECT COUNT(DISTINCT LOWER(TRIM(t.city))) FROM tenants t
         WHERE t.status = 'ATIVO' AND t.deleted_at IS NULL
           AND t.city IS NOT NULL AND TRIM(t.city) <> ''
           AND t.created_at <= b.fim
           AND ($2::uuid IS NULL OR t.id = $2)
       ) AS value
       FROM UNNEST($1::timestamptz[]) WITH ORDINALITY AS b(fim, idx)
       ORDER BY idx`,
      [ends, tenantId ?? null],
    );
    return rows.map((r: any) => Number(r.value));
  }

  // Agregação em janela (soma ou contagem dentro de cada bucket) — usada por
  // Corridas/Receita por granularidade. sumCol agrega SUM em vez de COUNT.
  private async windowedAgg(
    table: string,
    tenantId: string | undefined,
    buckets: { inicio: Date; fim: Date }[],
    opts: { sumCol?: string; statusFilter?: string; dateCol?: string } = {},
  ): Promise<number[]> {
    const starts = buckets.map((b) => b.inicio);
    const ends = buckets.map((b) => b.fim);
    const dateCol = opts.dateCol ?? 'created_at';
    const selectExpr = opts.sumCol ? `COALESCE(SUM(t.${opts.sumCol}),0)` : 'COUNT(*)';
    const statusClause = opts.statusFilter ? `AND t.status = '${opts.statusFilter}'` : '';
    const rows = await this.db.query(
      `SELECT idx, (SELECT ${selectExpr} FROM ${table} t
         WHERE t.${dateCol} > b.inicio AND t.${dateCol} <= b.fim
         ${statusClause}
         AND ($3::uuid IS NULL OR t.tenant_id = $3)
       ) AS value
       FROM UNNEST($1::timestamptz[], $2::timestamptz[]) WITH ORDINALITY AS b(inicio, fim, idx)
       ORDER BY idx`,
      [starts, ends, tenantId ?? null],
    );
    return rows.map((r: any) => Number(r.value));
  }

  async getExecutivo(tenantId: string | undefined, isMaster: boolean): Promise<ExecutivoData> {
    return this.cache.wrap(this.ck('executivo', tenantId, String(isMaster)), CACHE_TTL_SEC, () =>
      this.getExecutivoUncached(tenantId, isMaster),
    );
  }

  private async getExecutivoUncached(tenantId: string | undefined, isMaster: boolean): Promise<ExecutivoData> {
    // TZ do processo = America/Sao_Paulo (Etapa 5) → hoje/mesInicio já são o
    // dia comercial da operação, e as colunas `without time zone` no banco
    // (gravadas com o mesmo relógio) alinham sem conversão.
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const mesInicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

    const [motStats, passStats, online, corridasHojeRow, corridasMesRow, receitaRow, cidadesRow] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.passageirosService.getStats(INTERNAL_REQUESTER, tenantId),
      this.trackingService.getDriversOnline(INTERNAL_REQUESTER, tenantId),
      // Volume operacional = corridas CONCLUÍDAS, contadas pela data de
      // finalização (Etapa 11 — nunca misturar canceladas/solicitadas).
      this.db.query(
        `SELECT COUNT(*)::int as count FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [hoje, tenantId ?? null],
      ),
      this.db.query(
        `SELECT COUNT(*)::int as count FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [mesInicio, tenantId ?? null],
      ),
      // Receita oficial da rede (Etapas 1/2) — corrida finalizada, todo método
      // de pagamento. bruta = valor pago pelo passageiro; liquida = take da
      // plataforma (comissão) sobre essas corridas.
      this.db.query(
        `SELECT COALESCE(SUM(${RECEITA_COL}),0) as bruta, COALESCE(SUM(comissao_plataforma),0) as liquida
         FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [mesInicio, tenantId ?? null],
      ),
      // Cidades operando = cidades distintas de tenants ATIVO (Etapa 4 — a
      // tabela `cities` não é populada por nenhum fluxo; `tenants.city` é a
      // fonte real, mesma usada por public-locations).
      this.db.query(
        `SELECT COUNT(DISTINCT LOWER(TRIM(city)))::int as count
         FROM tenants
         WHERE status = 'ATIVO' AND deleted_at IS NULL AND city IS NOT NULL AND TRIM(city) <> ''
           ${tenantId ? 'AND id = $1' : ''}`,
        tenantId ? [tenantId] : [],
      ),
    ]);

    let receitaPorFranquia: BarDatum[] = [];
    if (isMaster) {
      const rows = await this.db.query(
        `SELECT t.name as label, COALESCE(SUM(c.${RECEITA_COL}),0) as value
         FROM corridas c JOIN tenants t ON t.id = c.tenant_id
         WHERE c.status = '${RECEITA_STATUS}' AND c.${RECEITA_DATE_COL} >= $1 AND t.deleted_at IS NULL
         GROUP BY t.name ORDER BY value DESC LIMIT 12`,
        [mesInicio],
      );
      receitaPorFranquia = rows.map((r: any) => ({ label: r.label, value: Number(r.value) }));
    }

    return {
      corridasHoje: Number(corridasHojeRow[0]?.count ?? 0),
      corridasMes: Number(corridasMesRow[0]?.count ?? 0),
      motoristasAtivos: motStats.ativos,
      motoristasOnline: online.length,
      passageirosAtivos: passStats.ativos,
      cidadesOperando: Number(cidadesRow[0]?.count ?? 0),
      receitaBruta: Number(receitaRow[0]?.bruta ?? 0),
      receitaLiquida: Number(receitaRow[0]?.liquida ?? 0),
      receitaPorFranquia,
    };
  }

  async getEvolucaoRede(tenantId: string | undefined, isMaster: boolean, periodo: PeriodoEvolucao): Promise<EvolucaoRedeData> {
    return this.cache.wrap(this.ck('evolucao', tenantId, String(isMaster), periodo), CACHE_TTL_SEC, () =>
      this.getEvolucaoRedeUncached(tenantId, isMaster, periodo),
    );
  }

  private async getEvolucaoRedeUncached(tenantId: string | undefined, isMaster: boolean, periodo: PeriodoEvolucao): Promise<EvolucaoRedeData> {
    const { granularidade, quantidade } = this.configPeriodo(periodo);
    const buckets = this.gerarBuckets(granularidade, quantidade);
    const ends = buckets.map((b) => b.fim);

    const [motoristas, passageiros, cidades, franquias] = await Promise.all([
      this.cumulativeCounts('motoristas', tenantId, ends),
      this.cumulativeCounts('passageiros', tenantId, ends),
      // Etapa 4 — série de cidades vem de tenants ATIVO (cidades distintas
      // acumuladas até o fim de cada bucket), não da tabela `cities` vazia.
      this.cumulativeCidadesTenants(tenantId, ends),
      isMaster ? this.cumulativeCounts('tenants', undefined, ends) : Promise.resolve([]),
    ]);

    const zip = (vals: number[], color: string): BarDatum[] => buckets.map((b, i) => ({ label: b.label, value: vals[i] ?? 0, color }));
    return {
      motoristas: zip(motoristas, '#0055FF'),
      passageiros: zip(passageiros, '#A855F7'),
      cidades: zip(cidades, '#00C896'),
      franquias: isMaster ? zip(franquias, '#F59E0B') : [],
    };
  }

  async getCorridasPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeCorridas): Promise<BarDatum[]> {
    return this.cache.wrap(this.ck('corridas-gran', tenantId, granularidade), CACHE_TTL_SEC, async () => {
      // Só corridas CONCLUÍDAS, pela data de finalização (Etapa 11).
      if (granularidade === 'HORA') {
        const rows = await this.db.query(
          `SELECT EXTRACT(HOUR FROM ${RECEITA_DATE_COL})::int AS hora, COUNT(*)::int AS value
           FROM corridas WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} IS NOT NULL
             AND ($1::uuid IS NULL OR tenant_id = $1)
           GROUP BY hora ORDER BY hora`,
          [tenantId ?? null],
        );
        return rows.map((r: any) => ({ label: `${r.hora}h`, value: Number(r.value), color: '#0055FF' })).filter((d: BarDatum) => d.value > 0);
      }
      const { g, quantidade } = granularidade === 'DIA' ? { g: 'DIA' as const, quantidade: 14 }
        : granularidade === 'SEMANA' ? { g: 'SEMANA' as const, quantidade: 12 }
        : { g: 'MES' as const, quantidade: 12 };
      const buckets = this.gerarBuckets(g, quantidade);
      const values = await this.windowedAgg('corridas', tenantId, buckets, { statusFilter: RECEITA_STATUS, dateCol: RECEITA_DATE_COL });
      return buckets.map((b, i) => ({ label: b.label, value: values[i] ?? 0, color: '#0055FF' }));
    });
  }

  async getReceitaPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeReceita): Promise<BarDatum[]> {
    return this.cache.wrap(this.ck('receita-gran', tenantId, granularidade), CACHE_TTL_SEC, async () => {
      const { g, quantidade } = granularidade === 'DIARIA' ? { g: 'DIA' as const, quantidade: 14 }
        : granularidade === 'SEMANAL' ? { g: 'SEMANA' as const, quantidade: 12 }
        : { g: 'MES' as const, quantidade: 12 };
      const buckets = this.gerarBuckets(g, quantidade);
      // Ledger oficial (Etapas 1/2) — corridas.valor_total FINALIZADA por finalizado_at.
      const values = await this.windowedAgg('corridas', tenantId, buckets, {
        sumCol: RECEITA_COL, statusFilter: RECEITA_STATUS, dateCol: RECEITA_DATE_COL,
      });
      return buckets.map((b, i) => ({ label: b.label, value: values[i] ?? 0, color: '#00C896' }));
    });
  }

  async getCategoriasMaisUtilizadas(
    tenantId?: string,
    filtros: CategoriasFiltro = {},
  ): Promise<BarDatum[]> {
    const periodo = filtros.periodo ?? '30D';
    const cidade = filtros.cidade?.trim() || undefined;
    // modelo operacional (tenant_type) — só PROPRIA/FRANQUIA/WHITE_LABEL; qualquer
    // outra coisa é ignorada (equivale a "todos").
    const modelo = ['PROPRIA', 'FRANQUIA', 'WHITE_LABEL'].includes(filtros.modelo ?? '')
      ? filtros.modelo
      : undefined;

    return this.cache.wrap(this.ck('categorias', tenantId, periodo, cidade, modelo), CACHE_TTL_SEC, async () => {
      // Etapa 10 — a categoria da CORRIDA (service_categories, escolhida pelo
      // passageiro / configurada pela franquia), não a categoria do veículo
      // atribuído. Conta corridas CONCLUÍDAS.
      // Filtros (Dashboard Corporativo): recorte de período pela data de
      // finalização + Cidade/Modelo Operacional da franquia dona da corrida
      // (join em tenants). O filtro de categoria de VEÍCULO da barra global NÃO
      // se aplica aqui — categoria de serviço ≠ categoria de veículo.
      const desde = new Date();
      desde.setHours(0, 0, 0, 0);
      desde.setDate(desde.getDate() - this.diasPeriodo(periodo));

      const rows = await this.db.query(
        `SELECT sc.name as categoria, COUNT(*)::int as value
         FROM corridas c
         JOIN service_categories sc ON sc.id = c.categoria_id
         JOIN tenants t ON t.id = c.tenant_id AND t.deleted_at IS NULL
         WHERE c.categoria_id IS NOT NULL AND c.status = '${RECEITA_STATUS}'
           AND c.${RECEITA_DATE_COL} >= $2
           AND ($1::uuid IS NULL OR c.tenant_id = $1)
           AND ($3::text IS NULL OR LOWER(TRIM(t.city)) = LOWER(TRIM($3)))
           AND ($4::text IS NULL OR t.tenant_type::text = $4)
         GROUP BY sc.name ORDER BY value DESC LIMIT 6`,
        [tenantId ?? null, desde, cidade ?? null, modelo ?? null],
      );
      return rows.map((r: any) => ({ label: r.categoria, value: Number(r.value), color: '#F59E0B' }));
    });
  }

  async getRankingFranquias(modo: ModoRanking): Promise<FranquiaRanking[]> {
    return this.cache.wrap(this.ck('ranking', modo), CACHE_TTL_SEC, () => this.getRankingFranquiasUncached(modo));
  }

  private async getRankingFranquiasUncached(modo: ModoRanking): Promise<FranquiaRanking[]> {
    const agora = new Date();
    const inicioMesAtual = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);

    const rows = await this.db.query(
      `SELECT
         t.id as tenant_id, t.name, t.city,
         COALESCE(corr.corridas, 0) as corridas,
         COALESCE(mot.motoristas, 0) as motoristas,
         COALESCE(corr.receita, 0) as receita,
         COALESCE(atual.receita, 0) as receita_atual,
         COALESCE(anterior.receita, 0) as receita_anterior
       FROM tenants t
       LEFT JOIN (
         SELECT tenant_id, COUNT(*) as corridas, COALESCE(SUM(${RECEITA_COL}),0) as receita
         FROM corridas WHERE status = '${RECEITA_STATUS}' GROUP BY tenant_id
       ) corr ON corr.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COUNT(*) as motoristas FROM motoristas WHERE status = 'ATIVO' GROUP BY tenant_id
       ) mot ON mot.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COALESCE(SUM(${RECEITA_COL}),0) as receita FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= $1 GROUP BY tenant_id
       ) atual ON atual.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COALESCE(SUM(${RECEITA_COL}),0) as receita FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= $2 AND ${RECEITA_DATE_COL} < $1 GROUP BY tenant_id
       ) anterior ON anterior.tenant_id = t.id
       WHERE t.deleted_at IS NULL`,
      [inicioMesAtual, inicioMesAnterior],
    );

    const linhas: FranquiaRanking[] = rows.map((r: any) => {
      const receitaAtual = Number(r.receita_atual);
      const receitaAnterior = Number(r.receita_anterior);
      return {
        tenantId: r.tenant_id, nome: r.name, cidade: r.city ?? null,
        corridas: Number(r.corridas), motoristas: Number(r.motoristas), receita: Number(r.receita),
        crescimento: receitaAnterior > 0 ? ((receitaAtual - receitaAnterior) / receitaAnterior) * 100 : null,
      };
    });

    const chave: Record<ModoRanking, (l: FranquiaRanking) => number> = {
      RECEITA: (l) => l.receita, CRESCIMENTO: (l) => l.crescimento ?? -Infinity, CORRIDAS: (l) => l.corridas, MOTORISTAS: (l) => l.motoristas,
    };
    return linhas.sort((a, b) => chave[modo](b) - chave[modo](a));
  }

  async getCrescimentoRede(tenantId?: string): Promise<CrescimentoRedeData> {
    return this.cache.wrap(this.ck('crescimento', tenantId), CACHE_TTL_SEC, async () => {
      const agora = new Date();
      const inicioMesAtual = new Date(agora.getFullYear(), agora.getMonth(), 1);
      const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);

      const [row] = await this.db.query(
        `SELECT
           COALESCE(SUM(CASE WHEN ${RECEITA_DATE_COL} >= $1 THEN ${RECEITA_COL} ELSE 0 END),0) as atual,
           COALESCE(SUM(CASE WHEN ${RECEITA_DATE_COL} >= $2 AND ${RECEITA_DATE_COL} < $1 THEN ${RECEITA_COL} ELSE 0 END),0) as anterior
         FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ($3::uuid IS NULL OR tenant_id = $3)`,
        [inicioMesAtual, inicioMesAnterior, tenantId ?? null],
      );

      const atual = Number(row?.atual ?? 0);
      const anterior = Number(row?.anterior ?? 0);
      return { atual, anterior, percentual: anterior > 0 ? ((atual - anterior) / anterior) * 100 : null };
    });
  }

  async getResumoFinanceiro(tenantId?: string): Promise<ResumoFinanceiroData> {
    return this.cache.wrap(this.ck('resumo-fin', tenantId), CACHE_TTL_SEC, async () => {
      const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
      const ontemInicio = new Date(hoje); ontemInicio.setDate(hoje.getDate() - 1);
      const mesInicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

      // Tudo do MESMO ledger (Etapas 1/2/8): corridas.valor_total FINALIZADA por
      // finalizado_at. ticketMedio e receitaPorCorrida usam a MESMA janela (mês
      // corrente) — antes divergiam (payments vs média histórica de corridas).
      const [row] = await this.db.query(
        `SELECT
           COALESCE(SUM(CASE WHEN ${RECEITA_DATE_COL} >= $1 THEN ${RECEITA_COL} ELSE 0 END),0) as receita_mes,
           COALESCE(SUM(CASE WHEN ${RECEITA_DATE_COL} >= $2 AND ${RECEITA_DATE_COL} < $3 THEN ${RECEITA_COL} ELSE 0 END),0) as receita_ontem,
           COALESCE(SUM(CASE WHEN ${RECEITA_DATE_COL} >= $3 THEN ${RECEITA_COL} ELSE 0 END),0) as receita_hoje,
           COUNT(*) FILTER (WHERE ${RECEITA_DATE_COL} >= $1) as corridas_mes
         FROM corridas
         WHERE status = '${RECEITA_STATUS}' AND ($4::uuid IS NULL OR tenant_id = $4)`,
        [mesInicio, ontemInicio, hoje, tenantId ?? null],
      );

      const receitaMes = Number(row?.receita_mes ?? 0);
      const corridasMes = Number(row?.corridas_mes ?? 0);
      const media = corridasMes ? receitaMes / corridasMes : 0;
      return {
        receitaMes,
        receitaOntem: Number(row?.receita_ontem ?? 0),
        receitaHoje: Number(row?.receita_hoje ?? 0),
        ticketMedio: media,
        receitaPorCorrida: media,
      };
    });
  }

  async getAlertas(tenantId: string | undefined, isMaster: boolean, ranking?: FranquiaRanking[]): Promise<AlertaInteligente[]> {
    return this.cache.wrap(this.ck('alertas', tenantId, String(isMaster)), CACHE_TTL_SEC, () =>
      this.getAlertasUncached(tenantId, isMaster, ranking),
    );
  }

  private async getAlertasUncached(tenantId: string | undefined, isMaster: boolean, ranking?: FranquiaRanking[]): Promise<AlertaInteligente[]> {
    const alertas: AlertaInteligente[] = [];

    const [motStats, docRow, pendRow, quedaRow] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.db.query(
        `SELECT
           (SELECT COUNT(*) FROM motoristas WHERE cnh_expiry IS NOT NULL AND cnh_expiry >= NOW() AND cnh_expiry <= NOW() + INTERVAL '30 days' AND ($1::uuid IS NULL OR tenant_id = $1)) +
           (SELECT COUNT(*) FROM veiculos WHERE vistoria_expiry IS NOT NULL AND vistoria_expiry >= NOW() AND vistoria_expiry <= NOW() + INTERVAL '30 days' AND ($1::uuid IS NULL OR tenant_id = $1)) +
           (SELECT COUNT(*) FROM veiculos WHERE seguro_expiry IS NOT NULL AND seguro_expiry >= NOW() AND seguro_expiry <= NOW() + INTERVAL '30 days' AND ($1::uuid IS NULL OR tenant_id = $1))
           as total`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT COUNT(*)::int as count FROM payments WHERE status = 'PENDENTE' AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT
           (SELECT COUNT(*) FROM corridas WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= NOW() - INTERVAL '7 days' AND ($1::uuid IS NULL OR tenant_id = $1)) as recentes,
           (SELECT COUNT(*) FROM corridas WHERE status = '${RECEITA_STATUS}' AND ${RECEITA_DATE_COL} >= NOW() - INTERVAL '14 days' AND ${RECEITA_DATE_COL} < NOW() - INTERVAL '7 days' AND ($1::uuid IS NULL OR tenant_id = $1)) as anteriores`,
        [tenantId ?? null],
      ),
    ]);

    if (motStats.pendentes > 0) {
      alertas.push({ id: 'motoristas-pendentes', tipo: 'MEDIO', titulo: 'Motoristas Pendentes', descricao: `${motStats.pendentes} motorista(s) aguardando aprovação de cadastro.` });
    }

    const documentosVencendo = Number(docRow[0]?.total ?? 0);
    if (documentosVencendo > 0) {
      alertas.push({ id: 'documentos-vencendo', tipo: 'ALTO', titulo: 'Documentos Vencendo', descricao: `${documentosVencendo} documento(s) — CNH, vistoria ou seguro — vencem nos próximos 30 dias.` });
    }

    const pendentesPagamento = Number(pendRow[0]?.count ?? 0);
    if (pendentesPagamento > 0) {
      alertas.push({ id: 'pagamentos-pendentes', tipo: 'ALTO', titulo: 'Pagamentos Pendentes', descricao: `${pendentesPagamento} pagamento(s) aguardando confirmação.` });
    }

    const recentes = Number(quedaRow[0]?.recentes ?? 0);
    const anteriores = Number(quedaRow[0]?.anteriores ?? 0);
    if (anteriores >= 5 && recentes < anteriores * 0.8) {
      const queda = Math.round((1 - recentes / anteriores) * 100);
      alertas.push({ id: 'queda-corridas', tipo: 'ALTO', titulo: 'Queda de Corridas', descricao: `Volume de corridas caiu ${queda}% na última semana em comparação com a semana anterior.` });
    }

    if (isMaster && ranking) {
      const semMovimento = ranking.filter((f) => f.corridas === 0);
      if (semMovimento.length > 0) {
        alertas.push({
          id: 'franquias-sem-movimento', tipo: 'ALTO', titulo: 'Franquias sem Movimento',
          descricao: `${semMovimento.length} franquia(s) sem nenhuma corrida registrada: ${semMovimento.slice(0, 3).map((f) => f.nome).join(', ')}${semMovimento.length > 3 ? '…' : ''}.`,
        });
      }
    }

    return alertas;
  }

  // dataInicial/dataFinal (opcionais): filtro de período do card "Atividades
  // Recentes" do Dashboard Corporativo — sem eles, mantém o comportamento
  // histórico (as 15 mais recentes, sem limite de data).
  async getAtividades(
    tenantId: string | undefined,
    isMaster: boolean,
    dataInicial?: Date,
    dataFinal?: Date,
  ): Promise<AtividadeRecente[]> {
    const di = dataInicial ?? null;
    const df = dataFinal ?? null;
    return this.cache.wrap(
      this.ck('atividades', tenantId, String(isMaster), di?.toISOString(), df?.toISOString()),
      CACHE_TTL_SEC,
      async () => {
        const [motoristas, cidades, tenants, contratos] = await Promise.all([
          // Ordenado por criação (evento real de cadastro) — não por updated_at,
          // que reaparecia a cada edição de perfil / bump de lastRideAt.
          this.db.query(
            `SELECT id, name, created_at FROM motoristas
             WHERE status = 'ATIVO' AND ($1::uuid IS NULL OR tenant_id = $1)
               AND ($2::timestamptz IS NULL OR created_at >= $2) AND ($3::timestamptz IS NULL OR created_at <= $3)
             ORDER BY created_at DESC LIMIT 5`,
            [tenantId ?? null, di, df],
          ),
          // "Cidade ativada" derivada de tenants (a tabela `cities` não é populada) —
          // primeira franquia ATIVO de cada cidade.
          this.db.query(
            `SELECT DISTINCT ON (LOWER(TRIM(city))) LOWER(TRIM(city)) AS ckey, city AS name, created_at
             FROM tenants
             WHERE status = 'ATIVO' AND deleted_at IS NULL AND city IS NOT NULL AND TRIM(city) <> ''
               AND ($1::uuid IS NULL OR id = $1)
               AND ($2::timestamptz IS NULL OR created_at >= $2) AND ($3::timestamptz IS NULL OR created_at <= $3)
             ORDER BY LOWER(TRIM(city)), created_at ASC`,
            [tenantId ?? null, di, df],
          ),
          isMaster
            ? this.db.query(
                `SELECT id, name, created_at FROM tenants
                 WHERE deleted_at IS NULL
                   AND ($1::timestamptz IS NULL OR created_at >= $1) AND ($2::timestamptz IS NULL OR created_at <= $2)
                 ORDER BY created_at DESC LIMIT 5`,
                [di, df],
              )
            : Promise.resolve([]),
          this.db.query(
            `SELECT id, title, signed_at FROM contracts
             WHERE signed_at IS NOT NULL AND status = 'ATIVO' AND ($1::uuid IS NULL OR tenant_id = $1)
               AND ($2::timestamptz IS NULL OR signed_at >= $2) AND ($3::timestamptz IS NULL OR signed_at <= $3)
             ORDER BY signed_at DESC LIMIT 5`,
            [tenantId ?? null, di, df],
          ),
        ]);

        const itens: AtividadeRecente[] = [
          ...motoristas.map((m: any) => ({ id: `mot-${m.id}`, tipo: 'MOTORISTA', titulo: 'Motorista Cadastrado', descricao: m.name, dataHora: m.created_at })),
          ...cidades.map((c: any) => ({ id: `cid-${c.ckey}`, tipo: 'CIDADE', titulo: 'Nova Cidade em Operação', descricao: c.name, dataHora: c.created_at })),
          ...tenants.map((t: any) => ({ id: `ten-${t.id}`, tipo: 'FRANQUIA', titulo: 'Nova Franquia Cadastrada', descricao: t.name, dataHora: t.created_at })),
          ...contratos.map((c: any) => ({ id: `con-${c.id}`, tipo: 'CONTRATO', titulo: 'Contrato Assinado', descricao: c.title, dataHora: c.signed_at })),
        ];

        return itens.sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime()).slice(0, 15);
      },
    );
  }
}
