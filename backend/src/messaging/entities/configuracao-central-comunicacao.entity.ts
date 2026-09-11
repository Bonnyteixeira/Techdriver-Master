import { Entity, Column, PrimaryColumn, UpdateDateColumn } from 'typeorm';

// Auditoria Central de Comunicação (2026-09) — achado ALTO: os 10 campos desta
// tela viviam só em localStorage (services/comunicacao-mock.service.ts),
// por-navegador, sem efeito nenhum no servidor. Uma linha por tenant (PK =
// tenant_id), mesmo padrão de ConfiguracaoCentralAtendimento.
//
// 6 campos têm efeito real, aplicado em MessagingService (sendMessage /
// getOrCreateDirect), no mesmo caminho pra REST e WebSocket:
//   permitirEntreFranquias, permitirImagens, permitirArquivos, permitirAudios,
//   limiteUploadMb, limiteArquivosPorConversa.
// 4 campos passam a ser tenant-scoped de verdade (não mais por navegador) mas
// continuam sem uma ação automática de enforcement, por decisão de produto:
//   notificacoesTempoReal/somNotificacao/alertasPrioritarios são preferência
//   de apresentação do cliente — este módulo não tem pipeline de push-
//   notification pra "aplicar" no servidor; tempoArmazenamentoDias como
//   expurgo automático de mensagens CONTRADIZ a promessa da própria tela
//   Histórico ("auditoria completa" — ver subtitle real do componente) sem
//   uma decisão de produto explícita sobre retenção regulatória (LGPD).
@Entity('configuracoes_central_comunicacao')
export class ConfiguracaoCentralComunicacao {
  @PrimaryColumn({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'permitir_entre_franquias', default: true })
  permitirEntreFranquias: boolean;

  @Column({ name: 'permitir_audios', default: true })
  permitirAudios: boolean;

  @Column({ name: 'permitir_imagens', default: true })
  permitirImagens: boolean;

  @Column({ name: 'permitir_arquivos', default: true })
  permitirArquivos: boolean;

  @Column({ name: 'notificacoes_tempo_real', default: true })
  notificacoesTempoReal: boolean;

  @Column({ name: 'som_notificacao', default: true })
  somNotificacao: boolean;

  @Column({ name: 'alertas_prioritarios', default: true })
  alertasPrioritarios: boolean;

  @Column({ name: 'tempo_armazenamento_dias', type: 'int', default: 365 })
  tempoArmazenamentoDias: number;

  @Column({ name: 'limite_arquivos_por_conversa', type: 'int', default: 500 })
  limiteArquivosPorConversa: number;

  @Column({ name: 'limite_upload_mb', type: 'int', default: 10 })
  limiteUploadMb: number;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
