import { Injectable } from '@nestjs/common';
import { Counter, Gauge, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { rlsQueriesSemContexto } from '../common/rls/rls-context';

// P9 (hardening) — auditoria encontrou zero observabilidade. Métricas no
// formato Prometheus (padrão de mercado, sem depender de nenhum serviço
// externo pago) cobrindo exatamente o que o hardening pediu: erros, APIs,
// pagamentos, banco (via contadores de query lenta/erro nos módulos
// financeiros), websocket.
@Injectable()
export class MetricsService {
  readonly registry = new Registry();

  readonly httpRequestsTotal = new Counter({
    name: 'techdriver_http_requests_total',
    help: 'Total de requisições HTTP, por método/rota/status',
    labelNames: ['method', 'route', 'status'] as const,
    registers: [this.registry],
  });

  readonly httpRequestDuration = new Histogram({
    name: 'techdriver_http_request_duration_seconds',
    help: 'Duração das requisições HTTP em segundos',
    labelNames: ['method', 'route', 'status'] as const,
    buckets: [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [this.registry],
  });

  readonly paymentOperationsTotal = new Counter({
    name: 'techdriver_payment_operations_total',
    help: 'Operações de pagamento processadas, por tipo/resultado',
    labelNames: ['operation', 'result'] as const,
    registers: [this.registry],
  });

  readonly websocketConnectionsTotal = new Counter({
    name: 'techdriver_websocket_connections_total',
    help: 'Conexões WebSocket estabelecidas, por gateway',
    labelNames: ['gateway'] as const,
    registers: [this.registry],
  });

  // ── Gate 12.1 — observabilidade de Analytics ────────────────────────
  readonly analyticsReplicaLagSeconds = new Gauge({
    name: 'techdriver_analytics_replica_lag_seconds',
    help: 'Lag de replicação da réplica de leitura de Analytics (0 = sem réplica)',
    registers: [this.registry],
  });
  readonly analyticsSnapshotAgeSeconds = new Gauge({
    name: 'techdriver_analytics_snapshot_age_seconds',
    help: 'Idade do analytics_live_snapshot mais antigo (segundos desde o último refresh)',
    registers: [this.registry],
  });
  readonly analyticsReconciliacaoOk = new Gauge({
    name: 'techdriver_analytics_reconciliacao_ok',
    help: '1 = última reconciliação forense do rollup passou (0 divergência); 0 = falhou',
    registers: [this.registry],
  });
  readonly analyticsSnapshotRefreshTotal = new Counter({
    name: 'techdriver_analytics_snapshot_refresh_total',
    help: 'Refreshes de snapshot de Analytics, por tipo/resultado',
    labelNames: ['tipo', 'resultado'] as const,
    registers: [this.registry],
  });
  readonly analyticsCacheOpsTotal = new Counter({
    name: 'techdriver_analytics_cache_ops_total',
    help: 'Operações do cache de Analytics (hit/miss/fallback/error)',
    labelNames: ['op'] as const,
    registers: [this.registry],
  });

  recordAnalyticsHealth(v: { replicaLagSeconds: number | null; snapshotAgeSeconds: number | null; reconciliacaoOk: boolean | null }): void {
    if (v.replicaLagSeconds != null) this.analyticsReplicaLagSeconds.set(v.replicaLagSeconds);
    if (v.snapshotAgeSeconds != null) this.analyticsSnapshotAgeSeconds.set(v.snapshotAgeSeconds);
    if (v.reconciliacaoOk != null) this.analyticsReconciliacaoOk.set(v.reconciliacaoOk ? 1 : 0);
  }
  recordAnalyticsSnapshotRefresh(tipo: 'live' | 'consolidado' | 'controladoria', resultado: 'sucesso' | 'falha'): void {
    this.analyticsSnapshotRefreshTotal.inc({ tipo, resultado });
  }
  recordAnalyticsCacheOp(op: 'hit' | 'miss' | 'fallback' | 'error'): void {
    this.analyticsCacheOpsTotal.inc({ op });
  }

  // ── Gate Mapa de Calor Enterprise — observabilidade dedicada ─────────
  readonly heatmapRequestDuration = new Histogram({
    name: 'techdriver_heatmap_request_duration_seconds',
    help: 'Duração do endpoint do Mapa de Calor, por modo (rede/franquia/comparativo) e fonte',
    labelNames: ['modo', 'fonte'] as const,
    buckets: [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registry],
  });
  readonly heatmapCacheOpsTotal = new Counter({
    name: 'techdriver_heatmap_cache_ops_total',
    help: 'Operações do cache do Mapa de Calor (hit/miss)',
    labelNames: ['op'] as const,
    registers: [this.registry],
  });
  readonly heatmapAggregationDuration = new Histogram({
    name: 'techdriver_heatmap_aggregation_duration_seconds',
    help: 'Tempo de agregação do Mapa de Calor, por fonte (snapshot/live/mista)',
    labelNames: ['fonte'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
    registers: [this.registry],
  });
  readonly heatmapSnapshotRows = new Gauge({
    name: 'techdriver_heatmap_snapshot_rows',
    help: 'Linhas materializadas em heatmap_snapshots (total/células/totais-do-dia)',
    labelNames: ['tipo'] as const,
    registers: [this.registry],
  });
  readonly heatmapSnapshotReconciliacaoOk = new Gauge({
    name: 'techdriver_heatmap_snapshot_reconciliacao_ok',
    help: '1 = última reconciliação forense do snapshot do Mapa de Calor passou (0 divergência)',
    registers: [this.registry],
  });
  readonly heatmapRebuildDuration = new Histogram({
    name: 'techdriver_heatmap_rebuild_duration_seconds',
    help: 'Duração do recompute/backfill do engine de snapshots do Mapa de Calor',
    labelNames: ['job'] as const,
    buckets: [0.1, 0.5, 1, 5, 15, 60, 300, 1200],
    registers: [this.registry],
  });

  recordHeatmapRequest(modo: string, fonte: string, durationSeconds: number): void {
    this.heatmapRequestDuration.observe({ modo, fonte }, durationSeconds);
  }
  recordHeatmapCacheOp(op: 'hit' | 'miss'): void {
    this.heatmapCacheOpsTotal.inc({ op });
  }
  recordHeatmapAggregation(fonte: 'snapshot' | 'live' | 'mista', durationSeconds: number): void {
    this.heatmapAggregationDuration.observe({ fonte }, durationSeconds);
  }
  recordHeatmapSnapshotHealth(v: { total: number; celulas: number; totais: number; reconciliacaoOk: boolean | null }): void {
    this.heatmapSnapshotRows.set({ tipo: 'total' }, v.total);
    this.heatmapSnapshotRows.set({ tipo: 'celulas' }, v.celulas);
    this.heatmapSnapshotRows.set({ tipo: 'totais' }, v.totais);
    if (v.reconciliacaoOk != null) this.heatmapSnapshotReconciliacaoOk.set(v.reconciliacaoOk ? 1 : 0);
  }
  recordHeatmapRebuild(job: 'recomputar-recentes' | 'backfill' | 'recomputar-dia', durationSeconds: number): void {
    this.heatmapRebuildDuration.observe({ job }, durationSeconds);
  }

  // Gate Final — métricas operacionais adicionais para o dashboard Grafana.
  readonly heatmapLayerMarkers = new Histogram({
    name: 'techdriver_heatmap_layer_markers',
    help: 'Nº de marcadores retornados por camada do Mapa de Calor (motoristas/passageiros), por escopo',
    labelNames: ['camada', 'escopo'] as const,
    buckets: [0, 10, 50, 100, 500, 1000, 5000, 20000, 100000],
    registers: [this.registry],
  });
  readonly heatmapActiveTenants = new Gauge({
    name: 'techdriver_heatmap_active_tenants',
    help: 'Tenants com corrida georreferenciada hoje (do heatmap_daily_uniques)',
    registers: [this.registry],
  });
  readonly heatmapActiveDrivers = new Gauge({
    name: 'techdriver_heatmap_active_drivers',
    help: 'Motoristas únicos com corrida georreferenciada hoje (soma da rede)',
    registers: [this.registry],
  });
  readonly heatmapActivePassengers = new Gauge({
    name: 'techdriver_heatmap_active_passengers',
    help: 'Passageiros únicos com corrida georreferenciada hoje (soma da rede)',
    registers: [this.registry],
  });

  recordHeatmapLayerMarkers(camada: 'motoristas' | 'passageiros', escopo: 'rede' | 'franquia', n: number): void {
    this.heatmapLayerMarkers.observe({ camada, escopo }, n);
  }
  recordHeatmapActivity(v: { tenants: number; drivers: number; passengers: number }): void {
    this.heatmapActiveTenants.set(v.tenants);
    this.heatmapActiveDrivers.set(v.drivers);
    this.heatmapActivePassengers.set(v.passengers);
  }

  // ── Gate Tarifas Dinâmicas — Achado 9 (observabilidade enterprise) ──
  readonly dynamicFareCalculationDuration = new Histogram({
    name: 'dynamic_fare_calculation_duration_seconds',
    help: 'Duração do cálculo do acréscimo de tarifa dinâmica (caminho quente do fechamento)',
    buckets: [0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5],
    registers: [this.registry],
  });
  readonly dynamicFareRulesLoaded = new Histogram({
    name: 'dynamic_fare_rules_loaded',
    help: 'Regras candidatas carregadas do banco por cálculo (após filtro tenant/status/aplicação/dia)',
    buckets: [0, 1, 2, 5, 10, 25, 50, 100, 250, 1000],
    registers: [this.registry],
  });
  readonly dynamicFareRuleMatches = new Histogram({
    name: 'dynamic_fare_rule_matches',
    help: 'Regras que efetivamente aplicaram acréscimo no cálculo (após dia/categoria/janela/geo/prioridade)',
    buckets: [0, 1, 2, 3, 5, 10, 25],
    registers: [this.registry],
  });
  readonly dynamicFareAuditFailuresTotal = new Counter({
    name: 'dynamic_fare_audit_failures_total',
    help: 'Falhas de gravação da trilha de auditoria de Tarifas Dinâmicas (causam rollback da mutação)',
    registers: [this.registry],
  });
  readonly dynamicFareCacheOpsTotal = new Counter({
    name: 'dynamic_fare_cache_ops_total',
    help: 'Operações no cache curto do cálculo de acréscimo, por resultado',
    labelNames: ['op'] as const,
    registers: [this.registry],
  });
  readonly dynamicFareHashChainOk = new Gauge({
    name: 'dynamic_fare_hash_chain_ok',
    help: '1 = cadeia de hash de audit_logs íntegra na última verificação; 0 = quebra detectada',
    registers: [this.registry],
  });
  readonly dynamicFareFinancialReconciliationOk = new Gauge({
    name: 'dynamic_fare_financial_reconciliation_ok',
    help: '1 = última reconciliação de tarifa dinâmica bateu ao centavo; 0 = divergência',
    registers: [this.registry],
  });
  readonly auditLogUnsealed = new Gauge({
    name: 'audit_log_unsealed_rows',
    help: 'Linhas de audit_logs ainda sem chain_pos/hash (atraso da selagem assíncrona)',
    registers: [this.registry],
  });

  // CSP (2026-09-25): violações reportadas pelos navegadores do painel. Em
  // report-only, ver este contador subir por diretiva = o que ainda precisa
  // entrar na política antes de virar estrita (SECURITY.md).
  readonly cspViolationsTotal = new Counter({
    name: 'csp_violations_total',
    help: 'Relatórios de violação de Content-Security-Policy recebidos, por diretiva e modo',
    labelNames: ['diretiva', 'modo'],
    registers: [this.registry],
  });
  incCspViolation(diretiva: string, modo: 'report' | 'enforce'): void { this.cspViolationsTotal.inc({ diretiva, modo }); }

  startDynamicFareCalc(): () => void {
    return this.dynamicFareCalculationDuration.startTimer();
  }
  observeDynamicFareRulesLoaded(n: number): void { this.dynamicFareRulesLoaded.observe(n); }
  observeDynamicFareMatches(n: number): void { this.dynamicFareRuleMatches.observe(n); }
  incDynamicFareAuditFailure(): void { this.dynamicFareAuditFailuresTotal.inc(); }
  incDynamicFareCacheOp(op: 'hit' | 'miss'): void { this.dynamicFareCacheOpsTotal.inc({ op }); }
  setDynamicFareHashChainOk(ok: boolean): void { this.dynamicFareHashChainOk.set(ok ? 1 : 0); }
  setDynamicFareReconciliationOk(ok: boolean): void { this.dynamicFareFinancialReconciliationOk.set(ok ? 1 : 0); }
  setAuditLogUnsealed(n: number): void { this.auditLogUnsealed.set(n); }

  // ── Gate Cercas Geográficas — Critério 6/12 (regras operacionais + observabilidade) ──
  readonly geofenceRuleEvalDuration = new Histogram({
    name: 'geofence_rule_evaluation_duration_seconds',
    help: 'Duração da avaliação das regras operacionais de cerca (embarque/desembarque/início/fim de corrida)',
    buckets: [0.0005, 0.001, 0.0025, 0.005, 0.01, 0.025, 0.05, 0.1],
    registers: [this.registry],
  });
  readonly geofenceRulesLoaded = new Histogram({
    name: 'geofence_rules_loaded',
    help: 'Cercas ATIVAS carregadas por avaliação (tenant + rede)',
    buckets: [0, 1, 2, 5, 10, 25, 50, 100, 250, 1000],
    registers: [this.registry],
  });
  readonly geofenceActionBlockedTotal = new Counter({
    name: 'geofence_action_blocked_total',
    help: 'Ações de corrida bloqueadas por regra de cerca geográfica, por ação',
    labelNames: ['acao'] as const,
    registers: [this.registry],
  });
  readonly geofenceCacheOpsTotal = new Counter({
    name: 'geofence_cache_ops_total',
    help: 'Operações no cache curto de cercas do motor de regras operacionais, por resultado',
    labelNames: ['op'] as const,
    registers: [this.registry],
  });
  readonly geofenceMutationsTotal = new Counter({
    name: 'geofence_mutations_total',
    help: 'Mutações de cerca geográfica registradas na trilha de auditoria, por ação',
    labelNames: ['action'] as const,
    registers: [this.registry],
  });
  readonly geofenceHashChainOk = new Gauge({
    name: 'geofence_hash_chain_ok',
    help: '1 = cadeia de hash de audit_logs íntegra na última verificação (health-check de Cercas Geográficas)',
    registers: [this.registry],
  });

  startGeofenceRuleEval(): () => void { return this.geofenceRuleEvalDuration.startTimer(); }
  observeGeofenceRulesLoaded(n: number): void { this.geofenceRulesLoaded.observe(n); }
  incGeofenceActionBlocked(acao: string): void { this.geofenceActionBlockedTotal.inc({ acao }); }
  incGeofenceCacheOp(op: 'hit' | 'miss' | 'bus-in' | 'bus-out'): void { this.geofenceCacheOpsTotal.inc({ op }); }
  incGeofenceMutation(action: string): void { this.geofenceMutationsTotal.inc({ action }); }
  setGeofenceHashChainOk(ok: boolean): void { this.geofenceHashChainOk.set(ok ? 1 : 0); }

  // ── Gate Enterprise Central de Despacho — Critério 12 (observabilidade) ──
  // Antes desta implementação o motor de despacho não emitia NENHUMA métrica
  // própria — só era possível inferir o comportamento pelos logs de texto.
  readonly dispatchResolveDuration = new Histogram({
    name: 'dispatch_resolve_duration_seconds',
    help: 'Duração de uma chamada ao motor de despacho (DispatchService.resolve)',
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2],
    registers: [this.registry],
  });
  readonly dispatchConvocadosCount = new Histogram({
    name: 'dispatch_convocados_count',
    help: 'Quantidade de motoristas convocados por chamada ao motor de despacho',
    buckets: [0, 1, 2, 3, 5, 10, 20, 50],
    registers: [this.registry],
  });
  readonly dispatchWaveExpandedTotal = new Counter({
    name: 'dispatch_wave_expanded_total',
    help: 'Ondas de expansão progressiva de raio aplicadas pelo job de acompanhamento, por método efetivo',
    labelNames: ['metodo'] as const,
    registers: [this.registry],
  });
  readonly dispatchAutoCancelledTotal = new Counter({
    name: 'dispatch_auto_cancelled_total',
    help: 'Corridas canceladas automaticamente por expiração da janela de despacho (cancelarAutomaticamenteExpiradas)',
    registers: [this.registry],
  });

  startDispatchResolve(): () => void { return this.dispatchResolveDuration.startTimer(); }
  observeDispatchConvocados(n: number): void { this.dispatchConvocadosCount.observe(n); }
  incDispatchWaveExpanded(metodo: string): void { this.dispatchWaveExpandedTotal.inc({ metodo }); }
  incDispatchAutoCancelled(): void { this.dispatchAutoCancelledTotal.inc(); }

  // ── Remediação Central de Atendimento (2026-09) — observabilidade ──────
  // Antes da remediação o módulo era 100% localStorage e não emitia métrica
  // nenhuma (auditoria Fase 9/10).
  readonly centralAtendimentoCriadosTotal = new Counter({
    name: 'central_atendimento_criados_total',
    help: 'Atendimentos criados pela Central, por canal (telefone/whatsapp) e tipo (imediata/agendada)',
    labelNames: ['canal', 'tipo'] as const,
    registers: [this.registry],
  });
  readonly clientesFrequentesOpsTotal = new Counter({
    name: 'central_atendimento_clientes_frequentes_ops_total',
    help: 'Operações de cadastro de cliente frequente da Central de Atendimento, por tipo',
    labelNames: ['op'] as const,
    registers: [this.registry],
  });
  readonly centralAtendimentoExportacoesTotal = new Counter({
    name: 'central_atendimento_exportacoes_csv_total',
    help: 'Exportações CSV da Central de Atendimento (server-side, auditadas), por recurso',
    labelNames: ['recurso'] as const,
    registers: [this.registry],
  });
  readonly centralComunicacaoMensagensTotal = new Counter({
    name: 'central_comunicacao_mensagens_total',
    help: 'Mensagens enviadas na Central de Comunicação, por tipo (TEXT/IMAGE/FILE/SYSTEM)',
    labelNames: ['tipo'] as const,
    registers: [this.registry],
  });
  readonly centralComunicacaoConversasCriadasTotal = new Counter({
    name: 'central_comunicacao_conversas_criadas_total',
    help: 'Conversas criadas na Central de Comunicação, por tipo (DIRECT/GROUP/SUPPORT)',
    labelNames: ['tipo'] as const,
    registers: [this.registry],
  });
  readonly centralComunicacaoUploadsRejeitadosTotal = new Counter({
    name: 'central_comunicacao_uploads_rejeitados_total',
    help: 'Anexos de chat rejeitados na validação (tamanho, tipo não reconhecido, antivírus)',
    labelNames: ['motivo'] as const,
    registers: [this.registry],
  });

  recordCentralAtendimentoCriado(canal: string, tipo: string): void {
    this.centralAtendimentoCriadosTotal.inc({ canal, tipo });
  }
  recordClienteFrequente(op: 'criado' | 'removido'): void {
    this.clientesFrequentesOpsTotal.inc({ op });
  }
  recordCentralAtendimentoExport(recurso: string): void {
    this.centralAtendimentoExportacoesTotal.inc({ recurso });
  }
  recordCentralComunicacaoMensagem(tipo: string): void {
    this.centralComunicacaoMensagensTotal.inc({ tipo });
  }
  recordCentralComunicacaoConversaCriada(tipo: string): void {
    this.centralComunicacaoConversasCriadasTotal.inc({ tipo });
  }
  recordCentralComunicacaoUploadRejeitado(motivo: string): void {
    this.centralComunicacaoUploadsRejeitadosTotal.inc({ motivo });
  }

  constructor() {
    // Métricas padrão de processo Node (heap, event loop lag, GC) — de graça, via prom-client.
    collectDefaultMetrics({ register: this.registry });
    // RLS Fase C — queries sem contexto declarado (pré-requisito do corte do bypass).
    this.registry.registerMetric(rlsQueriesSemContexto);
  }

  recordHttpRequest(method: string, route: string, status: number, durationSeconds: number): void {
    const labels = { method, route, status: String(status) };
    this.httpRequestsTotal.inc(labels);
    this.httpRequestDuration.observe(labels, durationSeconds);
  }

  recordPaymentOperation(operation: string, result: 'sucesso' | 'falha'): void {
    this.paymentOperationsTotal.inc({ operation, result });
  }

  recordWebsocketConnection(gateway: string): void {
    this.websocketConnectionsTotal.inc({ gateway });
  }

  async metricsText(): Promise<string> {
    return this.registry.metrics();
  }
}
