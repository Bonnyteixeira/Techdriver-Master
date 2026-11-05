import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  DIA-02 — diária paga como requisito de elegibilidade. Motorista cuja
//  modalidade é DAILY_FEE ou HYBRID (a parte fixa do híbrido é cobrada pelo
//  mesmo fluxo de diárias) só fica online e só recebe oferta com uma
//  `driver_daily_payments` PAGA para a data de HOJE no fuso do tenant
//  (`tenant_locales.timezone`, padrão America/Sao_Paulo) — "hoje" calculado
//  no Postgres, nunca no relógio/fuso do Node.
//  A modalidade é a mesma que rege a comissão (calculateCommissionForDriver):
//  o plano do motorista (`motoristas.billing_plan_id`, do mesmo tenant) e, na
//  falta dele, o plano principal ativo da franquia.
//  Serviço sem dependência de módulo (só DataSource): usado pelo despacho
//  (DispatchModule) e pelo "ficar online" (MotoristasModule) sem criar ciclo.
// ─────────────────────────────────────────────────────────────────────────────

export const DIARIA_PENDENTE_CODE = 'DIARIA_PENDENTE';

@Injectable()
export class DiariaElegibilidadeService {
  constructor(private readonly dataSource: DataSource) {}

  /** Dos motoristas informados, os que exigem diária e NÃO a pagaram hoje. */
  async semDiariaPagaHoje(tenantId: string, motoristaIds: string[]): Promise<Set<string>> {
    if (!tenantId || motoristaIds.length === 0) return new Set();
    const linhas: { id: string }[] = await this.dataSource.query(
      `WITH hoje AS (
         SELECT (now() AT TIME ZONE COALESCE(
           (SELECT timezone FROM tenant_locales WHERE tenant_id = $1 LIMIT 1), 'America/Sao_Paulo'))::date AS d
       ), principal AS (
         SELECT billing_type FROM driver_billing_plans
          WHERE tenant_id = $1 AND active = true ORDER BY created_at ASC LIMIT 1
       )
       SELECT m.id
         FROM motoristas m
         LEFT JOIN driver_billing_plans p ON p.id = m.billing_plan_id AND p.tenant_id = m.tenant_id
         LEFT JOIN principal ON true
        WHERE m.tenant_id = $1 AND m.id = ANY($2::uuid[])
          AND COALESCE(p.billing_type, principal.billing_type)::text IN ('DAILY_FEE', 'HYBRID')
          AND NOT EXISTS (
            SELECT 1 FROM driver_daily_payments dp, hoje
             WHERE dp.tenant_id = $1 AND dp.driver_id = m.id
               AND dp.reference_date = hoje.d AND dp.status = 'PAGA'
          )`,
      [tenantId, motoristaIds],
    );
    return new Set(linhas.map((l) => l.id));
  }

  /** DIA-01 — "hoje" no fuso do tenant (mesma regra do despacho), calculado no Postgres. */
  async hoje(tenantId: string): Promise<string> {
    const [linha]: { d: string }[] = await this.dataSource.query(
      `SELECT to_char((now() AT TIME ZONE COALESCE(
         (SELECT timezone FROM tenant_locales WHERE tenant_id = $1 LIMIT 1), 'America/Sao_Paulo'))::date, 'YYYY-MM-DD') AS d`,
      [tenantId],
    );
    return linha.d;
  }

  async exigeDiariaPendente(tenantId: string, motoristaId: string): Promise<boolean> {
    return (await this.semDiariaPagaHoje(tenantId, [motoristaId])).has(motoristaId);
  }
}
