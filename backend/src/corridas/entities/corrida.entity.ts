import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

export enum CorridaStatus {
  SOLICITADA = 'SOLICITADA',
  // EST-07 — pré-autorização do cartão em curso; só depois dela a corrida
  // entra em BUSCANDO_MOTORISTA (e a janela de despacho começa). Pix é
  // pós-pago (D3) e Carteira/Dinheiro resolvem na hora: não passam por aqui.
  AGUARDANDO_PAGAMENTO = 'AGUARDANDO_PAGAMENTO',
  BUSCANDO_MOTORISTA = 'BUSCANDO_MOTORISTA',
  MOTORISTA_ACEITO = 'MOTORISTA_ACEITO',
  MOTORISTA_A_CAMINHO = 'MOTORISTA_A_CAMINHO',
  MOTORISTA_CHEGOU = 'MOTORISTA_CHEGOU',
  EM_ANDAMENTO = 'EM_ANDAMENTO',
  FINALIZADA = 'FINALIZADA',
  CANCELADA = 'CANCELADA',
}

export enum PagamentoMetodo {
  PIX = 'PIX',
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  CARTAO_DEBITO = 'CARTAO_DEBITO',
  CARTEIRA_DIGITAL = 'CARTEIRA_DIGITAL',
  DINHEIRO = 'DINHEIRO',
}

export enum PagamentoStatus {
  PENDENTE = 'PENDENTE',
  APROVADO = 'APROVADO',
  RECUSADO = 'RECUSADO',
  ESTORNADO = 'ESTORNADO',
  // RN-052 — estorno pedido, ainda não confirmado pelo gateway (retry em curso).
  ESTORNO_PENDENTE = 'ESTORNO_PENDENTE',
}

export enum CancelamentoMotivo {
  PASSAGEIRO_CANCELOU = 'PASSAGEIRO_CANCELOU',
  MOTORISTA_CANCELOU = 'MOTORISTA_CANCELOU',
  TEMPO_ESGOTADO = 'TEMPO_ESGOTADO',
  PROBLEMA_TECNICO = 'PROBLEMA_TECNICO',
  MOTORISTA_NAO_ENCONTRADO = 'MOTORISTA_NAO_ENCONTRADO',
  // Estado 05 (Aguardando Passageiro) — motorista esperou o tempo configurado
  // pela franquia (default 5min) e o passageiro não apareceu no embarque.
  PASSAGEIRO_AUSENTE = 'PASSAGEIRO_AUSENTE',
  // Gate 7 (Production Readiness): franquia suspensa/bloqueada — cancelamento
  // automático de corridas que ainda não embarcaram o passageiro (ver
  // CorridasService.cancelarPendentesDoTenant, chamado por TenantsService).
  FRANQUIA_SUSPENSA = 'FRANQUIA_SUSPENSA',
  // Missão Enterprise Gold Final (achado M) — exigirAprovacaoOperacional
  // rejeitado por MANAGER/TENANT_ADMIN cancela a corrida automaticamente em
  // vez de deixá-la presa pra sempre em SOLICITADA (ver
  // CorridasService.aprovarOperacional).
  REJEITADA_OPERACIONALMENTE = 'REJEITADA_OPERACIONALMENTE',
  // P0-04 / F3-13 — cartão recusado sem nova tentativa no prazo (migration 1700000203000).
  PAGAMENTO_RECUSADO = 'PAGAMENTO_RECUSADO',
}

