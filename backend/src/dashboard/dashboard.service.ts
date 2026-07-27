import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { CitiesService } from '../cities/cities.service';
import { CorridasService } from '../corridas/corridas.service';
import { TrackingService } from '../tracking/tracking.service';
import { Role } from '../roles/roles.enum';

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
  corridasHoje: number;
  corridasMes: number;
  motoristasAtivos: number;
  motoristasOnline: number;
  passageirosAtivos: number;
  receitaBruta: number;
  receitaLiquida: number;
  receitaPorFranquia: BarDatum[];
}

const CATEGORIA_LABEL: Record<string, string> = {
  ECONOMICO: 'Econômico', CONFORTO: 'Executivo', PREMIUM: 'Taxi', SUV: 'SUV', VAN: 'Van', MOTO: 'Moto',
};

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
    private readonly citiesService: CitiesService,
    private readonly corridasService: CorridasService,
    private readonly trackingService: TrackingService,
  ) {}

  private get db() {
    return this.corridaRepo.manager;
  }

  private configPeriodo(periodo: PeriodoEvolucao): { granularidade: Granularidade; quantidade: number } {
    if (periodo === '7D') return { granularidade: 'DIA', quantidade: 7 };
    if (periodo === '30D') return { granularidade: 'DIA', quantidade: 30 };
    if (periodo === '90D') return { granularidade: 'SEMANA', quantidade: 13 };
    return { granularidade: 'MES', quantidade: 12 };
  }

  // Espelha a geração de buckets do antigo dashboard-corporativo-mock.service.ts
  // (mesmos rótulos pt-BR), só que agora usados para consultar o banco em vez de
  // filtrar arrays já carregados no navegador.
  private gerarBuckets(granularidade: Granularidade, quantidade: number): { label: string; inicio: Date; fim: Date }[] {
    const hoje = new Date();
    return Array.from({ length: quantidade }).map((_, idx) => {
      const i = quantidade - 1 - idx;
      const fim = new Date(hoje);
      if (granularidade === 'DIA') fim.setDate(hoje.getDate() - i);
      else if (granularidade === 'SEMANA') fim.setDate(hoje.getDate() - i * 7);
      else fim.setMonth(hoje.getMonth() - i);

      const inicio = new Date(fim);
      if (granularidade === 'DIA') inicio.setDate(fim.getDate() - 1);
      else if (granularidade === 'SEMANA') inicio.setDate(fim.getDate() - 6);
      else inicio.setMonth(fim.getMonth() - 1);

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

  // Agregação em janela (soma ou contagem dentro de cada bucket) — usada por
  // Corridas/Receita por granularidade. sumCol agrega SUM em vez de COUNT.
  private async windowedAgg(
    table: string,
    tenantId: string | undefined,
    buckets: { inicio: Date; fim: Date }[],
    opts: { sumCol?: string; statusFilter?: string } = {},
  ): Promise<number[]> {
    const starts = buckets.map((b) => b.inicio);
    const ends = buckets.map((b) => b.fim);
    const selectExpr = opts.sumCol ? `COALESCE(SUM(t.${opts.sumCol}),0)` : 'COUNT(*)';
    const statusClause = opts.statusFilter ? `AND t.status = '${opts.statusFilter}'` : '';
    const rows = await this.db.query(
      `SELECT idx, (SELECT ${selectExpr} FROM ${table} t
         WHERE t.created_at > b.inicio AND t.created_at <= b.fim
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
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const mesInicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

    const [motStats, passStats, online, corridasHojeRow, corridasMesRow, receitaRow] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.passageirosService.getStats(INTERNAL_REQUESTER, tenantId),
      this.trackingService.getDriversOnline(INTERNAL_REQUESTER, tenantId),
      this.db.query(
        `SELECT COUNT(*)::int as count FROM corridas WHERE created_at >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [hoje, tenantId ?? null],
      ),
      this.db.query(
        `SELECT COUNT(*)::int as count FROM corridas WHERE created_at >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [mesInicio, tenantId ?? null],
      ),
      this.db.query(
        `SELECT COALESCE(SUM(amount),0) as bruta, COALESCE(SUM(platform_fee),0) as liquida
         FROM payments WHERE status = 'APROVADO' AND created_at >= $1 AND ($2::uuid IS NULL OR tenant_id = $2)`,
        [mesInicio, tenantId ?? null],
      ),
    ]);

    let receitaPorFranquia: BarDatum[] = [];
    if (isMaster) {
      const rows = await this.db.query(
        `SELECT t.name as label, COALESCE(SUM(p.amount),0) as value
         FROM payments p JOIN tenants t ON t.id = p.tenant_id
         WHERE p.status = 'APROVADO' AND p.created_at >= $1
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
      receitaBruta: Number(receitaRow[0]?.bruta ?? 0),
      receitaLiquida: Number(receitaRow[0]?.liquida ?? 0),
      receitaPorFranquia,
    };
  }

  async getEvolucaoRede(tenantId: string | undefined, isMaster: boolean, periodo: PeriodoEvolucao): Promise<EvolucaoRedeData> {
    const { granularidade, quantidade } = this.configPeriodo(periodo);
    const buckets = this.gerarBuckets(granularidade, quantidade);
    const ends = buckets.map((b) => b.fim);

    const [motoristas, passageiros, cidades, franquias] = await Promise.all([
      this.cumulativeCounts('motoristas', tenantId, ends),
      this.cumulativeCounts('passageiros', tenantId, ends),
      this.cumulativeCounts('cities', tenantId, ends),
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
    if (granularidade === 'HORA') {
      const rows = await this.db.query(
        `SELECT EXTRACT(HOUR FROM created_at)::int AS hora, COUNT(*)::int AS value
         FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1)
         GROUP BY hora ORDER BY hora`,
        [tenantId ?? null],
      );
      return rows.map((r: any) => ({ label: `${r.hora}h`, value: Number(r.value), color: '#0055FF' })).filter((d: BarDatum) => d.value > 0);
    }
    const { g, quantidade } = granularidade === 'DIA' ? { g: 'DIA' as const, quantidade: 14 }
      : granularidade === 'SEMANA' ? { g: 'SEMANA' as const, quantidade: 12 }
      : { g: 'MES' as const, quantidade: 12 };
    const buckets = this.gerarBuckets(g, quantidade);
    const values = await this.windowedAgg('corridas', tenantId, buckets);
    return buckets.map((b, i) => ({ label: b.label, value: values[i] ?? 0, color: '#0055FF' }));
  }

  async getReceitaPorGranularidade(tenantId: string | undefined, granularidade: GranularidadeReceita): Promise<BarDatum[]> {
    const { g, quantidade } = granularidade === 'DIARIA' ? { g: 'DIA' as const, quantidade: 14 }
      : granularidade === 'SEMANAL' ? { g: 'SEMANA' as const, quantidade: 12 }
      : { g: 'MES' as const, quantidade: 12 };
    const buckets = this.gerarBuckets(g, quantidade);
    const values = await this.windowedAgg('payments', tenantId, buckets, { sumCol: 'amount', statusFilter: 'APROVADO' });
    return buckets.map((b, i) => ({ label: b.label, value: values[i] ?? 0, color: '#00C896' }));
  }

  async getCategoriasMaisUtilizadas(tenantId?: string): Promise<BarDatum[]> {
    const rows = await this.db.query(
      `SELECT v.categoria as categoria, COUNT(*)::int as value
       FROM corridas c JOIN veiculos v ON v.id = c.veiculo_id
       WHERE c.veiculo_id IS NOT NULL AND ($1::uuid IS NULL OR c.tenant_id = $1)
       GROUP BY v.categoria ORDER BY value DESC LIMIT 6`,
      [tenantId ?? null],
    );
    return rows.map((r: any) => ({ label: CATEGORIA_LABEL[r.categoria] ?? r.categoria, value: Number(r.value), color: '#F59E0B' }));
  }

  async getRankingFranquias(modo: ModoRanking): Promise<FranquiaRanking[]> {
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
         SELECT tenant_id, COUNT(*) as corridas, COALESCE(SUM(valor_total),0) as receita
         FROM corridas WHERE status = 'FINALIZADA' GROUP BY tenant_id
       ) corr ON corr.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COUNT(*) as motoristas FROM motoristas WHERE status = 'ATIVO' GROUP BY tenant_id
       ) mot ON mot.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COALESCE(SUM(valor_total),0) as receita FROM corridas
         WHERE status = 'FINALIZADA' AND created_at >= $1 GROUP BY tenant_id
       ) atual ON atual.tenant_id = t.id
       LEFT JOIN (
         SELECT tenant_id, COALESCE(SUM(valor_total),0) as receita FROM corridas
         WHERE status = 'FINALIZADA' AND created_at >= $2 AND created_at < $1 GROUP BY tenant_id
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
    const agora = new Date();
    const inicioMesAtual = new Date(agora.getFullYear(), agora.getMonth(), 1);
    const inicioMesAnterior = new Date(agora.getFullYear(), agora.getMonth() - 1, 1);

    const [row] = await this.db.query(
      `SELECT
         COALESCE(SUM(CASE WHEN created_at >= $1 THEN valor_total ELSE 0 END),0) as atual,
         COALESCE(SUM(CASE WHEN created_at >= $2 AND created_at < $1 THEN valor_total ELSE 0 END),0) as anterior
       FROM corridas
       WHERE status = 'FINALIZADA' AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicioMesAtual, inicioMesAnterior, tenantId ?? null],
    );

    const atual = Number(row?.atual ?? 0);
    const anterior = Number(row?.anterior ?? 0);
    return { atual, anterior, percentual: anterior > 0 ? ((atual - anterior) / anterior) * 100 : null };
  }

  async getResumoFinanceiro(tenantId?: string): Promise<ResumoFinanceiroData> {
    const hoje = new Date(); hoje.setHours(0, 0, 0, 0);
    const ontemInicio = new Date(hoje); ontemInicio.setDate(hoje.getDate() - 1);
    const mesInicio = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

    const [[row], corridasStats] = await Promise.all([
      this.db.query(
        `SELECT
           COALESCE(SUM(CASE WHEN created_at >= $1 THEN amount ELSE 0 END),0) as receita_mes,
           COALESCE(SUM(CASE WHEN created_at >= $2 AND created_at < $3 THEN amount ELSE 0 END),0) as receita_ontem,
           COALESCE(SUM(CASE WHEN created_at >= $3 THEN amount ELSE 0 END),0) as receita_hoje,
           COALESCE(AVG(amount),0) as ticket_medio
         FROM payments
         WHERE status = 'APROVADO' AND ($4::uuid IS NULL OR tenant_id = $4)`,
        [mesInicio, ontemInicio, hoje, tenantId ?? null],
      ),
      this.corridasService.getStats(tenantId),
    ]);

    return {
      receitaMes: Number(row?.receita_mes ?? 0),
      receitaOntem: Number(row?.receita_ontem ?? 0),
      receitaHoje: Number(row?.receita_hoje ?? 0),
      ticketMedio: Number(row?.ticket_medio ?? 0),
      receitaPorCorrida: corridasStats.finalizadas ? corridasStats.receitaTotal / corridasStats.finalizadas : 0,
    };
  }

  async getAlertas(tenantId: string | undefined, isMaster: boolean, ranking?: FranquiaRanking[]): Promise<AlertaInteligente[]> {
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
           (SELECT COUNT(*) FROM corridas WHERE created_at >= NOW() - INTERVAL '7 days' AND ($1::uuid IS NULL OR tenant_id = $1)) as recentes,
           (SELECT COUNT(*) FROM corridas WHERE created_at >= NOW() - INTERVAL '14 days' AND created_at < NOW() - INTERVAL '7 days' AND ($1::uuid IS NULL OR tenant_id = $1)) as anteriores`,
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

  async getAtividades(tenantId: string | undefined, isMaster: boolean): Promise<AtividadeRecente[]> {
    const [motoristas, cidades, tenants, contratos] = await Promise.all([
      this.db.query(
        `SELECT id, name, updated_at FROM motoristas WHERE status = 'ATIVO' AND ($1::uuid IS NULL OR tenant_id = $1) ORDER BY updated_at DESC LIMIT 5`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT id, name, created_at FROM cities WHERE ($1::uuid IS NULL OR tenant_id = $1) ORDER BY created_at DESC LIMIT 5`,
        [tenantId ?? null],
      ),
      isMaster
        ? this.db.query(`SELECT id, name, created_at FROM tenants WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5`)
        : Promise.resolve([]),
      this.db.query(
        `SELECT id, title, signed_at FROM contracts WHERE signed_at IS NOT NULL AND status = 'ATIVO' AND ($1::uuid IS NULL OR tenant_id = $1) ORDER BY signed_at DESC LIMIT 5`,
        [tenantId ?? null],
      ),
    ]);

    const itens: AtividadeRecente[] = [
      ...motoristas.map((m: any) => ({ id: `mot-${m.id}`, tipo: 'MOTORISTA', titulo: 'Novo Motorista Aprovado', descricao: m.name, dataHora: m.updated_at })),
      ...cidades.map((c: any) => ({ id: `cid-${c.id}`, tipo: 'CIDADE', titulo: 'Nova Cidade Ativada', descricao: c.name, dataHora: c.created_at })),
      ...tenants.map((t: any) => ({ id: `ten-${t.id}`, tipo: 'FRANQUIA', titulo: 'Nova Franquia Cadastrada', descricao: t.name, dataHora: t.created_at })),
      ...contratos.map((c: any) => ({ id: `con-${c.id}`, tipo: 'CONTRATO', titulo: 'Contrato Assinado', descricao: c.title, dataHora: c.signed_at })),
    ];

    return itens.sort((a, b) => new Date(b.dataHora).getTime() - new Date(a.dataHora).getTime()).slice(0, 15);
  }
}
