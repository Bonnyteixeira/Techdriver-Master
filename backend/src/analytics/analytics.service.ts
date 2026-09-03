import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { TrackingService } from '../tracking/tracking.service';
import { ControladoriaAggregationService } from '../controladoria/controladoria-aggregation.service';
import { Role } from '../roles/roles.enum';

// Chamada interna server-side (não vem de um requester HTTP autenticado): o
// `tenantId` já chega pra este service pré-resolvido/escopado pelo controller
// chamador, então usamos um requester "master" só para não re-filtrar aqui —
// exatamente o mesmo comportamento de antes de PassageirosService/TrackingService
// passarem a exigir um requester (RN-QA-010/RN-QA-009).
const INTERNAL_REQUESTER = { role: Role.MASTER_ADMIN, tenantId: undefined };

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

const CORES = { azul: '#0055FF', roxo: '#A855F7', verde: '#00C896', ambar: '#F59E0B', rosa: '#EC4899', ciano: '#06B6D4' };
const DIAS_SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

function toBarData(rows: { label: string; value: string | number }[], color: string, limite = 12): BarDatum[] {
  return rows.map((r) => ({ label: r.label, value: Number(r.value), color })).sort((a, b) => b.value - a.value).slice(0, limite);
}

// Analytics do painel — mesma filosofia do backend/src/dashboard: nunca busca
// listas inteiras para somar no navegador, tudo agregado via SQL (SUM/COUNT/
// AVG/GROUP BY). Screens que dependem de módulos ainda sem backend próprio
// (Corporativo, Marketing, Marketplace, Serviços Personalizados, Segurança)
// não têm equivalente aqui — continuam em analytics-mock.service.ts até esses
// módulos ganharem entidade real.
@Injectable()
export class AnalyticsService {
  constructor(
    @InjectRepository(Corrida)
    private readonly corridaRepo: Repository<Corrida>,
    private readonly motoristasService: MotoristasService,
    private readonly passageirosService: PassageirosService,
    private readonly trackingService: TrackingService,
    private readonly controladoriaAgg: ControladoriaAggregationService,
  ) {}

  private get db() {
    return this.corridaRepo.manager;
  }

