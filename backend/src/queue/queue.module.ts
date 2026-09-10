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
    BullModule.registerQueue(
      { name: ROYALTIES_QUEUE },
      { name: NOTIFICATION_CAMPAIGNS_QUEUE },
      { name: CORRIDAS_AGENDADAS_QUEUE },
      { name: ANALYTICS_ROLLUP_QUEUE },
      { name: HEATMAP_SNAPSHOT_QUEUE },
      { name: DISPATCH_FOLLOWUP_QUEUE },
    ),
  ],
  exports: [BullModule],
})
export class QueueModule {}
