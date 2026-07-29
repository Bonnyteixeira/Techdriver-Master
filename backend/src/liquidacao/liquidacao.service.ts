import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Payment } from '../payments/entities/payment.entity';
import { RequestingUser, scopedTenantId } from '../billing-plans/billing-plans.service';

export type PeriodoLiquidacao = 'diario' | 'semanal' | 'mensal';

export interface LiquidacaoRelatorio {
  periodo: PeriodoLiquidacao;
  inicio: string;
  fim: string;
  receita: number;
  repasses: number;
  saques: number;
  royalties: number;
  assinaturas: { quantidade: number; valor: number };
  diarias: number;
}

// Submódulo Liquidação — fechamento operacional. Sem snapshot persistido
// (mesmo padrão de dashboard-corporativo/financeiro: agregação SQL ao vivo em
// vez de uma tabela de "fechamentos" gravada — evita ficar dessincronizado se
// um ajuste retroativo acontecer depois do fechamento). Exportação PDF/Excel/
// CSV é responsabilidade do frontend (reaproveita os helpers já existentes em
// financeiro/components/shared.tsx) sobre os dados deste relatório.
@Injectable()
export class LiquidacaoService {
  constructor(
    @InjectRepository(Payment)
    private readonly paymentRepo: Repository<Payment>,
  ) {}

  private calcularPeriodo(periodo: PeriodoLiquidacao, dataRef: Date): { inicio: Date; fim: Date } {
    if (periodo === 'diario') {
      const inicio = new Date(dataRef); inicio.setHours(0, 0, 0, 0);
      const fim = new Date(inicio); fim.setDate(fim.getDate() + 1);
      return { inicio, fim };
    }
    if (periodo === 'semanal') {
      const inicio = new Date(dataRef); inicio.setHours(0, 0, 0, 0);
      const diaSemana = inicio.getDay(); // 0=domingo
      const diffPraSegunda = diaSemana === 0 ? 6 : diaSemana - 1;
      inicio.setDate(inicio.getDate() - diffPraSegunda);
      const fim = new Date(inicio); fim.setDate(fim.getDate() + 7);
      return { inicio, fim };
    }
    const inicio = new Date(dataRef.getFullYear(), dataRef.getMonth(), 1);
    const fim = new Date(dataRef.getFullYear(), dataRef.getMonth() + 1, 1);
    return { inicio, fim };
  }

  async gerarRelatorio(requester: RequestingUser, periodo: PeriodoLiquidacao, data: string | undefined, tenantId?: string): Promise<LiquidacaoRelatorio> {
    const scoped = scopedTenantId(requester, tenantId) ?? null;
    const { inicio, fim } = this.calcularPeriodo(periodo, data ? new Date(data) : new Date());
    const manager = this.paymentRepo.manager;

    const [receitaRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM payments
       WHERE status = 'APROVADO' AND created_at >= $1 AND created_at < $2 AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicio, fim, scoped],
    );
    const [repassesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions
       WHERE type IN ('CREDITO','COMISSAO') AND status = 'CONCLUIDO' AND created_at >= $1 AND created_at < $2 AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicio, fim, scoped],
    );
    const [saquesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM withdrawal_requests
       WHERE status = 'PAGO' AND pago_em >= $1 AND pago_em < $2 AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicio, fim, scoped],
    );
    const [royaltiesRow] = await manager.query(
      `SELECT COALESCE(SUM(amount),0) AS total FROM wallet_transactions
       WHERE type = 'ROYALTY' AND status = 'CONCLUIDO' AND created_at >= $1 AND created_at < $2 AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicio, fim, scoped],
    );
    const [assinaturasRow] = await manager.query(
      `SELECT COUNT(*) AS quantidade, COALESCE(SUM(plan.value),0) AS valor
       FROM driver_subscriptions sub
       INNER JOIN driver_billing_plans plan ON plan.id = sub.plan_id
       INNER JOIN motoristas mot ON mot.id = sub.driver_id
       WHERE sub.started_at >= $1 AND sub.started_at < $2 AND ($3::uuid IS NULL OR mot.tenant_id = $3)`,
      [inicio, fim, scoped],
    );
    const [diariasRow] = await manager.query(
      `SELECT COALESCE(SUM(value),0) AS total FROM driver_daily_payments
       WHERE status = 'PAGA' AND paid_at >= $1 AND paid_at < $2 AND ($3::uuid IS NULL OR tenant_id = $3)`,
      [inicio, fim, scoped],
    );

    return {
      periodo, inicio: inicio.toISOString(), fim: fim.toISOString(),
      receita: Number(receitaRow?.total ?? 0),
      repasses: Number(repassesRow?.total ?? 0),
      saques: Number(saquesRow?.total ?? 0),
      royalties: Number(royaltiesRow?.total ?? 0),
      assinaturas: { quantidade: Number(assinaturasRow?.quantidade ?? 0), valor: Number(assinaturasRow?.valor ?? 0) },
      diarias: Number(diariasRow?.total ?? 0),
    };
  }
}
