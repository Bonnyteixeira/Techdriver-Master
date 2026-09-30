import { CallHandler, ExecutionContext, Injectable, NestInterceptor, NestMiddleware, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import {
  ContextoRls, PAPEIS_DE_REDE, PAPEIS_POR_POSSE, PAPEIS_TRAVADOS_NO_TENANT, rlsStore, TipoContextoRls,
} from './rls-context';
import { instalarRlsNoQueryRunner } from './rls-query-runner.patch';
import { Role } from '../../roles/roles.enum';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS · declaração do contexto de cada request HTTP (ADR-0001).
//
//  1. RlsMiddleware — abre o contexto `autenticacao` ANTES dos guards: a
//     JwtStrategy, o RolesGuard e o ModuleAccessGuard leem a conta e o tenant
//     pelo id do token (bypass declarado, restrito à fase pré-handler).
//  2. RlsInterceptor — roda depois dos guards (req.user validado) e troca o
//     contexto pelo do PAPEL para o handler inteiro:
//       franquia (TENANT_ADMIN/MANAGER/FRANCHISEE/ATTENDANT) → tenant do JWT
//       Matriz (ADMIN_ROLES)                                  → rede (bypass declarado)
//       CONTADOR                                              → contador (grants no banco)
//       DRIVER / PASSENGER                                    → posse
//     Rota sem usuário (pública/webhook) → o que `@ContextoRls()` declarar;
//     sem declaração → `indefinido` (entra no contador de sem contexto).
//
//  Antes (Fase A) esta classe existia mas NÃO estava registrada, e o que ela
//  fazia — `set_config(..., false)` numa conexão qualquer do pool — seria
//  errado: com PgBouncer em modo transaction o SET de sessão não chega à mesma
//  conexão da query seguinte e pode grudar no request de outro usuário.
// ─────────────────────────────────────────────────────────────────────────────

export const RLS_CONTEXTO_ROTA = 'rls:contexto-rota';
/**
 * Contexto de uma rota SEM usuário autenticado (pública, webhook).
 * 'rede' = a rota consulta a rede por desenho (ex.: login procura o e-mail,
 * webhook acha o pagamento pelo id do gateway). Nunca usar em rota autenticada:
 * lá quem manda é o papel do JWT.
 */
export const ContextoRlsDaRota = (tipo: Extract<TipoContextoRls, 'rede'>, motivo: string) =>
  SetMetadata(RLS_CONTEXTO_ROTA, { tipo, motivo });

export function contextoDoUsuario(user: { role?: string; tenantId?: string | null; sub?: string; id?: string } | undefined, origem: string): ContextoRls | null {
  if (!user?.role) return null;
  const userId = user.sub ?? user.id;
  if (PAPEIS_TRAVADOS_NO_TENANT.includes(user.role)) return { tipo: 'tenant', tenantId: user.tenantId ?? '', userId, origem };
  if (PAPEIS_DE_REDE.includes(user.role)) return { tipo: 'rede', origem };
  if (user.role === Role.CONTADOR) return { tipo: 'contador', userId, papel: Role.CONTADOR, origem };
  if (PAPEIS_POR_POSSE.includes(user.role)) return { tipo: 'posse', tenantId: user.tenantId ?? '', userId, papel: user.role, origem };
  return { tipo: 'indefinido', origem: `${origem} papel=${user.role}` };
}

@Injectable()
export class RlsMiddleware implements NestMiddleware {
  use(_req: unknown, _res: unknown, next: () => void): void {
    rlsStore.run({ tipo: 'autenticacao', origem: 'http:guardas' }, next);
  }
}

@Injectable()
export class RlsInterceptor implements NestInterceptor {
  constructor(private readonly reflector: Reflector = new Reflector()) {
    instalarRlsNoQueryRunner();
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const tipo = context.getType();
    let ctx: ContextoRls | null;
    if (tipo === 'ws') {
      // Mensagem WebSocket: o usuário foi validado no handshake e mora em client.data.
      const d = context.switchToWs().getClient()?.data ?? {};
      const origem = `ws:${context.switchToWs().getPattern?.() ?? context.getHandler().name}`;
      ctx = contextoDoUsuario({ role: d.role, tenantId: d.tenantId, sub: d.userId }, origem) ?? { tipo: 'indefinido', origem };
      return this.rodarNoContexto(ctx, next);
    }
    if (tipo !== 'http') return next.handle();
    const req = context.switchToHttp().getRequest();
    const origem = `http:${req?.method ?? '?'} ${req?.route?.path ?? req?.path ?? '?'}`;
    ctx = contextoDoUsuario(req?.user, origem);
    if (!ctx) {
      const decl = this.reflector.getAllAndOverride<{ tipo: TipoContextoRls; motivo: string } | undefined>(
        RLS_CONTEXTO_ROTA, [context.getHandler(), context.getClass()]);
      ctx = decl ? { tipo: decl.tipo, origem: `${origem} (${decl.motivo})` } : { tipo: 'indefinido', origem };
    }
    return this.rodarNoContexto(ctx, next);
  }

  private rodarNoContexto(contexto: ContextoRls, next: CallHandler): Observable<unknown> {
    return new Observable((assinante) =>
      rlsStore.run(contexto, () => {
        const sub = next.handle().subscribe(assinante);
        return () => sub.unsubscribe();
      }),
    );
  }
}
