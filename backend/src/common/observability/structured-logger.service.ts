import { ConsoleLogger, LogLevel } from '@nestjs/common';

// P9 (hardening): "logs estruturados" — cada linha agora é um JSON (timestamp
// ISO, nível, contexto, mensagem), pronta pra qualquer coletor de log (ELK,
// CloudWatch, Loki, etc.) indexar por campo, em vez do texto colorido padrão
// do Nest, que só serve pra leitura humana direta do terminal.
export class StructuredLogger extends ConsoleLogger {
  protected formatMessage(logLevel: LogLevel, message: unknown, pidMessage: string, formattedLogLevel: string, contextMessage: string, timestampDiff: string): string {
    // contextMessage chega do ConsoleLogger já colorido com códigos ANSI
    // (ex.: "\x1b[38;5;3m[MeuContexto] \x1b[39m") — removidos antes de
    // colocar num campo JSON, senão o "estruturado" vira lixo com escape codes.
    const contextoLimpo = contextMessage
      ?.replace(/\x1b\[[0-9;]*m/g, '')
      .trim()
      .replace(/^\[|\]$/g, '');

    // P7 (hardening — certificação nacional): achado real durante esta
    // auditoria — `JSON.stringify(new Error(...))` retorna "{}" (name/message/
    // stack não são propriedades enumeráveis de Error), então qualquer exceção
    // logada (ex.: erro de bootstrap, exception não tratada) virava um log
    // estruturado inútil, sem stack trace nenhum — exatamente o tipo de falha
    // crítica que "nenhuma falha crítica pode ocorrer sem gerar alerta" (Fase 5)
    // não pode deixar passar sem diagnóstico.
    const linha = {
      timestamp: new Date().toISOString(),
      level: logLevel,
      context: contextoLimpo || undefined,
      message: message instanceof Error
        ? { name: message.name, message: message.message, stack: message.stack }
        : typeof message === 'string' ? message : JSON.stringify(message),
    };
    return `${JSON.stringify(linha)}\n`;
  }
}
