import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida } from '../corridas/entities/corrida.entity';
import { MotoristasService } from '../motoristas/motoristas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { TrackingService } from '../tracking/tracking.service';
import { ControladoriaAggregationService } from '../controladoria/controladoria-aggregation.service';
import { ControladoriaSnapshotService } from '../controladoria/controladoria-snapshot.service';
import { AnalyticsRollupService } from './analytics-rollup.service';
import { AnalyticsLiveSnapshotService } from './analytics-live-snapshot.service';
import { ReadReplicaService } from '../common/database/read-replica.service';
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
    private readonly controladoriaSnapshot: ControladoriaSnapshotService,
    private readonly rollup: AnalyticsRollupService,
    private readonly liveSnapshot: AnalyticsLiveSnapshotService,
    private readonly replica: ReadReplicaService,
  ) {}

  private get db() {
    return this.corridaRepo.manager;
  }

  // FASE 6 — leituras de dashboard na réplica (fallback master sem DB_REPLICA_HOST)
  private get read() {
    return this.replica;
  }

  private hoje(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // Gate 12.1 — o "dia corrente" NÃO é mais lido ao vivo nos dashboards
  // críticos: vem de analytics_live_snapshot (job a cada 30s). 1 leitura
  // indexada (franquia) ou 1 SUM sobre ~500 linhas (rede), + os contadores
  // operacionais (motoristas ativos/online, passageiros ativos) que antes
  // vinham de fan-out para 3 services.
  private async hojeAoVivo(tenantId?: string) {
    return this.liveSnapshot.get(tenantId);
  }

  // Recompute AO VIVO do dia corrente, direto de corridas/payments. NÃO usado
  // no caminho quente — é a referência de reconciliação: os harnesses conferem
  // que analytics_live_snapshot bate EXATAMENTE com isto.
  async hojeAoVivoDireto(tenantId?: string) {
    const [cor] = await this.db.query(
      `SELECT
         COUNT(*)::int total,
         COUNT(*) FILTER (WHERE status='FINALIZADA')::int fin,
         COUNT(*) FILTER (WHERE status='CANCELADA')::int can,
         COUNT(*) FILTER (WHERE status NOT IN ('SOLICITADA','AGUARDANDO_PAGAMENTO','BUSCANDO_MOTORISTA'))::int aceitas,
         COUNT(*) FILTER (WHERE motorista_id IS NOT NULL)::int com_mot,
         COALESCE(SUM(EXTRACT(EPOCH FROM (aceito_at - created_at))/60)
           FILTER (WHERE aceito_at IS NOT NULL AND EXTRACT(EPOCH FROM (aceito_at - created_at))/60 BETWEEN 0 AND 60),0) espera_soma,
         COUNT(*) FILTER (WHERE aceito_at IS NOT NULL AND EXTRACT(EPOCH FROM (aceito_at - created_at))/60 BETWEEN 0 AND 60)::int espera_cnt,
         COALESCE(SUM(EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60)
           FILTER (WHERE aceito_at IS NOT NULL AND iniciado_at IS NOT NULL AND EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60 BETWEEN 0 AND 60),0) embarque_soma,
         COUNT(*) FILTER (WHERE aceito_at IS NOT NULL AND iniciado_at IS NOT NULL AND EXTRACT(EPOCH FROM (iniciado_at - aceito_at))/60 BETWEEN 0 AND 60)::int embarque_cnt,
         COALESCE(SUM(duracao_minutos) FILTER (WHERE status='FINALIZADA' AND duracao_minutos > 0),0) viagem_soma,
         COUNT(*) FILTER (WHERE status='FINALIZADA' AND duracao_minutos > 0)::int viagem_cnt
       FROM corridas WHERE created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2)`,
      [this.hoje(), tenantId ?? null],
    );
    const [statusRows, horaRows, motivoRows, metodoRows, pay, formaRows] = await Promise.all([
      this.db.query(`SELECT status::text s, COUNT(*)::int n FROM corridas WHERE created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY 1`, [this.hoje(), tenantId ?? null]),
      this.db.query(`SELECT EXTRACT(HOUR FROM created_at)::int h, COUNT(*)::int total, COUNT(*) FILTER (WHERE aceito_at IS NOT NULL)::int aceitas FROM corridas WHERE created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY 1`, [this.hoje(), tenantId ?? null]),
      this.db.query(`SELECT cancelamento_motivo::text m, COUNT(*)::int n FROM corridas WHERE status='CANCELADA' AND cancelamento_motivo IS NOT NULL AND created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY 1`, [this.hoje(), tenantId ?? null]),
      this.db.query(`SELECT pagamento_metodo::text m, COUNT(*)::int n FROM corridas WHERE pagamento_metodo IS NOT NULL AND created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY 1`, [this.hoje(), tenantId ?? null]),
      this.db.query(`SELECT COALESCE(SUM(amount),0) bruta, COALESCE(SUM(platform_fee),0) liquida FROM payments WHERE status='APROVADO' AND created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2)`, [this.hoje(), tenantId ?? null]),
      this.db.query(`SELECT method::text m, COUNT(*)::int n FROM payments WHERE created_at >= $1::date AND ($2::uuid IS NULL OR tenant_id = $2) GROUP BY 1`, [this.hoje(), tenantId ?? null]),
    ]);
    const obj = (rows: any[], k = 'm', v = 'n') => Object.fromEntries(rows.map((r) => [r[k], Number(r[v])]));
    const porHora: Record<string, { total: number; aceitas: number }> = {};
    for (const r of horaRows) porHora[r.h] = { total: Number(r.total), aceitas: Number(r.aceitas) };
    return {
      total: Number(cor?.total ?? 0), finalizadas: Number(cor?.fin ?? 0), canceladas: Number(cor?.can ?? 0),
      aceitas: Number(cor?.aceitas ?? 0), comMotorista: Number(cor?.com_mot ?? 0),
      receitaBruta: Number(pay?.[0]?.bruta ?? 0), receitaLiquida: Number(pay?.[0]?.liquida ?? 0),
      esperaSoma: Number(cor?.espera_soma ?? 0), esperaCount: Number(cor?.espera_cnt ?? 0),
      embarqueSoma: Number(cor?.embarque_soma ?? 0), embarqueCount: Number(cor?.embarque_cnt ?? 0),
      viagemSoma: Number(cor?.viagem_soma ?? 0), viagemCount: Number(cor?.viagem_cnt ?? 0),
      porStatus: obj(statusRows, 's', 'n'), porHora,
      cancelamentoMotivos: obj(motivoRows), porMetodoCorrida: obj(metodoRows), porFormaPagamento: obj(formaRows),
    };
  }

  private mescla(a: Record<string, number> = {}, b: Record<string, number> = {}): Record<string, number> {
    const out = { ...a };
    for (const [k, v] of Object.entries(b)) out[k] = (out[k] ?? 0) + Number(v);
    return out;
  }

  // Gate 12.1 — ROLLUP (histórico) + LIVE SNAPSHOT (dia corrente + contadores).
  // ZERO fan-out: motoristas ativos/online e passageiros ativos vêm do
  // analytics_live_snapshot, não mais de MotoristasService/PassageirosService/
  // TrackingService. Nenhum full scan, nenhum COUNT(*), nenhuma chamada cruzada.
  async getExecutivo(tenantId: string | undefined, isMaster: boolean) {
    const [hist, hoje, cidadeFranquia] = await Promise.all([
      this.rollup.somaHistorico(tenantId),
      this.hojeAoVivo(tenantId),
      isMaster ? this.receitaCidadeFranquiaDoRollup() : Promise.resolve({ cidade: [], franquia: [] }),
    ]);
    const mes = { total: hist.mesTotal, finalizadas: hist.mesFinalizadas, canceladas: hist.mesCanceladas };

    const total = hist.total + hoje.total;
    const finalizadas = hist.finalizadas + hoje.finalizadas;
    const canceladas = hist.canceladas + hoje.canceladas;
    const aceitas = hist.aceitas + hoje.aceitas;
    const receitaBruta = hist.receitaBruta + hoje.receitaBruta;
    const receitaLiquida = hist.receitaLiquida + hoje.receitaLiquida;
    const esperaCount = hist.esperaCount + hoje.esperaCount;
    const viagemCount = hist.viagemCount + hoje.viagemCount;

    const diaHojeLabel = new Date().toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
    const mesHojeLabel = new Date().toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '').replace(/^\w/, (c) => c.toUpperCase());

    const porHora = this.mesclaHora(hist.porHora, hoje.porHora);

    return {
      corridasHoje: hoje.total,
      corridasMes: mes.total + hoje.total,
      motoristasAtivos: hoje.motoristasAtivos,
      motoristasOnline: hoje.motoristasOnline,
      passageirosAtivos: hoje.passageirosAtivos,
      receitaBruta,
      receitaLiquida,
      ticketMedio: finalizadas ? receitaBruta / finalizadas : 0,
      taxaAceitacao: total ? (aceitas / total) * 100 : 0,
      taxaCancelamento: total ? (canceladas / total) * 100 : 0,
      tempoMedioEspera: esperaCount ? (hist.esperaSoma + hoje.esperaSoma) / esperaCount : 0,
      tempoMedioCorrida: viagemCount ? (hist.viagemSoma + hoje.viagemSoma) / viagemCount : 0,
      corridasPorHora: toBarData(Object.entries(porHora).map(([h, v]) => ({ label: `${h}h`, value: v.total })), CORES.azul, 24),
      corridasPorDia: toBarData([...hist.corridasPorDia.map((d) => ({ label: d.dia, value: d.total })), { label: diaHojeLabel, value: hoje.total }], CORES.azul, 14),
      receitaPorDia: toBarData([...hist.receitaPorDia.map((d) => ({ label: d.dia, value: d.valor })), { label: diaHojeLabel, value: hoje.receitaBruta }], CORES.verde, 14),
      receitaPorCidade: toBarData(cidadeFranquia.cidade, CORES.verde, 8),
      receitaPorFranquia: toBarData(cidadeFranquia.franquia, CORES.roxo, 8),
      formasPagamento: toBarData(Object.entries(this.mescla(hist.porFormaPagamento, hoje.porFormaPagamento)).map(([label, value]) => ({ label, value })), CORES.ciano, 6),
      comparativoMensal: toBarData([...hist.receitaPorMes.map((m) => ({ label: m.mes, value: m.valor })), { label: mesHojeLabel, value: hoje.receitaBruta }].reduce((acc: { label: string; value: number }[], cur) => {
        const ex = acc.find((a) => a.label === cur.label);
        if (ex) ex.value += cur.value; else acc.push({ ...cur });
        return acc;
      }, []), CORES.azul, 6),
    };
  }

  private mesclaHora(a: Record<string, { total: number; aceitas: number }> = {}, b: Record<string, { total: number; aceitas: number }> = {}): Record<string, { total: number; aceitas: number }> {
    const out: Record<string, { total: number; aceitas: number }> = {};
    for (const [k, v] of Object.entries(a)) out[k] = { total: v.total, aceitas: v.aceitas };
    for (const [k, v] of Object.entries(b)) out[k] = { total: (out[k]?.total ?? 0) + v.total, aceitas: (out[k]?.aceitas ?? 0) + v.aceitas };
    return out;
  }

  // receita por cidade / por franquia (rede) — do rollup + join a cities/tenants.
  private async receitaCidadeFranquiaDoRollup(): Promise<{ cidade: { label: string; value: number }[]; franquia: { label: string; value: number }[] }> {
    const hoje = this.hoje();
    const [cidade, franquia] = await Promise.all([
      this.read.query(
        `SELECT COALESCE(c.name, 'Não identificada') label, COALESCE(SUM(r.receita_bruta),0) value
         FROM analytics_rollup_diario r LEFT JOIN cities c ON c.tenant_id = r.tenant_id
         WHERE r.dia < $1::date GROUP BY 1`, [hoje]),
      this.read.query(
        `SELECT t.name label, COALESCE(SUM(r.receita_bruta),0) value
         FROM analytics_rollup_diario r JOIN tenants t ON t.id = r.tenant_id
         WHERE r.dia < $1::date GROUP BY 1`, [hoje]),
    ]);
    return {
      cidade: cidade.map((x: any) => ({ label: x.label, value: Number(x.value) })),
      franquia: franquia.map((x: any) => ({ label: x.label, value: Number(x.value) })),
    };
  }

  // Gate 11 — ROLLUP + DIA ATUAL.
  async getOperacional(tenantId?: string) {
    const [hist, hoje] = await Promise.all([this.rollup.somaHistorico(tenantId), this.hojeAoVivo(tenantId)]);

    const STATUS_LABEL: Record<string, string> = {
      SOLICITADA: 'Solicitada', AGUARDANDO_PAGAMENTO: 'Aguardando Pagamento', BUSCANDO_MOTORISTA: 'Buscando Motorista', MOTORISTA_ACEITO: 'Motorista Aceito',
      MOTORISTA_A_CAMINHO: 'A Caminho', MOTORISTA_CHEGOU: 'Chegou', EM_ANDAMENTO: 'Em Andamento', FINALIZADA: 'Finalizada', CANCELADA: 'Cancelada',
    };
    const MOTIVO_LABEL: Record<string, string> = {
      PASSAGEIRO_CANCELOU: 'Passageiro cancelou', MOTORISTA_CANCELOU: 'Motorista cancelou', TEMPO_ESGOTADO: 'Tempo esgotado',
      PROBLEMA_TECNICO: 'Problema técnico', MOTORISTA_NAO_ENCONTRADO: 'Motorista não encontrado',
    };

    const porStatus = this.mescla(hist.porStatus, hoje.porStatus);
    const total = Object.values(porStatus).reduce((a, b) => a + b, 0);
    const canceladas = hist.canceladas + hoje.canceladas;
    const finalizadas = hist.finalizadas + hoje.finalizadas;
    const aceitas = hist.aceitas + hoje.aceitas;
    const esperaCount = hist.esperaCount + hoje.esperaCount;
    const embarqueCount = hist.embarqueCount + hoje.embarqueCount;
    const viagemCount = hist.viagemCount + hoje.viagemCount;

    const porHora = this.mesclaHora(hist.porHora, hoje.porHora);
    const aceitacaoPorHora: BarDatum[] = Object.entries(porHora)
      .map(([h, v]) => ({ label: `${h}h`, value: v.total ? Math.round((v.aceitas / v.total) * 100) : 0, color: CORES.azul, _t: v.total }))
      .filter((d) => d._t > 0)
      .sort((a, b) => Number(a.label.replace('h', '')) - Number(b.label.replace('h', '')))
      .map(({ _t, ...rest }) => rest);

    return {
      solicitadas: total,
      aceitas,
      concluidas: finalizadas,
      canceladas,
      tempoAtendimento: esperaCount ? (hist.esperaSoma + hoje.esperaSoma) / esperaCount : 0,
      tempoEspera: embarqueCount ? (hist.embarqueSoma + hoje.embarqueSoma) / embarqueCount : 0,
      tempoMedioViagem: viagemCount ? (hist.viagemSoma + hoje.viagemSoma) / viagemCount : 0,
      fluxoOperacional: toBarData(Object.entries(porStatus).map(([s, v]) => ({ label: STATUS_LABEL[s] ?? s, value: v })), CORES.azul, 8),
      aceitacaoPorHora,
      cancelamentosPorMotivo: toBarData(Object.entries(this.mescla(hist.cancelamentoMotivos, hoje.cancelamentoMotivos)).map(([m, v]) => ({ label: MOTIVO_LABEL[m] ?? m, value: v })), CORES.rosa, 6),
    };
  }

  // Gate 11 — rankings e taxas de motorista são por-motorista (não cabem no
  // rollup diário) → janela de 90 dias (performance recente da frota), que evita
  // varredura da tabela `corridas` inteira em escala nacional.
  async getMotoristas(tenantId?: string) {
    const [motStats, online, topFaturamento, topCorridas, topAvaliacoes, avaliacaoRow, aceitacaoRow] = await Promise.all([
      this.motoristasService.getStats(tenantId),
      this.trackingService.getDriversOnline(INTERNAL_REQUESTER, tenantId),
      this.db.query(
        `SELECT m.name as label, COALESCE(SUM(c.valor_motorista),0) as value FROM corridas c JOIN motoristas m ON m.id = c.motorista_id
         WHERE c.status = 'FINALIZADA' AND c.created_at >= now() - interval '90 days' AND ($1::uuid IS NULL OR c.tenant_id = $1) GROUP BY m.id, m.name ORDER BY value DESC LIMIT 8`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT m.name as label, COUNT(*)::int as value FROM corridas c JOIN motoristas m ON m.id = c.motorista_id
         WHERE c.status = 'FINALIZADA' AND c.created_at >= now() - interval '90 days' AND ($1::uuid IS NULL OR c.tenant_id = $1) GROUP BY m.id, m.name ORDER BY value DESC LIMIT 8`,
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
         FROM corridas WHERE motorista_id IS NOT NULL AND created_at >= now() - interval '90 days' AND ($1::uuid IS NULL OR tenant_id = $1)`,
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

  // Gate 11 — ticketMedio (receita/finalizadas) vem do ROLLUP + hoje.
  // frequenciaUso é por-passageiro (não cabe no rollup diário) → janela de 90
  // dias, que é o comportamento de "recência de uso" que a tela quer.
  async getPassageiros(tenantId?: string) {
    const [passStats, hist, hoje, crescimentoRows, faixaRows, novosRow] = await Promise.all([
      this.passageirosService.getStats(INTERNAL_REQUESTER, tenantId),
      this.rollup.somaHistorico(tenantId),
      this.hojeAoVivo(tenantId),
      this.db.query(
        `SELECT to_char(created_at, 'Mon/YY') as label, COUNT(*) as value FROM passageiros
         WHERE deleted_at IS NULL AND created_at >= now() - interval '7 months' AND ($1::uuid IS NULL OR tenant_id = $1)
         GROUP BY 1, date_trunc('month', created_at) ORDER BY date_trunc('month', created_at) DESC LIMIT 6`,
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
           WHERE status = 'FINALIZADA' AND created_at >= now() - interval '90 days' AND ($1::uuid IS NULL OR tenant_id = $1) GROUP BY passageiro_id
         ) x GROUP BY 1`,
        [tenantId ?? null],
      ),
      this.db.query(
        `SELECT COUNT(*)::int as total FROM passageiros WHERE deleted_at IS NULL AND date_trunc('month', created_at) = date_trunc('month', now()) AND ($1::uuid IS NULL OR tenant_id = $1)`,
        [tenantId ?? null],
      ),
    ]);

    const finalizadas = hist.finalizadas + hoje.finalizadas;
    const receita = hist.receitaBruta + hoje.receitaBruta;
    return {
      ativos: passStats.ativos,
      novosCadastros: Number(novosRow[0]?.total ?? 0),
      inativos: passStats.total - passStats.ativos,
      ticketMedio: finalizadas ? receita / finalizadas : 0,
      crescimentoBase: toBarData(crescimentoRows, CORES.azul, 6),
      frequenciaUso: toBarData(faixaRows, CORES.roxo, 4),
    };
  }

  // Gate 12.1 — SÓ 2 leituras: a lista de tenants + o rollup por franquia
  // (GROUP BY sobre ~dias × tenants). "Hoje" e os contadores de motoristas/
  // passageiros ATIVOS por franquia vêm do analytics_live_snapshot (1 linha/
  // tenant, sem COUNT em `motoristas`/`passageiros`/`corridas`).
  async getFranquias() {
    const [tenants, franqRollup, live] = await Promise.all([
      // Sem a Holding (tenant Matriz do seed): ela só consolida a rede, não é
      // franquia — contava como "1 franquia ativa" numa rede sem nenhuma.
      this.read.query(`SELECT id, name FROM tenants WHERE deleted_at IS NULL AND slug <> 'techdriver-holding'`),
      this.rollup.porFranquia(),
      this.read.query(
        `SELECT tenant_id tid, corridas_total corridas, receita_bruta receita, dia,
                motoristas_ativos mot, passageiros_ativos pax
         FROM analytics_live_snapshot`),
    ]);
    const hoje = this.hoje();
    const nome = new Map<string, string>(tenants.map((t: any) => [t.id, t.name]));
    const acc = new Map<string, { corridas: number; receita: number }>();
    for (const r of franqRollup) acc.set(r.tenantId, { corridas: Number(r.corridas), receita: Number(r.receitaBruta) });
    const motPorTenant = new Map<string, number>();
    const paxPorTenant = new Map<string, number>();
    for (const h of live) {
      motPorTenant.set(h.tid, Number(h.mot ?? 0));
      paxPorTenant.set(h.tid, Number(h.pax ?? 0));
      if (String(h.dia).slice(0, 10) !== hoje) continue; // linha de ontem não conta como "hoje"
      const cur = acc.get(h.tid) ?? { corridas: 0, receita: 0 };
      acc.set(h.tid, { corridas: cur.corridas + Number(h.corridas ?? 0), receita: cur.receita + Number(h.receita ?? 0) });
    }
    const receitaPorFranquia = [...acc].map(([tid, v]) => ({ label: nome.get(tid) ?? 'Franquia removida', value: v.receita }));
    const corridasPorFranquia = [...acc].map(([tid, v]) => ({ label: nome.get(tid) ?? 'Franquia removida', value: v.corridas }));

    return {
      franquiasAtivas: tenants.length,
      receitaPorFranquia: toBarData(receitaPorFranquia, CORES.verde, 10),
      corridasPorFranquia: toBarData(corridasPorFranquia, CORES.azul, 10),
      motoristasPorFranquia: toBarData(tenants.map((t: any) => ({ label: t.name, value: motPorTenant.get(t.id) ?? 0 })), CORES.ciano, 10),
      passageirosPorFranquia: toBarData(tenants.map((t: any) => ({ label: t.name, value: paxPorTenant.get(t.id) ?? 0 })), CORES.roxo, 10),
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
  // Gate 11 — ROLLUP + DIA ATUAL (o bloco `dre` continua no motor oficial da Controladoria).
  async getFinanceiroReal(tenantId?: string, isMaster = false) {
    const [hist, hoje, cidadeFranquia] = await Promise.all([
      this.rollup.somaHistorico(tenantId),
      this.hojeAoVivo(tenantId),
      isMaster ? this.receitaCidadeFranquiaDoRollup() : Promise.resolve({ cidade: [], franquia: [] }),
    ]);

    const receitaBruta = hist.receitaBruta + hoje.receitaBruta;
    const receitaLiquida = hist.receitaLiquida + hoje.receitaLiquida;
    const mesHojeLabel = new Date().toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '').replace(/^\w/, (c) => c.toUpperCase());
    const receitaMensal = [...hist.receitaPorMes.map((m) => ({ label: m.mes, value: m.valor })), { label: mesHojeLabel, value: hoje.receitaBruta }]
      .reduce((acc: { label: string; value: number }[], cur) => {
        const ex = acc.find((a) => a.label === cur.label);
        if (ex) ex.value += cur.value; else acc.push({ ...cur });
        return acc;
      }, []);

    // Gate 12.1 (FASE 3): a DRE do dashboard vem de controladoria_snapshot —
    // materializada por job a cada 5min (mês fechado = cópia estável de
    // controladoria_periodos). O motor oficial (dreTenant/dreMatriz, ~11
    // queries) NUNCA mais roda dentro de um request de Analytics sob
    // concorrência. Cold-start: getDre() materializa a célula 1× e devolve.
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;
    const dreRaw = await this.controladoriaSnapshot.getDre(
      tenantId ? 'TENANT' : 'REDE', tenantId ?? null, ano, mes, 'competencia',
    );

    return {
      receitaBruta,
      receitaLiquida,
      receitaMensal: toBarData(receitaMensal, CORES.azul, 6),
      receitaPorFranquia: toBarData(cidadeFranquia.franquia, CORES.roxo, 8),
      receitaPorCidade: toBarData(cidadeFranquia.cidade, CORES.verde, 8),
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

  // Gate 11 — ROLLUP + DIA ATUAL. `porDiaSemana` = EXTRACT(DOW) dos dias de
  // rollup × total do dia, + o dia de hoje no bucket certo.
  async getCorridasReal(tenantId?: string) {
    const [hist, hoje] = await Promise.all([
      this.rollup.somaHistorico(tenantId),
      this.hojeAoVivo(tenantId),
    ]);

    const dow: Record<number, number> = { ...hist.porDiaSemana };
    dow[new Date().getDay()] = (dow[new Date().getDay()] ?? 0) + hoje.total;

    const porHora = this.mesclaHora(hist.porHora, hoje.porHora);

    return {
      total: hist.total + hoje.total,
      concluidas: hist.finalizadas + hoje.finalizadas,
      canceladas: hist.canceladas + hoje.canceladas,
      porFormaPagamento: toBarData(Object.entries(this.mescla(hist.porMetodoCorrida, hoje.porMetodoCorrida)).map(([label, value]) => ({ label, value })), CORES.ciano, 6),
      porHorario: toBarData(Object.entries(porHora).map(([h, v]) => ({ label: `${h}h`, value: v.total })), CORES.azul, 24),
      porDiaSemana: DIAS_SEMANA.map((d, i) => ({ label: d, value: Number(dow[i] ?? 0), color: CORES.roxo })),
    };
  }
}
