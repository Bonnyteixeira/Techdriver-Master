import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Observable } from 'rxjs';
import { PAPEIS_TRAVADOS_NO_TENANT, rlsLigado, rlsStore } from './rls-context';
import { instalarRlsNoQueryRunner } from './rls-query-runner.patch';

// ─────────────────────────────────────────────────────────────────────────────
//  GATE 6 (F-14) → RLS Fase B (2026-09-25) · RlsInterceptor
//
//  Registrado como APP_INTERCEPTOR (roda depois dos guards, então req.user já
//  foi validado pelo JwtAuthGuard). Para um papel travado no tenant, executa o
//  handler inteiro dentro de um contexto AsyncLocalStorage; o patch do
//  QueryRunner lê esse contexto e faz cada query/transação rodar com
//  `app.bypass_rls=off` e `app.current_tenant=<tenant do JWT>` via SET LOCAL.
//
//  Antes (Fase A) esta classe existia mas NÃO estava registrada, e o que ela
//  fazia — `set_config(..., false)` numa conexão qualquer do pool — seria
//  errado: com PgBouncer em modo transaction o SET de sessão não chega à mesma
//  conexão da query seguinte e pode grudar no request de outro usuário.
// ─────────────────────────────────────────────────────────────────────────────
@Injectable()
export class RlsInterceptor implements NestInterceptor {
  constructor() {
    instalarRlsNoQueryRunner();
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!rlsLigado() || context.getType() !== 'http') return next.handle();
    const user = context.switchToHttp().getRequest()?.user as { role?: string; tenantId?: string | null } | undefined;
    if (!user?.role || !PAPEIS_TRAVADOS_NO_TENANT.includes(user.role)) return next.handle();

    const ctx = { tenantId: user.tenantId ?? '' };
    return new Observable((assinante) =>
      rlsStore.run(ctx, () => {
        const sub = next.handle().subscribe(assinante);
        return () => sub.unsubscribe();
      }),
    );
  }
}