  async getExecutivo(tenantId: string | undefined, isMaster: boolean) {
    const [motStats, passStats, online, totaisRow, porHora, porDia, receitaDia, formasPagamento, comparativoMensal, porCidade, porFranquia] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.passageirosService.getStats(INTERNAL_REQUESTER, tenantId),
      this.trackingService.getDriversOnline(INTERNAL_REQUESTER, tenantId),
      // Gate 10.5 (G105-08): UMA varredura de `corridas` para todos os agregados
      // de tabela inteira — total/hoje/mês/status/aceitas + tempo de espera +
      // duração média. Antes eram 3 SELECTs separados varrendo a mesma tabela
      // 3× (a 1M linhas/tenant isso pesava). GROUP BY (por hora/dia) fica fora.
      this.db.query(
        `SELECT
           COUNT(*)::int as total,
           COUNT(*) FILTER (WHERE created_at::date = CURRENT_DATE)::int as hoje,
           COUNT(*) FILTER (WHERE date_trunc('month', created_at) = date_trunc('month', now()))::int as mes,
           COUNT(*) FILTER (WHERE status = 'CANCELADA')::int as canceladas,
           COUNT(*) FILTER (WHERE status = 'FINALIZADA')::int as finalizadas,
           -- Gate 10 (G10-04): mesma definição de "aceita" do getOperacional().
           COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','BUSCANDO_MOTORISTA'))::int as aceitas,
           AVG(EXTRACT(EPOCH FROM (aceito_at - created_at)) / 60)
             FILTER (WHERE aceito_at IS NOT NULL AND EXTRACT(EPOCH FROM (aceito_at - created_at)) / 60 BETWEEN 0 AND 60) as espera_media,
           AVG(duracao_minutos) FILTER (WHERE status = 'FINALIZADA' AND duracao_minutos > 0) as duracao_media
         FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(
        // Gate 10.5: "distribuição por hora do dia" é um padrão — 365 dias
        // bastam e evitam varrer a tabela `corridas` inteira em escala nacional.
        `SELECT EXTRACT(HOUR FROM created_at)::text || 'h' as label, COUNT(*) as value
         FROM corridas WHERE created_at >= now() - interval '365 days' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT to_char(created_at, 'DD/MM') as label, COUNT(*) as value FROM corridas
         WHERE created_at >= now() - interval '14 days' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1, date_trunc('day', created_at) ORDER BY date_trunc('day', created_at)`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT to_char(created_at, 'DD/MM') as label, COALESCE(SUM(amount),0) as value FROM payments
         WHERE status = 'APROVADO' AND created_at >= now() - interval '14 days' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1, date_trunc('day', created_at) ORDER BY date_trunc('day', created_at)`,
        [tenantId ?? null],
      ),
      this.db.query(
        // Gate 10.5: distribuição de formas de pagamento — janela de 365 dias.
        `SELECT method as label, COUNT(*) as value FROM payments
         WHERE created_at >= now() - interval '365 days' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
      this.db.query(
        // Gate 10.5: só os últimos 6 meses interessam ao gráfico "comparativo
        // mensal" — a janela evita varrer `payments` inteira em escala nacional.
        `SELECT to_char(created_at, 'Mon/YY') as label, COALESCE(SUM(amount),0) as value FROM payments
         WHERE status = 'APROVADO' AND created_at >= now() - interval '7 months'
           AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1, date_trunc('month', created_at) ORDER BY date_trunc('month', created_at) DESC LIMIT 6`,
        [tenantId ?? null],
      ),
      isMaster ? this.db.query(
        `SELECT COALESCE(c.name, 'Não identificada') as label, COALESCE(SUM(p.amount),0) as value
         FROM payments p LEFT JOIN cities c ON c.tenant_id = p.tenant_id
         WHERE p.status = 'APROVADO' AND p.created_at >= now() - interval '12 months' GROUP BY 1`,
      ) : Promise.resolve([]),
      isMaster ? this.db.query(
        `SELECT t.name as label, COALESCE(SUM(p.amount),0) as value FROM payments p JOIN tenants t ON t.id = p.tenant_id
         WHERE p.status = 'APROVADO' AND p.created_at >= now() - interval '12 months' GROUP BY 1`,
      ) : Promise.resolve([]),
    ]);

    const totais = totaisRow[0] ?? {};
    const receitaRow = await this.db.query(
      `SELECT COALESCE(SUM(amount),0) as bruta, COALESCE(SUM(platform_fee),0) as liquida FROM payments
       WHERE status = 'APROVADO' AND ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null],
    );
    const receitaBruta = Number(receitaRow[0]?.bruta ?? 0);
    const receitaLiquida = Number(receitaRow[0]?.liquida ?? 0);
    const total = Number(totais.total ?? 0);
    const canceladas = Number(totais.canceladas ?? 0);
    const finalizadas = Number(totais.finalizadas ?? 0);
    const aceitas = Number(totais.aceitas ?? 0);

