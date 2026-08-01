import { Logger } from '@nestjs/common';

// Pendência P1 (certificação nacional — Fase 2, Alertas Operacionais): não
// existia nenhum canal de notificação proativa quando backend/Postgres/Redis/
// BullMQ ficam indisponíveis — só descobria-se olhando o log do container no
// momento exato (mesmo problema que motivou o Sentry, P9). Mesmo espírito de
// "sem dado fake" já usado no resto do projeto (Resend desativado com
// RESEND_API_KEY=disabled, Sentry sem DSN, IA sem chave): o alerta só é
// enviado de verdade quando ALERT_WEBHOOK_URL está configurada — sem ela, o
// app sobe normalmente e avisa uma única vez no log que os alertas estão
// desligados. Formato de payload {text} funciona direto com Slack Incoming
// Webhooks e com o compatibilizador do Discord (/slack no fim da URL do
// webhook do Discord); qualquer outro receptor genérico ainda recebe um JSON
// utilizável.
const logger = new Logger('AlertWebhook');
let avisouDesligado = false;

export async function sendAlert(message: string, severity: 'critical' | 'warning' | 'info' = 'warning'): Promise<void> {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) {
    if (!avisouDesligado) {
      avisouDesligado = true;
      logger.warn('ALERT_WEBHOOK_URL não configurada — alertas operacionais estão DESLIGADOS. Configure antes de operar com usuários reais.');
    }
    return;
  }
  const emoji = severity === 'critical' ? '🔴' : severity === 'warning' ? '🟡' : 'ℹ️';
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: `${emoji} [TechDriver — ${severity.toUpperCase()}] ${message}` }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    // Nunca deixar uma falha de rede do próprio alerta derrubar o fluxo real
    // que está sendo monitorado.
    logger.error(`Falha ao enviar alerta pro webhook: ${(err as Error).message}`);
  }
}
