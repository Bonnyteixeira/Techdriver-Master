import { ConsoleLogger, LogLevel } from '@nestjs/common';
import { getRequestId } from './request-context';

// P9 (hardening): "logs estruturados" — cada linha agora é um JSON (timestamp
// ISO, nível, contexto, mensagem), pronta pra qualquer coletor de log (ELK,
// CloudWatch, Loki, etc.) indexar por campo, em vez do texto colorido padrão
// do Nest, que só serve pra leitura humana direta do terminal.

// contextMessage chega do ConsoleLogger já colorido com códigos ANSI
// (ESC [ ... m). Montamos o regex a partir de String.fromCharCode(27) pra
// não deixar um byte de controle solto no fonte nem disparar no-control-regex.
const ANSI_ESCAPE = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g');

export class StructuredLogger extends ConsoleLogger {
  protected formatMessage(logLevel: LogLevel, message: unknown, pidMessage: string, formattedLogLevel: string, contextMessage: string, timestampDiff: string): string {
    const contextoLimpo = contextMessage
      ?.replace(ANSI_ESCAPE, '')
      .trim()
      .replace(/^\[|\]$/g, '');

    // P7 (hardening — certificação nacional): achado real durante esta
    // auditoria — `JSON.stringify(new Error(...))` retorna "{}" (name/message/
    // stack não são propriedades enumeráveis de Error), então qualquer exceção
    // logada (ex.: erro de bootstrap, exception não tratada) virava um log
    // estruturado inútil, sem stack trace nenhum — exatamente o tipo de falha
    // crítica que "nenhuma falha crítica pode ocorrer sem gerar alerta" (Fase 5)
    // não pode deixar passar sem diagnóstico.
    // Certificação Final de Evidências (Item 7 — Observabilidade): achado
    // real — este logger nunca incluía o id de correlação, então só o
    // HttpExceptionFilter (que tem acesso direto ao `request`) conseguia
    // amarrar um log ao request HTTP que o causou; qualquer outro
    // this.logger.warn/log/error(...) do resto do app (BullMQ processors
    // fora do escopo — não têm request, correlacionam via jobId) ficava sem
    // rastro nenhum ligando-o ao x-request-id devolvido ao cliente.
    const requestId = getRequestId();
    const linha = {
      timestamp: new Date().toISOString(),
      level: logLevel,
      context: contextoLimpo || undefined,
      requestId,
      message: message instanceof Error
        ? { name: message.name, message: message.message, stack: message.stack }
        : typeof message === 'string' ? message : JSON.stringify(message),
    };
    return `${JSON.stringify(linha)}\n`;
  }
}
