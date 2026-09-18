import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigModule, ConfigService } from '@nestjs/config';

export const ROYALTIES_QUEUE = 'royalties';
export const NOTIFICATION_CAMPAIGNS_QUEUE = 'notification-campaigns';
export const CORRIDAS_AGENDADAS_QUEUE = 'corridas-agendadas';
export const ANALYTICS_ROLLUP_QUEUE = 'analytics-rollup';
export const HEATMAP_SNAPSHOT_QUEUE = 'heatmap-snapshot';
// Gate Enterprise Central de Despacho — job de acompanhamento por corrida
// (não um tick repetível global): cada corrida despachada agenda seu próprio
// job com `delay`, que se reagenda sozinho (ver
// CorridasService.processarDispatchFollowUp) até aceitar/cancelar/expirar —
// expansão progressiva de raio e cancelamento automático coordenados via
// Redis (sobrevive a restart do backend, diferente de um setTimeout in-process).
export const DISPATCH_FOLLOWUP_QUEUE = 'dispatch-followup';
// Gate 8 — Central de Comunicação: retenção real de anexos (achado ALTO —
// tempoArmazenamentoDias existia só como configuração, sem nenhum job
// aplicando expurgo). Arquiva (limpa file_url/file_name), NUNCA apaga a
// mensagem — preserva a promessa de "auditoria completa" do Histórico
// enquanto resolve o crescimento de armazenamento de anexos antigos.
export const MESSAGING_RETENTION_QUEUE = 'messaging-retention';
// Gate Enterprise Gold Definitivo — Marketing & Promoções: gatilhos de
// calendário/inatividade (SEM_CORRIDA_7D/15D/30D, ANIVERSARIO) não têm
// corrida nenhuma disparando — precisam de scan diário. Mesmo padrão de
// royalties (job repetível coordenado via Redis, seguro pra múltiplas
// réplicas).
export const MARKETING_AUTO_PROMOTIONS_QUEUE = 'marketing-auto-promotions';
// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// "retenção de arquivos" na tela Configurações sempre existiu como coluna
// (protótipo local), mas nenhum job jamais a lia. Mesmo padrão de
// messaging-retention: arquiva o arquivo (base64), nunca apaga o registro.
export const JURIDICO_RETENTION_QUEUE = 'juridico-retention';

// ver comentário em BullModule.registerQueue abaixo.
const QUEUE_RETENTION = {
  removeOnComplete: { age: 24 * 3600, count: 1000 },
  removeOnFail: { age: 7 * 24 * 3600, count: 500 },
};

// P10 (hardening) — auditoria encontrou três schedulers (royalties,
// campanhas de notificação, corridas agendadas) rodando via `setInterval`
// dentro do próprio processo Nest: funciona com uma única instância, mas
// duplica disparo em qualquer topologia com mais de uma réplica (cada
// instância tem seu próprio timer e sua própria checagem, sem nenhuma
// coordenação entre elas). Redis já estava disponível na stack
// (docker-compose) mas nunca foi usado para nada. BullMQ resolve isso de
// verdade: jobs repetíveis são coordenados via Redis (lock distribuído
// nativo do BullMQ), então não importa quantas réplicas do backend estejam
// rodando — cada ocorrência agendada só é processada uma vez.
@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (cfg: ConfigService) => ({
        connection: {
          host: cfg.get('REDIS_HOST', 'localhost'),
          port: cfg.get<number>('REDIS_PORT', 6379),
          password: cfg.get('REDIS_PASSWORD') || undefined,
          // P7 (hardening — certificação nacional): achado real por teste de
          // failover — sem connectTimeout/retryStrategy limitados, uma queda
          // de Redis fazia os clientes das 3 filas tentarem reconectar até o
          // timeout TCP padrão do SO, competindo por recursos do processo e
          // deixando requisições HTTP alheias ao Redis muito lentas (~40s).
          // maxRetriesPerRequest continua omitido (undefined) — o BullMQ
          // exige null especificamente para conexões *bloqueantes* de worker,
          // não para esta conexão de registro de fila; connectTimeout/
          // retryStrategy são seguros de ajustar aqui.
          connectTimeout: 3000,
          retryStrategy: (times: number) => Math.min(times * 500, 5000),
        },
      }),
      inject: [ConfigService],
    }),
    // OPERAÇÃO ZERO PENDÊNCIAS (Bloco 6, achado real) — nenhuma fila tinha
    // retenção configurada: jobs concluídos/falhos ficavam PARA SEMPRE nos
    // sets `completed`/`failed` do Redis (comportamento default do BullMQ).
    // Efeito prático encontrado ao vivo: falhas de dias atrás (2026-09-03,
    // de uma bateria de testes anterior) ainda apareciam em GET /health,
    // marcando "degraded" um sistema que está saudável — o sinal de saúde
    // deixa de significar algo assim que qualquer falha transiente antiga
    // nunca é podada. `removeOnFail`/`removeOnComplete` com {age, count}
    // resolve os dois lados: mantém falhas recentes o suficiente pra
    // depuração (7 dias / até 500) sem deixar o Redis crescer sem limite
    // nem envenenar o health check com histórico irrelevante.
    BullModule.registerQueue(
      { name: ROYALTIES_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: NOTIFICATION_CAMPAIGNS_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: CORRIDAS_AGENDADAS_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: ANALYTICS_ROLLUP_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: HEATMAP_SNAPSHOT_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: DISPATCH_FOLLOWUP_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: MESSAGING_RETENTION_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: MARKETING_AUTO_PROMOTIONS_QUEUE, defaultJobOptions: QUEUE_RETENTION },
      { name: JURIDICO_RETENTION_QUEUE, defaultJobOptions: QUEUE_RETENTION },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
