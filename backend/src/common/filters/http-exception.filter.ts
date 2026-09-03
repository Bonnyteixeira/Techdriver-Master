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
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const isHttpException = exception instanceof HttpException;
    const status = isHttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let message: string | string[];
    let code: string | undefined;
    if (isHttpException) {
      const exceptionResponse = exception.getResponse();
      message = typeof exceptionResponse === 'string' ? exceptionResponse : (exceptionResponse as any).message || 'Erro interno do servidor';
      // Código de erro estável e legível por máquina (ex.: "OFFER_EXPIRED"),
      // opcional — quem lança a exceção decide se o caso vale um code além da
      // mensagem em português; a maioria das exceções não define um.
      code = typeof exceptionResponse === 'object' ? (exceptionResponse as any).code : undefined;
    } else {
      message = 'Erro interno do servidor';
    }

    // Gate 10.5 (G105-05): inclui o id de correlação (RequestIdMiddleware) na
    // linha de erro — amarra o log ao request e ao header x-request-id da resposta.
    const reqId = (request as Request & { id?: string }).id ?? '-';
    const tenantId = (request as Request & { user?: { tenantId?: string } }).user?.tenantId ?? 'master';
    this.logger.error(`[${request.method}] ${request.url} — ${status} | req:${reqId} | tenant:${tenantId}: ${JSON.stringify(message)}`);

    if (!isHttpException || status >= 500) {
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
      success: false,
      statusCode: status,
      ...(code ? { code } : {}),
      message: Array.isArray(message) ? message[0] : message,
      errors: Array.isArray(message) ? message : undefined,
      timestamp: new Date().toISOString(),
      path: request.url,
      requestId: reqId,
    });
  }
}
