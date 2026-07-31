import * as Sentry from '@sentry/node';
import { Logger } from '@nestjs/common';

// P9 (hardening) — auditoria encontrou zero observabilidade: nenhuma
// dependência de Sentry/Prometheus/Datadog, erro em produção só aparecia se
// alguém estivesse olhando o log do container no momento exato. Mesmo
// espírito de "sem dado fake" já usado no resto do projeto (Resend
// desativado com RESEND_API_KEY=disabled, IA sem chave, etc.): Sentry só é
// ativado de verdade quando SENTRY_DSN está configurada — sem DSN, o app
// sobe normalmente e avisa uma única vez no log que a captura de erros está
// desligada, em vez de fingir que está monitorando.
let sentryHabilitado = false;

export function initSentry(): void {
  const logger = new Logger('Sentry');
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) {
    logger.warn('SENTRY_DSN não configurada — captura de erros em produção está DESLIGADA. Configure antes de operar com usuários reais.');
    return;
  }
  Sentry.init({
    dsn,
    environment: process.env.NODE_ENV || 'development',
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  });
  sentryHabilitado = true;
  logger.log('Sentry inicializado — captura de erros ativa.');
}

export function isSentryEnabled(): boolean {
  return sentryHabilitado;
}

// Captura segura: Sentry.captureException já é um no-op silencioso sem
// init(), mas centralizamos aqui pra nunca deixar uma exceção de
// monitoramento derrubar o fluxo real de erro que está sendo tratado.
export function captureException(exception: unknown): void {
  try {
    Sentry.captureException(exception);
  } catch {
    // Nunca deixar a observabilidade quebrar o tratamento de erro real.
  }
}
