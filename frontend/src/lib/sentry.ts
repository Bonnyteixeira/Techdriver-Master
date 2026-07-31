import * as Sentry from '@sentry/react';

// Fase 2 (observabilidade) — mesmo espírito do backend (common/observability/sentry.ts):
// sem VITE_SENTRY_DSN configurada, a captura fica desligada e avisa uma vez no console,
// em vez de fingir que está monitorando.
let sentryHabilitado = false;

export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn) {
    // eslint-disable-next-line no-console
    console.warn('[Sentry] VITE_SENTRY_DSN não configurada — captura de erros do frontend está DESLIGADA.');
    return;
  }
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
  });
  sentryHabilitado = true;
  // eslint-disable-next-line no-console
  console.log('[Sentry] Sentry inicializado — captura de erros ativa.');
}

export function isSentryEnabled(): boolean {
  return sentryHabilitado;
}

export function captureException(exception: unknown): void {
  try {
    Sentry.captureException(exception);
  } catch {
    // Nunca deixar a observabilidade quebrar o tratamento de erro real.
  }
}
