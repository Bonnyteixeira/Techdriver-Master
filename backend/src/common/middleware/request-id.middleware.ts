import { Injectable, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';
import { runWithRequestId } from '../observability/request-context';

// Gate 10.5 (G105-05) — correlação de requisição. Antes, logs estruturados,
// métricas e o exception filter registravam método/rota/latência mas NENHUM id
// que amarrasse as linhas de uma mesma requisição (nem entre serviços). Este
// middleware honra um `X-Request-Id` de borda (nginx/API gateway) ou gera um
// UUID, expõe em `req.id` e devolve no header da resposta — pronto pra qualquer
// coletor de log correlacionar e pro cliente citar num ticket de suporte.
const RE_ID = /^[A-Za-z0-9._-]{8,128}$/;

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
  use(req: Request & { id?: string }, res: Response, next: NextFunction): void {
    const incoming = req.headers['x-request-id'];
    const candidate = Array.isArray(incoming) ? incoming[0] : incoming;
    req.id = candidate && RE_ID.test(candidate) ? candidate : randomUUID();
    res.setHeader('x-request-id', req.id);
    // Certificação Final de Evidências (Item 7): propaga o id pro
    // AsyncLocalStorage — StructuredLogger passa a incluí-lo em QUALQUER log
    // estruturado emitido durante este request, não só nas exceções.
    runWithRequestId(req.id, next);
  }
}
