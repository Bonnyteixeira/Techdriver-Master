import { ExceptionFilter, Catch, ArgumentsHost, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Request, Response } from 'express';
import { captureException } from '../observability/sentry';

// P9 (hardening): era @Catch(HttpException) — só pegava exceções HTTP
// "esperadas" (BadRequestException, NotFoundException etc.). Qualquer erro
// verdadeiramente inesperado (exceção não tratada, erro de driver do banco)
// passava direto pelo handler default do Nest, sem nunca chegar aqui — ou
// seja, exatamente os erros mais importantes de monitorar nunca eram
// reportados a lugar nenhum. `@Catch()` sem argumento pega tudo; só os erros
// 5xx (ou não-HTTP) de fato vão pro Sentry — 4xx esperados (validação,
// não encontrado, RBAC) não poluem o monitoramento de erros reais.
// OPERAÇÃO ZERO PENDÊNCIAS — META AUDITORIA (achado real, teste de 1000
// corridas simultâneas): sob rajada de escrita concorrente, esgotar o pool
// de conexões do `pg` produz um Error cru ("timeout exceeded when trying to
// connect" / "Connection terminated due to connection timeout") que este
// filtro — antes desta correção — sempre traduzia como 500 genérico. É a
// MESMA classe de causa raiz do achado A-3 (login storm), só que num
// caminho de código que o limitador de argon2 nunca cobriu, porque não
// tem nada a ver com hash de senha — é esgotamento de pool em QUALQUER
// endpoint de escrita sob concorrência alta. 275/1000 corridas simultâneas
// falharam com 500 antes desta correção; ver relatório da Meta Auditoria.
// Sobrecarga transitória de infraestrutura nunca é "erro do servidor" do
// ponto de vista do cliente — é "tente de novo": mapeada para 503 aqui,
// no único lugar por onde toda exceção não tratada do processo passa.
const POOL_EXHAUSTION_PATTERNS = [
  /timeout exceeded when trying to connect/i,
  /connection terminated due to connection timeout/i,
  /remaining connection slots are reserved/i,
  /too many clients already/i,
];

// 2026-09-25 — achado real: corpo acima do limite do body-parser (25 MB nas
// rotas normais, 32 KB no relatório de CSP) virava 500. O body-parser lança
// erros http-errors com `type` 'entity.*' e status 4xx próprio (413 grande
// demais, 415 charset, 400 JSON inválido): repassar o status, não 500.
function statusDoBodyParser(exception: unknown): number | null {
  const e = exception as { type?: unknown; status?: unknown };
  if (typeof e?.type !== 'string' || !e.type.startsWith('entity.')) return null;
  return typeof e.status === 'number' && e.status >= 400 && e.status < 500 ? e.status : null;
}

// Montados pelo próprio filtro — nunca vêm do corpo da exceção. `error` é o
// rótulo HTTP padrão do Nest ("Bad Request"), redundante com statusCode.
const CAMPOS_DO_ENVELOPE = new Set([
  'success', 'statusCode', 'code', 'details', 'message', 'errors', 'error', 'timestamp', 'path', 'requestId',
]);

function isPoolExhaustionError(exception: unknown): boolean {
  const message = exception instanceof Error ? exception.message : String(exception);
  return POOL_EXHAUSTION_PATTERNS.some((p) => p.test(message));
}

@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const isHttpException = exception instanceof HttpException;
    const isPoolExhaustion = !isHttpException && isPoolExhaustionError(exception);
    const statusBodyParser = isHttpException ? null : statusDoBodyParser(exception);
    const status = isHttpException
      ? exception.getStatus()
      : statusBodyParser
        ? statusBodyParser
      : isPoolExhaustion
        ? HttpStatus.SERVICE_UNAVAILABLE
        : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[];
    let code: string | undefined;
    // RN-036 — detalhes estruturados opcionais (ex.: pendências de prontidão
    // do tenant), para o app decidir a tela sem interpretar a mensagem.
    let details: Record<string, unknown> | undefined;
    // Campos extras do corpo que quem lançou a HttpException montou de
    // propósito como contrato público (ex.: `canal` do 503 de OTP, `documentos`
    // do 409 TERMS_VERSION_OUTDATED, `corridaId` do 409 CORRIDA_JA_FINALIZADA).
    // Antes eram descartados aqui e o app nunca os recebia (achado no portão
    // G8, e2e Etapa 1). Os campos do envelope abaixo sempre vencem.
    let extras: Record<string, unknown> = {};
    if (isHttpException) {
      const exceptionResponse = exception.getResponse();
      message = typeof exceptionResponse === 'string' ? exceptionResponse : (exceptionResponse as any).message || 'Erro interno do servidor';
      // Código de erro estável e legível por máquina (ex.: "OFFER_EXPIRED"),
      // opcional — quem lança a exceção decide se o caso vale um code além da
      // mensagem em português; a maioria das exceções não define um.
      code = typeof exceptionResponse === 'object' ? (exceptionResponse as any).code : undefined;
      const d = typeof exceptionResponse === 'object' ? (exceptionResponse as any).details : undefined;
      details = d && typeof d === 'object' && !Array.isArray(d) ? d : undefined;
      if (exceptionResponse && typeof exceptionResponse === 'object' && !Array.isArray(exceptionResponse)) {
        extras = Object.fromEntries(
          Object.entries(exceptionResponse as Record<string, unknown>).filter(([k]) => !CAMPOS_DO_ENVELOPE.has(k)),
        );
      }
    } else if (statusBodyParser) {
      message = statusBodyParser === 413 ? 'Corpo da requisição acima do limite permitido.' : 'Corpo da requisição inválido.';
      code = statusBodyParser === 413 ? 'PAYLOAD_TOO_LARGE' : 'INVALID_BODY';
    } else if (isPoolExhaustion) {
      message = 'Serviço sob alta demanda no momento — tente novamente em alguns segundos.';
      code = 'SERVICE_OVERLOADED';
    } else {
      message = 'Erro interno do servidor';
    }

    // Gate 10.5 (G105-05): inclui o id de correlação (RequestIdMiddleware) na
    // linha de erro — amarra o log ao request e ao header x-request-id da resposta.
    const reqId = (request as Request & { id?: string }).id ?? '-';
    const tenantId = (request as Request & { user?: { tenantId?: string } }).user?.tenantId ?? 'master';
    this.logger.error(`[${request.method}] ${request.url} — ${status} | req:${reqId} | tenant:${tenantId}: ${JSON.stringify(message)}`);

    if ((!isHttpException && !statusBodyParser) || status >= 500) {
      // P7 (hardening — certificação nacional): achado real ao vivo — a
      // linha acima só loga uma string formatada, nunca o objeto de exceção
      // em si, então nenhum 500 inesperado (erro de driver, bug real)
      // deixava stack trace em lugar nenhum, nem no log estruturado nem
      // (sem Sentry configurado) em qualquer outro lugar. Loga o objeto de
      // exceção completo — StructuredLogger já serializa Error corretamente
      // (name/message/stack) desde a correção anterior.
      this.logger.error(exception instanceof Error ? exception : new Error(String(exception)));
      captureException(exception);
    }

    response.status(status).json({
      ...extras,
      success: false,
      statusCode: status,
      ...(code ? { code } : {}),
      ...(details ? { details } : {}),
      message: Array.isArray(message) ? message[0] : message,
      errors: Array.isArray(message) ? message : undefined,
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: reqId,
    });
  }
}