    return {
      corridasHoje: Number(totais.hoje ?? 0),
      corridasMes: Number(totais.mes ?? 0),
      motoristasAtivos: motStats.ativos,
      motoristasOnline: online.length,
      passageirosAtivos: passStats.ativos,
      receitaBruta,
      receitaLiquida,
      ticketMedio: finalizadas ? receitaBruta / finalizadas : 0,
      taxaAceitacao: total ? (aceitas / total) * 100 : 0,
      taxaCancelamento: total ? (canceladas / total) * 100 : 0,
      tempoMedioEspera: Number(totais.espera_media ?? 0),
      tempoMedioCorrida: Number(totais.duracao_media ?? 0),
      corridasPorHora: toBarData(porHora, CORES.azul, 24),
      corridasPorDia: toBarData(porDia, CORES.azul, 14),
      receitaPorDia: toBarData(receitaDia, CORES.verde, 14),
      receitaPorCidade: toBarData(porCidade, CORES.verde, 8),
      receitaPorFranquia: toBarData(porFranquia, CORES.roxo, 8),
      formasPagamento: toBarData(formasPagamento, CORES.ciano, 6),
      comparativoMensal: toBarData(comparativoMensal, CORES.azul, 6),
    };
  }

  async getOperacional(tenantId?: string) {
    const [statusRows, esperaRow, embarqueRow, duracaoRow, porHoraTotal, porHoraAceitas, motivoRows] = await Promise.all([
      this.db.query(
        `SELECT status, COUNT(*)::int as value FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1) GROUP BY status`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (aceito_at - created_at)) / 60) as media FROM corridas
         WHERE aceito_at IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1) AND EXTRACT(EPOCH FROM (aceito_at - created_at)) / 60 BETWEEN 0 AND 60`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT AVG(EXTRACT(EPOCH FROM (iniciado_at - aceito_at)) / 60) as media FROM corridas
         WHERE aceito_at IS NOT NULL AND iniciado_at IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1) AND EXTRACT(EPOCH FROM (iniciado_at - aceito_at)) / 60 BETWEEN 0 AND 60`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT AVG(duracao_minutos) as media FROM corridas WHERE status = 'FINALIZADA' AND duracao_minutos > 0 AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(`SELECT EXTRACT(HOUR FROM created_at)::int as hora, COUNT(*)::int as value FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`, [tenantId ?? null]),
      this.db.query(`SELECT EXTRACT(HOUR FROM created_at)::int as hora, COUNT(*)::int as value FROM corridas WHERE aceito_at IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`, [tenantId ?? null]),
      this.db.query(
        `SELECT cancelamento_motivo as label, COUNT(*)::int as value FROM corridas
         WHERE status = 'CANCELADA' AND cancelamento_motivo IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
    ]);

    const STATUS_LABEL: Record<string, string> = {
      SOLICITADA: 'Solicitada', BUSCANDO_MOTORISTA: 'Buscando Motorista', MOTORISTA_ACEITO: 'Motorista Aceito',
      MOTORISTA_A_CAMINHO: 'A Caminho', MOTORISTA_CHEGOU: 'Chegou', EM_ANDAMENTO: 'Em Andamento', FINALIZADA: 'Finalizada', CANCELADA: 'Cancelada',
    };
    const MOTIVO_LABEL: Record<string, string> = {
      PASSAGEIRO_CANCELOU: 'Passageiro cancelou', MOTORISTA_CANCELOU: 'Motorista cancelou', TEMPO_ESGOTADO: 'Tempo esgotado',
      PROBLEMA_TECNICO: 'Problema técnico', MOTORISTA_NAO_ENCONTRADO: 'Motorista não encontrado',
    };

    const statusMap = new Map(statusRows.map((r: any) => [r.status, Number(r.value)]));
    const total = statusRows.reduce((acc: number, r: any) => acc + Number(r.value), 0);
    const canceladas = Number(statusMap.get('CANCELADA') ?? 0);
    const finalizadas = Number(statusMap.get('FINALIZADA') ?? 0);
    const aceitas = statusRows.reduce((acc: number, r: any) => acc + (r.status !== 'SOLICITADA' && r.status !== 'BUSCANDO_MOTORISTA' ? Number(r.value) : 0), 0);

    const totalPorHora = new Map<number, number>(porHoraTotal.map((r: any) => [r.hora, Number(r.value)]));
    const aceitasPorHora = new Map<number, number>(porHoraAceitas.map((r: any) => [r.hora, Number(r.value)]));
    const aceitacaoPorHora: BarDatum[] = Array.from({ length: 24 }).map((_, h) => {
      const t = Number(totalPorHora.get(h) ?? 0);
      const a = Number(aceitasPorHora.get(h) ?? 0);
      return { label: `${h}h`, value: t ? Math.round((a / t) * 100) : 0, color: CORES.azul };
    }).filter((d) => (totalPorHora.get(Number(d.label.replace('h', ''))) ?? 0) > 0);

    return {
      solicitadas: total,
      aceitas,
      concluidas: finalizadas,
      canceladas,
      tempoAtendimento: Number(esperaRow[0]?.media ?? 0),
      tempoEspera: Number(embarqueRow[0]?.media ?? 0),
      tempoMedioViagem: Number(duracaoRow[0]?.media ?? 0),
      fluxoOperacional: toBarData(statusRows.map((r: any) => ({ label: STATUS_LABEL[r.status] ?? r.status, value: r.value })), CORES.azul, 8),
      aceitacaoPorHora,
      cancelamentosPorMotivo: toBarData(motivoRows.map((r: any) => ({ label: MOTIVO_LABEL[r.label] ?? r.label, value: r.value })), CORES.rosa, 6),
    };
  }

  async getMotoristas(tenantId?: string) {
    const [motStats, online, topFaturamento, topCorridas, topAvaliacoes, avaliacaoRow, aceitacaoRow] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.trackingService.getDriversOnline(INTERNAL_REQUESTER, tenantId),
      this.db.query(
        `SELECT m.name as label, COALESCE(SUM(c.valor_motorista),0) as value FROM corridas c JOIN motoristas m ON m.id = c.motorista_id
         WHERE c.status = 'FINALIZADA' AND ($1::uuid IS NULL OR c.tenant_id = $1) GROUP BY m.id, m.name ORDER BY value DESC LIMIT 8`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT m.name as label, COUNT(*)::int as value FROM corridas c JOIN motoristas m ON m.id = c.motorista_id
         WHERE c.status = 'FINALIZADA' AND ($1::uuid IS NULL OR c.tenant_id = $1) GROUP BY m.id, m.name ORDER BY value DESC LIMIT 8`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT name as label, rating as value FROM motoristas WHERE rating > 0 AND deleted_at IS NULL AND ($1::uuid IS NULL OR tenant_id = $1) ORDER BY rating DESC LIMIT 8`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT AVG(rating) as media FROM motoristas WHERE rating > 0 AND deleted_at IS NULL AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT COUNT(*)::int as total, COUNT(*) FILTER (WHERE status = 'CANCELADA')::int as canceladas
         FROM corridas WHERE motorista_id IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
    ]);

    const total = Number(aceitacaoRow[0]?.total ?? 0);
    const canceladas = Number(aceitacaoRow[0]?.canceladas ?? 0);

    return {
      ativos: motStats.ativos,
      inativos: motStats.total - motStats.ativos,
      online: online.length,
      taxaAceitacao: total ? ((total - canceladas) / total) * 100 : 0,
      taxaCancelamento: total ? (canceladas / total) * 100 : 0,
      avaliacaoMedia: Number(avaliacaoRow[0]?.media ?? 0),
      topFaturamento: toBarData(topFaturamento, CORES.verde, 8),
      topCorridas: toBarData(topCorridas, CORES.azul, 8),
      topAvaliacoes: toBarData(topAvaliacoes, CORES.ambar, 8),
    };
  }

  async getPassageiros(tenantId?: string) {
    const [passStats, ticketRow, crescimentoRows, faixaRows] = await Promise.all([
      this.passageirosService.getStats(INTERNAL_REQUESTER, tenantId),
      // Gate 10 (G10-04): ticket médio = MESMA fórmula do Dashboard Executivo
      // (receita aprovada ÷ corridas finalizadas) — um único número em toda a
      // plataforma, não "AVG(valor_total)" numa tela e "receita/finalizadas" noutra.
      this.db.query(
        `SELECT
           (SELECT COALESCE(SUM(amount),0) FROM payments WHERE status = 'APROVADO' AND ($1::uuid IS NULL OR tenant_id = $1)) as receita,
           (SELECT COUNT(*) FROM corridas WHERE status = 'FINALIZADA' AND ($1::uuid IS NULL OR tenant_id = $1)) as finalizadas`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT to_char(created_at, 'Mon/YY') as label, COUNT(*) as value FROM passageiros
         WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1, date_trunc('month', created_at) ORDER BY date_trunc('month', created_at) DESC LIMIT 6`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT CASE
           WHEN qtd = 1 THEN '1 corrida'
           WHEN qtd BETWEEN 2 AND 5 THEN '2-5 corridas'
           WHEN qtd BETWEEN 6 AND 15 THEN '6-15 corridas'
           ELSE '16+ corridas' END as label, COUNT(*)::int as value
         FROM (
           SELECT passageiro_id, COUNT(*) as qtd FROM corridas
           WHERE status = 'FINALIZADA' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY passageiro_id
         ) x GROUP BY 1`,
        [tenantId ?? null],
      ),
    ]);

    const novosRow = await this.db.query(
      `SELECT COUNT(*)::int as total FROM passageiros WHERE deleted_at IS NULL AND date_trunc('month', created_at) = date_trunc('month', now()) AND ($1::uuid IS NULL OR tenant_id = $1)`,
      [tenantId ?? null],
    );

    const ticketFin = Number(ticketRow[0]?.finalizadas ?? 0);
    return {
      ativos: passStats.ativos,
      novosCadastros: Number(novosRow[0]?.total ?? 0),
      inativos: passStats.total - passStats.ativos,
      ticketMedio: ticketFin ? Number(ticketRow[0]?.receita ?? 0) / ticketFin : 0,
      crescimentoBase: toBarData(crescimentoRows, CORES.azul, 6),
      frequenciaUso: toBarData(faixaRows, CORES.roxo, 4),
    };
  }

  async getFranquias() {
    const [tenants, corridasPorFranquia, motoristasPorFranquia, passageirosPorFranquia, receitaPorFranquia] = await Promise.all([
      this.db.query(`SELECT id, name FROM tenants WHERE deleted_at IS NULL`),
      this.db.query(`SELECT t.name as label, COUNT(c.id)::int as value FROM tenants t LEFT JOIN corridas c ON c.tenant_id = t.id WHERE t.deleted_at IS NULL GROUP BY t.id, t.name`),
      this.db.query(`SELECT t.name as label, COUNT(m.id)::int as value FROM tenants t LEFT JOIN motoristas m ON m.tenant_id = t.id AND m.deleted_at IS NULL WHERE t.deleted_at IS NULL GROUP BY t.id, t.name`),
      this.db.query(`SELECT t.name as label, COUNT(p.id)::int as value FROM tenants t LEFT JOIN passageiros p ON p.tenant_id = t.id AND p.deleted_at IS NULL WHERE t.deleted_at IS NULL GROUP BY t.id, t.name`),
      this.db.query(`SELECT t.name as label, COALESCE(SUM(pg.amount),0) as value FROM tenants t LEFT JOIN payments pg ON pg.tenant_id = t.id AND pg.status = 'APROVADO' WHERE t.deleted_at IS NULL GROUP BY t.id, t.name`),
    ]);

    return {
      franquiasAtivas: tenants.length,
      receitaPorFranquia: toBarData(receitaPorFranquia, CORES.verde, 10),
      corridasPorFranquia: toBarData(corridasPorFranquia, CORES.azul, 10),
      motoristasPorFranquia: toBarData(motoristasPorFranquia, CORES.ciano, 10),
      passageirosPorFranquia: toBarData(passageirosPorFranquia, CORES.roxo, 10),
    };
  }

  async getComparativos() {
    const franquias = await this.getFranquias();
    const receita = new Map(franquias.receitaPorFranquia.map((d) => [d.label, d.value]));
    const corridas = new Map(franquias.corridasPorFranquia.map((d) => [d.label, d.value]));
    const motoristas = new Map(franquias.motoristasPorFranquia.map((d) => [d.label, d.value]));
    const passageiros = new Map(franquias.passageirosPorFranquia.map((d) => [d.label, d.value]));
    const nomes = new Set([...receita.keys(), ...corridas.keys(), ...motoristas.keys(), ...passageiros.keys()]);
    // Gate 10 (G10-08): o ranking é decidido AQUI (backend é a autoridade),
    // não por um `.sort()` no frontend que poderia ser adulterado. Receita
    // desc, corridas desc como desempate, nome asc como último critério estável.
    return Array.from(nomes)
      .map((nome) => ({
        nome,
        corridas: corridas.get(nome) ?? 0,
        receita: receita.get(nome) ?? 0,
        motoristas: motoristas.get(nome) ?? 0,
        passageiros: passageiros.get(nome) ?? 0,
      }))
      .sort((a, b) => b.receita - a.receita || b.corridas - a.corridas || a.nome.localeCompare(b.nome));
  }

  // Só a fatia com dado real (Corporativo, Marketing, Marketplace, Serviços
  // Personalizados, Segurança continuam fora — sem entidade própria ainda).
  //
  // Gate 10.5 (G105-01, CRÍTICO): `receitaPorFranquia`/`receitaPorCidade` eram
  // consultas de REDE INTEIRA sem filtro de tenant, retornadas pra QUALQUER
  // papel de franquia (o frontend só escondia com `rede.isMaster`). Um
  // TENANT_ADMIN via `GET /analytics/financeiro` recebia a receita de todas as
  // outras franquias e de todas as cidades no payload. Agora são gated por
  // `isMaster` (mesmo padrão de `getExecutivo`), e limitadas a 12 meses pra
  // não varrerem a tabela `payments` inteira em escala nacional.
  async getFinanceiroReal(tenantId?: string, isMaster = false) {
    const [receitaRow, receitaMensal, receitaPorFranquia, receitaPorCidade] = await Promise.all([
      this.db.query(
        `SELECT COALESCE(SUM(amount),0) as bruta, COALESCE(SUM(platform_fee),0) as liquida FROM payments
         WHERE status = 'APROVADO' AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT to_char(created_at, 'Mon/YY') as label, COALESCE(SUM(amount),0) as value FROM payments
         WHERE status = 'APROVADO' AND created_at >= now() - interval '12 months'
           AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1, date_trunc('month', created_at) ORDER BY date_trunc('month', created_at) DESC LIMIT 6`,
        [tenantId ?? null],
      ),
      isMaster ? this.db.query(
        `SELECT t.name as label, COALESCE(SUM(p.amount),0) as value FROM payments p JOIN tenants t ON t.id = p.tenant_id
         WHERE p.status = 'APROVADO' AND p.created_at >= now() - interval '12 months' GROUP BY 1`,
      ) : Promise.resolve([]),
      isMaster ? this.db.query(
        `SELECT COALESCE(c.name, 'Não identificada') as label, COALESCE(SUM(p.amount),0) as value
         FROM payments p LEFT JOIN cities c ON c.tenant_id = p.tenant_id
         WHERE p.status = 'APROVADO' AND p.created_at >= now() - interval '12 months' GROUP BY 1`,
      ) : Promise.resolve([]),
    ]);

    const receitaBruta = Number(receitaRow[0]?.bruta ?? 0);
    const receitaLiquida = Number(receitaRow[0]?.liquida ?? 0);

    // Gate 10 (G10-03): DRE do mês corrente vem do MOTOR OFICIAL da Controladoria
    // (mesmo `dreTenant`/`dreMatriz` que alimenta GET /controladoria/dre e o
    // snapshot de fechamento). Zero cálculo no frontend, zero mock. `receitaBruta`
    // acima é o volume transacptável (GMV, SUM payments) — conceito diferente da
    // "receita da plataforma" da DRE (comissão retida + assinatura + diária).
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;
    const dreRaw = tenantId
      ? await this.controladoriaAgg.dreTenant(tenantId, ano, mes, 'competencia')
      : await this.controladoriaAgg.dreMatriz(ano, mes, 'competencia');

    return {
      receitaBruta,
      receitaLiquida,
      receitaMensal: toBarData(receitaMensal, CORES.azul, 6),
      receitaPorFranquia: toBarData(receitaPorFranquia, CORES.roxo, 8),
      receitaPorCidade: toBarData(receitaPorCidade, CORES.verde, 8),
      dre: {
        periodo: dreRaw.periodo,
        regime: dreRaw.regime,
        escopo: dreRaw.escopo,
        receitaBrutaPlataforma: dreRaw.receitaBruta,
        impostos: dreRaw.impostos,
        estornos: dreRaw.estornos,
        deducoes: dreRaw.deducoes,
        receitaLiquida: dreRaw.receitaLiquida,
        custos: dreRaw.custos,
        despesas: dreRaw.despesas,
        resultadoOperacional: dreRaw.resultadoOperacional,
        margemOperacional: dreRaw.margemOperacional,
        aliquotaImpostos: dreRaw.aliquotaImpostos,
        linhas: dreRaw.linhas,
      },
    };
  }

  // Só a fatia com dado real — agendadas/corporativas/serviços personalizados
  // continuam fora (sem entidade própria ainda).
  async getCorridasReal(tenantId?: string) {
    const [totaisRow, formaPagamento, porHorario, porDiaSemana] = await Promise.all([
      this.db.query(
        `SELECT COUNT(*)::int as total, COUNT(*) FILTER (WHERE status = 'FINALIZADA')::int as concluidas, COUNT(*) FILTER (WHERE status = 'CANCELADA')::int as canceladas
         FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT pagamento_metodo as label, COUNT(*)::int as value FROM corridas WHERE pagamento_metodo IS NOT NULL AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT EXTRACT(HOUR FROM created_at)::text || 'h' as label, COUNT(*) as value FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT EXTRACT(DOW FROM created_at)::int as dow, COUNT(*)::int as value FROM corridas WHERE ($1::uuid IS NULL OR tenant_id = $1) GROUP BY 1`,
        [tenantId ?? null],
      ),
    ]);

    const porDiaSemanaMap = new Map(porDiaSemana.map((r: any) => [r.dow, Number(r.value)]));
    return {
      total: Number(totaisRow[0]?.total ?? 0),
      concluidas: Number(totaisRow[0]?.concluidas ?? 0),
      canceladas: Number(totaisRow[0]?.canceladas ?? 0),
      porFormaPagamento: toBarData(formaPagamento, CORES.ciano, 6),
      porHorario: toBarData(porHorario, CORES.azul, 24),
      porDiaSemana: DIAS_SEMANA.map((d, i) => ({ label: d, value: Number(porDiaSemanaMap.get(i) ?? 0), color: CORES.roxo })),
    };
  }
}