@Entity('corridas')
export class Corrida {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'motorista_id', nullable: true })
  motoristaId: string;

  @Column({ name: 'veiculo_id', nullable: true })
  veiculoId: string;

  // P7 (hardening — certificação nacional): antes desta coluna, `Corrida` não
  // tinha nenhum vínculo real com `ServiceCategory` — regras de Tarifa
  // Dinâmica com aplicação ESPECIFICAS (por categoria) não tinham como ser
  // resolvidas no fechamento automático de uma corrida real (só funcionavam
  // na estimativa manual do atendimento, que já recebe a categoria escolhida
  // pelo operador). Nullable: corridas antigas e fluxos que ainda não
  // escolhem categoria continuam funcionando, só sem efeito de ESPECIFICAS
  // (comportamento honesto — nunca "inventa" categoria).
  @Column({ name: 'categoria_id', nullable: true })
  categoriaId: string | null;

  @Column({ type: 'enum', enum: CorridaStatus, default: CorridaStatus.SOLICITADA })
  status: CorridaStatus;

  // Origem
  @Column({ name: 'origem_endereco' })
  origemEndereco: string;

  @Column({ name: 'origem_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  origemLat: number;

  @Column({ name: 'origem_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  origemLng: number;

  // Destino
  @Column({ name: 'destino_endereco' })
  destinoEndereco: string;

  @Column({ name: 'destino_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  destinoLat: number;

  @Column({ name: 'destino_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  destinoLng: number;

  // Paradas intermediárias — hoje nenhum fluxo (passageiro/dispatch/pricing)
  // preenche o array em si; existe pra Tela de Oferta do motorista já saber
  // exibir a seção condicionalmente quando o pedido do passageiro passar a
  // suportar paradas. `chegadaAt`/`concluidaAt` (por item) são o sub-estado
  // real da dinâmica de paradas durante EM_ANDAMENTO — não é um CorridaStatus
  // novo (isso quebraria LIFECYCLE_ORDER/OCUPADO_STATUSES em
  // CorridasService/TrackingService), é o mesmo espírito de
  // `waitingStartedAt` já ser um sub-estado dentro de MOTORISTA_CHEGOU.
  @Column({ type: 'jsonb', nullable: true })
  paradas: { endereco: string; lat: number; lng: number; zonaEnteradaAt?: string | null; chegadaAt?: string | null; concluidaAt?: string | null }[] | null;

  // Observação livre do passageiro no momento do pedido — não confundir com
  // `comentarioPassageiro` abaixo, que é escrito pelo MOTORISTA ao avaliar o
  // passageiro após a corrida finalizar (sentido oposto, momento oposto).
  @Column({ name: 'observacao_passageiro', type: 'text', nullable: true })
  observacaoPassageiro: string | null;

  // Cupom validado na criação (CorridasService.create → CuponsService.
  // validarParaCorrida) — `cupomId` é o vínculo resolvido, `cupomCodigo` fica
  // só pra exibição (o código pode ser reaproveitado por outro cupom no
  // futuro, o id nunca muda de dono). O desconto de fato só é calculado e
  // registrado no fechamento (finalizar() → CuponsService.registrarUsoAtomico),
  // nunca na criação — a corrida pode ser cancelada antes de consumir o uso.
  @Column({ name: 'cupom_codigo', nullable: true })
  cupomCodigo: string | null;

  @Column({ name: 'cupom_id', nullable: true })
  cupomId: string | null;

  // Valor real do desconto aplicado no fechamento — null quando não houve
  // cupom ou quando o cupom não pôde mais ser aplicado (limite esgotado por
  // uma corrida concorrente entre a criação e a finalização desta).
  @Column({ name: 'desconto_cupom', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  descontoCupom: number | null;

  // Métricas
  @Column({ name: 'distancia_km', type: 'decimal', precision: 8, scale: 2, nullable: true, transformer: decimalTransformer })
  distanciaKm: number;

  @Column({ name: 'duracao_minutos', nullable: true })
  duracaoMinutos: number;

  // Financeiro
  @Column({ name: 'tarifa_base', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  tarifaBase: number;

  // numeric(6,4): finalizar() grava `+(1 + acrescimo%/100).toFixed(4)` — a
  // coluna precisa das 4 casas pra `tarifa_base × multiplicador` bater com
  // `valor_total` também numa reconciliação a nível de banco (migr. 1700000139000).
  @Column({ name: 'tarifa_dinamica_multiplicador', type: 'decimal', precision: 6, scale: 4, default: 1, transformer: decimalTransformer })
  tarifaDinamicaMultiplicador: number;

  // Achado 6 — componente FIXO (R$) da tarifa dinâmica, somado por fora do
  // multiplicador. Reconciliação de banco: valor_total ≈
  // tarifa_base × tarifa_dinamica_multiplicador + tarifa_dinamica_valor_fixo (+ serviços + pedágio + espera − cupom).
  @Column({ name: 'tarifa_dinamica_valor_fixo', type: 'decimal', precision: 10, scale: 2, default: 0, transformer: decimalTransformer })
  tarifaDinamicaValorFixo: number;

  @Column({ name: 'valor_total', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorTotal: number;

  // RN-041 / P0-12 — cotação de que a corrida nasceu (corrida_cotacoes) e o
  // preço travado nela, usado na cobrança/reserva da confirmação no lugar de
  // um recálculo. O valor FINAL continua sendo fechado em finalizar().
  @Column({ name: 'cotacao_id', type: 'uuid', nullable: true })
  cotacaoId: string | null;

  @Column({ name: 'valor_cotado', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorCotado: number | null;

  // P0-10 / RN-042 (Etapa 6) — como o fechamento chegou ao valor: de onde
  // veio a distância (TRILHA_GPS | ROTA_REAL | ESTIMATIVA_LINHA_RETA) e o
  // critério do preço (COTACAO = trajeto dentro da tolerância, vale o preço
  // travado; TRAJETO_REAL = desvio, recalculado pelo medido com a dinâmica da
  // cotação; SEM_COTACAO = corrida de painel/atendimento). Mostrado no resumo
  // do motorista (TELA-32) e no recibo.
  @Column({ name: 'fonte_distancia_fechamento', type: 'varchar', length: 30, nullable: true })
  fonteDistanciaFechamento: string | null;

  @Column({ name: 'criterio_valor_final', type: 'varchar', length: 20, nullable: true })
  criterioValorFinal: string | null;

  // TELA-32 / F6-07 (Etapa 6) — percentual da comissão e modelo de cobrança
  // aplicados no fechamento (RN-065: ex. COMMISSION, DAILY_FEE, ou
  // DEFAULT:DIARIA_NAO_PAGA quando o plano não estava em dia).
  @Column({ name: 'comissao_percentual', type: 'decimal', precision: 6, scale: 2, nullable: true, transformer: decimalTransformer })
  comissaoPercentual: number | null;

  @Column({ name: 'modelo_cobranca', type: 'varchar', length: 50, nullable: true })
  modeloCobranca: string | null;

  @Column({ name: 'comissao_plataforma', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  comissaoPlataforma: number;

  @Column({ name: 'valor_motorista', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  valorMotorista: number;

  @Column({ name: 'pagamento_metodo', type: 'enum', enum: PagamentoMetodo, nullable: true })
  pagamentoMetodo: PagamentoMetodo;

  @Column({ name: 'pagamento_status', type: 'enum', enum: PagamentoStatus, default: PagamentoStatus.PENDENTE })
  pagamentoStatus: PagamentoStatus;

  // Valor bloqueado na Carteira do passageiro (balanceBlocked) na
  // confirmação — só preenchido quando pagamentoMetodo=CARTEIRA_DIGITAL.
  // Liberado (cancelamento) ou capturado (finalizar()) usando este valor
  // exato, nunca recalculado — a reserva foi feita sobre a estimativa, o
  // valor real pode diferir e a captura lida com essa diferença.
  @Column({ name: 'carteira_reserva_valor', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  carteiraReservaValor: number | null;

  // RN-064 (Etapa 6) — corrida em DINHEIRO: o motorista confirma o
  // recebimento depois de finalizar. PENDENTE (nasce no fechamento) →
  // RECEBIDO (valor recebido e troco calculados no servidor) | NAO_PAGO
  // (passageiro não pagou: comissão devolvida ao motorista e dívida do
  // passageiro, que bloqueia nova solicitação) → REGULARIZADO (franquia
  // registra o acerto da dívida).
  @Column({ name: 'dinheiro_status', type: 'varchar', length: 20, nullable: true })
  dinheiroStatus: 'PENDENTE' | 'RECEBIDO' | 'NAO_PAGO' | 'REGULARIZADO' | null;

  @Column({ name: 'dinheiro_valor_recebido', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  dinheiroValorRecebido: number | null;

  @Column({ name: 'dinheiro_troco', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  dinheiroTroco: number | null;

  @Column({ name: 'dinheiro_confirmado_at', type: 'timestamptz', nullable: true })
  dinheiroConfirmadoAt: Date | null;

  // Avaliações
  @Column({ name: 'rating_passageiro', type: 'decimal', precision: 2, scale: 1, nullable: true, transformer: decimalTransformer })
  ratingPassageiro: number;

  @Column({ name: 'rating_motorista', type: 'decimal', precision: 2, scale: 1, nullable: true, transformer: decimalTransformer })
  ratingMotorista: number;

  @Column({ name: 'comentario_passageiro', nullable: true })
  comentarioPassageiro: string;

  // Cancelamento
  @Column({ name: 'cancelamento_motivo', type: 'enum', enum: CancelamentoMotivo, nullable: true })
  cancelamentoMotivo: CancelamentoMotivo;

  @Column({ name: 'cancelamento_descricao', nullable: true })
  cancelamentoDescricao: string;

  // Preenchidos por DispatchService.resolve() na criação da corrida — qual dos
  // 6 métodos configurados foi de fato aplicado e quem foi convocado (1 motorista
  // pros métodos determinísticos, N para Oferta Aberta/Leilão). Nulos quando
  // nenhum motorista com ping recente foi encontrado — a corrida segue disponível
  // pra atribuição manual (Central de Atendimento), como já funcionava antes.
  @Column({ name: 'metodo_despacho', nullable: true })
  metodoDespacho: string | null;

  @Column({ name: 'motoristas_convocados', type: 'jsonb', nullable: true })
  motoristasConvocados: string[] | null;

  // Gate Enterprise Central de Despacho — estado da expansão progressiva de
  // raio (DispatchFollowUpService). raioAtualKm começa no raioInicialKm
  // efetivo (cascata Categoria→Tenant→Rede) e cresce por incrementoKm a cada
  // tempoEntreExpansoesSeg até raioMaximoKm; motoristasRecusaram é a lista de
  // quem recusou EXPLICITAMENTE esta corrida (ver recusar()) — nunca
  // reconvocado nesta busca (RN-053).
  @Column({ name: 'raio_atual_km', type: 'decimal', precision: 6, scale: 2, nullable: true, transformer: decimalTransformer })
  raioAtualKm: number | null;

  @Column({ name: 'motoristas_recusaram', type: 'jsonb', nullable: true })
  motoristasRecusaram: string[] | null;

  @Column({ name: 'dispatch_wave', type: 'int', default: 0 })
  dispatchWave: number;

  // P0-08 / RN-053 — relógios da busca (ver corridas/despacho-janela.ts).
  // despachoIniciadoAt: instante em que a corrida entrou em BUSCANDO_MOTORISTA
  // (aprovação do pagamento/operação), não a criação. ofertasEnviadasEm:
  // motoristaId → epoch (s, relógio do Postgres) em que a oferta chegou a ele —
  // o timer de cada oferta. motoristasExpiraram: quem deixou a oferta vencer
  // sem responder; como quem recusou, não é reconvocado na mesma busca.
  @Column({ name: 'despacho_iniciado_at', type: 'timestamptz', nullable: true })
  despachoIniciadoAt: Date | null;

  @Column({ name: 'ofertas_enviadas_em', type: 'jsonb', nullable: true })
  ofertasEnviadasEm: Record<string, number> | null;

  @Column({ name: 'motoristas_expiraram', type: 'jsonb', nullable: true })
  motoristasExpiraram: string[] | null;

  // Serviços Personalizados solicitados pelo passageiro (Split 2 — Card de
  // Oferta de Corrida). Aponta para o mesmo catálogo real já usado no
  // autocadastro do motorista (CustomService/custom_services, ver
  // backend/src/custom-services e backend/src/motoristas/entities/
  // driver-service-option.entity.ts) — nenhum catálogo novo criado.
  // DispatchService.resolve() só convoca motoristas que possuem TODOS os
  // ids aqui (matchDriverServices).
  @Column({ name: 'service_option_ids', type: 'jsonb', nullable: true })
  serviceOptionIds: string[] | null;

  // Card 02 — Corrida Aceita. Posição real do motorista no momento do aceite
  // (best-effort, enviada pelo app junto de PATCH /corridas/:id/aceitar).
  @Column({ name: 'aceito_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  aceitoLat: number | null;

  @Column({ name: 'aceito_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  aceitoLng: number | null;

  // Preparação pro Card 03 (detecção de chegada) — calculados em
  // TrackingService.updateLocation() ao comparar a posição real do motorista
  // com origemLat/Lng (100m/50m). Preenchidos, mas nenhuma tela ainda exibe:
  // escopo explícito desta etapa é só preparar, não mostrar.
  @Column({ name: 'arrival_zone_entered_at', nullable: true })
  arrivalZoneEnteredAt: Date | null;

  @Column({ name: 'ready_for_arrival_at', nullable: true })
  readyForArrivalAt: Date | null;

  // Estado 04 — Cheguei ao Local. Momento/posição REAIS da confirmação de
  // chegada (botão "CHEGUEI"), distintos de arrivalZoneEnteredAt/
  // readyForArrivalAt acima (que só marcam a "zona" de 100m/50m, sem ação do
  // motorista). Preenchidos por CorridasService.atualizarStatus() ao
  // transicionar para MOTORISTA_CHEGOU.
  @Column({ name: 'arrived_at', nullable: true })
  arrivedAt: Date | null;

  @Column({ name: 'arrived_lat', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  arrivedLat: number | null;

  @Column({ name: 'arrived_lng', type: 'decimal', precision: 10, scale: 7, nullable: true, transformer: decimalTransformer })
  arrivedLng: number | null;

  // Estado 05 — Aguardando Passageiro. Início do contador de espera (mesmo
  // instante de arrivedAt, campo próprio pra nunca reaproveitar o significado
  // de "chegou" pra também significar "começou a esperar" caso um dia
  // deixem de coincidir).
  @Column({ name: 'waiting_started_at', nullable: true })
  waitingStartedAt: Date | null;

  // Estado 08 — Chegada ao Destino. Mesma técnica de zona (100m/50m) já usada
  // pro embarque (arrivalZoneEnteredAt/readyForArrivalAt), agora comparando
  // contra destinoLat/Lng em vez de origemLat/Lng — calculado em
  // TrackingService durante EM_ANDAMENTO.
  @Column({ name: 'destino_zone_entered_at', nullable: true })
  destinoZoneEnteredAt: Date | null;

  @Column({ name: 'destino_ready_at', nullable: true })
  destinoReadyAt: Date | null;

  // Estado 05/09 — taxa de espera acumulada (se habilitada pela franquia) e
  // pedágios informados pelo motorista, somados ao financeiro em finalizar().
  @Column({ name: 'taxa_espera', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  taxaEspera: number | null;

  @Column({ name: 'pedagios', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  pedagios: number | null;

  // Timestamps do ciclo de vida
  @Column({ name: 'aceito_at', nullable: true })
  aceitoAt: Date;

  @Column({ name: 'iniciado_at', nullable: true })
  iniciadoAt: Date;

  @Column({ name: 'finalizado_at', nullable: true })
  finalizadoAt: Date;

  @Column({ name: 'cancelado_at', nullable: true })
  canceladoAt: Date;

  // Histórico do Passageiro — "excluir do histórico" é sempre soft-hide,
  // nunca DELETE real (a corrida continua intacta pro financeiro/motorista/
  // auditoria). Só filtra a listagem GET /corridas/minhas do PRÓPRIO
  // passageiro (ver buildMinhasQueryPassageiro em corridas.service.ts) —
  // nunca afeta a visão do motorista sobre a mesma corrida.
  @Column({ name: 'hidden_by_passenger_at', nullable: true })
  hiddenByPassengerAt: Date | null;

  // Missão Enterprise Gold (achado C2) — Regras Operacionais de Serviços
  // Personalizados deixando de ser puramente decorativas. Sub-estado real
  // de confirmação pendente (mesma técnica de waitingStartedAt/
  // arrivalZoneEnteredAt): setados na criação quando algum serviço anexado
  // exige, limpos por uma ação real (aceitar() com confirmarServicos=true /
  // endpoint de confirmação do passageiro).
  @Column({ name: 'confirmacao_motorista_pendente', default: false })
  confirmacaoMotoristaPendente: boolean;

  @Column({ name: 'confirmacao_passageiro_pendente', default: false })
  confirmacaoPassageiroPendente: boolean;

  @Column({ name: 'confirmacao_passageiro_em', nullable: true })
  confirmacaoPassageiroEm: Date | null;

  // exigirAprovacaoOperacional — workflow real antes do despacho automático
  // rodar (ver CorridasService.iniciarDespacho).
  @Column({ name: 'aprovacao_operacional_status', default: 'NAO_REQUERIDA' })
  aprovacaoOperacionalStatus: 'NAO_REQUERIDA' | 'PENDENTE' | 'APROVADA' | 'REJEITADA';

  @Column({ name: 'aprovacao_operacional_por', nullable: true })
  aprovacaoOperacionalPor: string | null;

  @Column({ name: 'aprovacao_operacional_em', nullable: true })
  aprovacaoOperacionalEm: Date | null;

  @Column({ name: 'aprovacao_operacional_motivo', type: 'text', nullable: true })
  aprovacaoOperacionalMotivo: string | null;

  // solicitarUpload — anexos reais informados pelo passageiro na criação
  // (URLs já enviadas via upload de mídia da plataforma; este campo só
  // referencia, nunca recebe binário).
  @Column({ type: 'jsonb', nullable: true })
  anexos: string[] | null;

  // aplicarMulta/permitirCancelamentoSemMulta — valor efetivamente cobrado
  // no cancelamento (0 quando permitirCancelamentoSemMulta zera a multa de
  // todo serviço anexado), registrado pra auditoria/extrato real.
  @Column({ name: 'multa_cancelamento_valor', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  multaCancelamentoValor: number | null;

  @Column({ name: 'multa_cancelamento_motivo', type: 'text', nullable: true })
  multaCancelamentoMotivo: string | null;

  // RN-055 / RN-057 — taxa de cancelamento/no-show da categoria, calculada no
  // servidor (cancelamento-politica.ts): o valor devido e quanto o saldo da
  // carteira do passageiro cobriu (o cobrado é repassado ao motorista).
  @Column({ name: 'taxa_cancelamento', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  taxaCancelamento: number | null;

  @Column({ name: 'taxa_cancelamento_cobrada', type: 'decimal', precision: 10, scale: 2, nullable: true, transformer: decimalTransformer })
  taxaCancelamentoCobrada: number | null;

  // GATE FINAL (Zero Ressalvas) — Segurança & Risco, ressalva 01. Resultado da
  // avaliação da(s) SecurityRiskArea que cobrem `origemLat/Lng` NO MOMENTO da
  // criação (CorridasService.create → resolveRiskAreaContext), nunca
  // reavaliado depois — editar/apagar a área não muda o contrato já assumido
  // com esta corrida. `bloquearCorridas` nunca chega a gerar uma linha aqui
  // (a corrida nem é criada, ver ConflictException em create()).
  @Column({ name: 'area_risco_id', nullable: true })
  areaRiscoId: string | null;

  @Column({ name: 'exige_pin_embarque', default: false })
  exigePinEmbarque: boolean;

  @Column({ name: 'pin_embarque', nullable: true })
  pinEmbarque: string | null;

  // P0-20 — erros de PIN/código na tentativa atual; ao chegar em
  // PIN_MAX_TENTATIVAS o servidor sorteia um PIN novo (ver embarque-pin.ts).
  @Column({ name: 'pin_tentativas', type: 'int', default: 0 })
  pinTentativas: number;

  @Column({ name: 'exige_codigo_embarque', default: false })
  exigeCodigoEmbarque: boolean;

  @Column({ name: 'codigo_embarque', nullable: true })
  codigoEmbarque: string | null;

  @Column({ name: 'avisar_motorista', default: false })
  avisarMotorista: boolean;

  @Column({ name: 'avisar_passageiro', default: false })
  avisarPassageiro: boolean;

  @Column({ name: 'alerta_motorista_enviado_em', nullable: true })
  alertaMotoristaEnviadoEm: Date | null;

  @Column({ name: 'alerta_passageiro_enviado_em', nullable: true })
  alertaPassageiroEnviadoEm: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
