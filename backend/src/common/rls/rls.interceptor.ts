import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Observable } from 'rxjs';
import { MASTER_ROLES } from '../../roles/roles.enum';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 6 (F-14) — RlsInterceptor · seta as GUCs de sessão que as policies de
//  Row-Level Security leem (migration 1700000123000).
//
//  INERTE até DB_RLS_ENFORCED=true (Fase B do rollout). Com o flag ligado, no
//  início de cada request seta na conexão:
//    app.current_tenant = <tenantId do JWT>
//    app.bypass_rls     = 'on'  (só para papéis de Matriz)
//
//  Fase B do rollout (documentada no relatório do Gate 6): trocar o `SET` de
//  sessão por uma transação por request com `SET LOCAL` + EntityManager
//  propagado via AsyncLocalStorage — obrigatório com PgBouncer em transaction
//  pooling. Até a Fase B, o isolamento continua garantido pela camada de
//  aplicação (cobertura RBAC 100% em CI); esta classe entrega o contrato e o
//  ponto de injeção sem alterar o pipeline de request hoje.
// ─────────────────────────────────────────────────────────────────────────────
@Injectable()
export class RlsInterceptor implements NestInterceptor {
  private readonly enforced = process.env.DB_RLS_ENFORCED === 'true';

  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    if (this.enforced) {
      const req = context.switchToHttp().getRequest();
      const user = req?.user as { role?: string; tenantId?: string } | undefined;
      const bypass = !!user?.role && MASTER_ROLES.includes(user.role as never);
      await this.ds.query(`SELECT set_config('app.bypass_rls', $1, false)`, [bypass ? 'on' : 'off']);
      await this.ds.query(`SELECT set_config('app.current_tenant', $1, false)`, [user?.tenantId ?? '']);
    }
    return next.handle();
  }
}
