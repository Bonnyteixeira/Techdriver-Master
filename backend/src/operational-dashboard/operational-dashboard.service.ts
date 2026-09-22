import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from '../payments/entities/payment.entity';
import { RequestingUser, scopedTenantId } from '../billing-plans/billing-plans.service';

// Dashboard Operacional (Gestão Operacional). Filtro real por tenant (Matriz
// vê a rede ou uma franquia via ?tenantId=, franquia só vê a própria). Filtros
// de cidade/categoria descritos no prompt não têm coluna equivalente em
// payments/wallets/corridas hoje (a plataforma não modela "cidade da corrida"
// nem "categoria" como colunas próprias nessas tabelas) — não implementados
// pra não fingir um filtro que não filtra nada de verdade.
@Injectable()
export class OperationalDashboardService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
  ) {}

  async indicadores(requester: RequestingUser, tenantId?: string) {
    const scoped = scopedTenantId(requester, tenantId) ?? null;
    const manager = this.paymentRepo.manager;

    const [saldoRow] = await manager.query(
      `SELECT
         COALESCE(SUM(balance) FILTER (WHERE owner_type = 'DRIVER'), 0) AS saldo_motoristas,
         COALESCE(SUM(balance) FILTER (WHERE owner_type = 'TENANT'), 0) AS saldo_franquia,
         COALESCE(SUM(balance), 0) AS saldo_total
       FROM wallets WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [scoped],
    );
    const [saquesRow] = await manager.query(
      `SELECT
         COALESCE(SUM(amount) FILTER (WHERE status IN ('SOLICITADO','EM_ANALISE','APROVADO','PROCESSANDO')), 0) AS pendentes_valor,
         COUNT(*) FILTER (WHERE status IN ('SOLICITADO','EM_ANALISE','APROVADO','PROCESSANDO')) AS pendentes_count,
         COALESCE(SUM(amount) FILTER (WHERE status = 'PAGO'), 0) AS processados_valor,
         COUNT(*) FILTER (WHERE status = 'PAGO') AS processados_count
       FROM withdrawal_requests WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [scoped],
    );
    const [assinaturasRow] = await manager.query(
      `SELECT
         COUNT(*) FILTER (WHERE sub.status = 'ATIVO') AS ativas,
         COUNT(*) FILTER (WHERE sub.status = 'INADIMPLENTE') AS inadimplentes
       FROM driver_subscriptions sub
       INNER JOIN motoristas mot ON mot.id = sub.driver_id
       WHERE ($1::uuid IS NULL OR mot.tenant_id = $1)`,
      [scoped],
    );
    const [diariasRow] = await manager.query(
      `SELECT
         COALESCE(SUM(value) FILTER (WHERE status = 'PAGA'), 0) AS pagas_valor,
         COUNT(*) FILTER (WHERE status = 'PAGA') AS pagas_count,
         COALESCE(SUM(value) FILTER (WHERE status IN ('PENDENTE','ATRASADA')), 0) AS pendentes_valor,
         COUNT(*) FILTER (WHERE status IN ('PENDENTE','ATRASADA')) AS pendentes_count
       FROM driver_daily_payments WHERE ($1::uuid IS NULL OR tenant_id = $1)`,
      [scoped],
    );
    const [receitaRow] = await manager.query(
      `SELECT
         COALESCE(SUM(amount), 0) AS receita_operacional,
         COALESCE(SUM(driver_amount), 0) AS receita_franquia,
         COALESCE(SUM(platform_fee), 0) AS receita_matriz
       FROM payments WHERE status = 'APROVADO' AND ($1::uuid IS NULL OR tenant_id = $1)`,
      [scoped],
    );

    return {
      saldoTotalOperacional: Number(saldoRow?.saldo_total ?? 0),
      saldoMotoristas: Number(saldoRow?.saldo_motoristas ?? 0),
      saldoFranquia: Number(saldoRow?.saldo_franquia ?? 0),
      saldoMatriz: Number(receitaRow?.receita_matriz ?? 0),
      saquesPendentes: { valor: Number(saquesRow?.pendentes_valor ?? 0), quantidade: Number(saquesRow?.pendentes_count ?? 0) },
      saquesProcessados: { valor: Number(saquesRow?.processados_valor ?? 0), quantidade: Number(saquesRow?.processados_count ?? 0) },
      assinaturasAtivas: Number(assinaturasRow?.ativas ?? 0),
      assinaturasInadimplentes: Number(assinaturasRow?.inadimplentes ?? 0),
      diariasPagas: { valor: Number(diariasRow?.pagas_valor ?? 0), quantidade: Number(diariasRow?.pagas_count ?? 0) },
      diariasPendentes: { valor: Number(diariasRow?.pendentes_valor ?? 0), quantidade: Number(diariasRow?.pendentes_count ?? 0) },
      receitaOperacional: Number(receitaRow?.receita_operacional ?? 0),
      receitaFranquia: Number(receitaRow?.receita_franquia ?? 0),
      receitaMatriz: Number(receitaRow?.receita_matriz ?? 0),
    };
  }

  // Série dos últimos 30 dias — mesmo padrão de bucketing por dia usado em
  // backend/src/dashboard (UNNEST/generate_series), aqui simplificado pra
  // generate_series direto (sem necessidade de granularidade configurável
  // ainda, dado o volume de indicadores já cobertos pelos endpoints acima).
  async series(requester: RequestingUser, tenantId?: string) {
    const scoped = scopedTenantId(requester, tenantId) ?? null;
    const manager = this.paymentRepo.manager;

    const receitaPorPeriodo = await manager.query(
      `SELECT d::date AS data, COALESCE(SUM(p.amount), 0) AS valor
       FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN payments p ON p.status = 'APROVADO' AND p.created_at::date = d::date AND ($1::uuid IS NULL OR p.tenant_id = $1)
       GROUP BY d ORDER BY d`,
      [scoped],
    );
    const saquesPorPeriodo = await manager.query(
      `SELECT d::date AS data, COALESCE(SUM(w.amount), 0) AS valor
       FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN withdrawal_requests w ON w.status = 'PAGO' AND w.pago_em::date = d::date AND ($1::uuid IS NULL OR w.tenant_id = $1)
       GROUP BY d ORDER BY d`,
      [scoped],
    );
    const repassesPorPeriodo = await manager.query(
      `SELECT d::date AS data, COALESCE(SUM(t.amount), 0) AS valor
       FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN wallet_transactions t ON t.type IN ('CREDITO','COMISSAO') AND t.status = 'CONCLUIDO' AND t.created_at::date = d::date AND ($1::uuid IS NULL OR t.tenant_id = $1)
       GROUP BY d ORDER BY d`,
      [scoped],
    );
    // Certificação de produção (achado CRÍTICO real — vazamento cross-tenant):
    // o filtro de tenant estava na condição do segundo LEFT JOIN (`mot`), não
    // filtrando as linhas de `sub` em si — um LEFT JOIN cuja condição não bate
    // só zera as colunas de `mot`, nunca remove a linha de `sub` já casada pelo
    // primeiro JOIN. Resultado: COUNT(sub.id) contava assinaturas de TODA A
    // REDE, mesmo quando `scoped` restringia a uma franquia — um TENANT_ADMIN/
    // MANAGER/FRANCHISEE (GESTAO_ROLES) via GET /operational-dashboard/series
    // via a contagem de assinaturas de outras operações. Corrigido filtrando
    // `driver_subscriptions` por tenant ANTES do LEFT JOIN com a série de dias
    // (subquery com INNER JOIN em motoristas), mesmo padrão já usado em
    // indicadores()/gerarRelatorio() (filtro sempre na fonte, nunca depois de
    // um LEFT JOIN opcional).
    const assinaturasPorPeriodo = await manager.query(
      `SELECT d::date AS data, COUNT(sub.id) AS quantidade
       FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN (
         SELECT s.id, s.started_at
         FROM driver_subscriptions s
         INNER JOIN motoristas m ON m.id = s.driver_id
         WHERE ($1::uuid IS NULL OR m.tenant_id = $1)
       ) sub ON sub.started_at::date = d::date
       GROUP BY d ORDER BY d`,
      [scoped],
    );
    const diariasPorPeriodo = await manager.query(
      `SELECT d::date AS data, COALESCE(SUM(dp.value), 0) AS valor
       FROM generate_series(CURRENT_DATE - INTERVAL '29 days', CURRENT_DATE, INTERVAL '1 day') d
       LEFT JOIN driver_daily_payments dp ON dp.status = 'PAGA' AND dp.paid_at::date = d::date AND ($1::uuid IS NULL OR dp.tenant_id = $1)
       GROUP BY d ORDER BY d`,
      [scoped],
    );

    const mapa = (rows: any[], campo: string) => rows.map((r) => ({ data: r.data, valor: Number(r[campo] ?? 0) }));
    return {
      receitaPorPeriodo: mapa(receitaPorPeriodo, 'valor'),
      saquesPorPeriodo: mapa(saquesPorPeriodo, 'valor'),
      repassesPorPeriodo: mapa(repassesPorPeriodo, 'valor'),
      assinaturasPorPeriodo: mapa(assinaturasPorPeriodo, 'quantidade'),
      diariasPorPeriodo: mapa(diariasPorPeriodo, 'valor'),
    };
  }
}
