import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum PaymentMethod {
  CARTAO_CREDITO = 'CARTAO_CREDITO',
  CARTAO_DEBITO = 'CARTAO_DEBITO',
  PIX = 'PIX',
  DINHEIRO = 'DINHEIRO',
  CARTEIRA = 'CARTEIRA',
  BOLETO = 'BOLETO',
}

export enum PaymentStatus {
  PENDENTE = 'PENDENTE',
  PROCESSANDO = 'PROCESSANDO',
  APROVADO = 'APROVADO',
  RECUSADO = 'RECUSADO',
  ESTORNADO = 'ESTORNADO',
  CANCELADO = 'CANCELADO',
  // CAP-04 — cartão pré-autorizado (valor reservado), captura no fim da corrida.
  AUTORIZADO = 'AUTORIZADO',
  // P0-05 / RN-052 — o estorno falhou no gateway: fica aqui com retry, nunca ESTORNADO falso.
  ESTORNO_PENDENTE = 'ESTORNO_PENDENTE',
  // CAP-05 — parte do valor capturado devolvida (valor em `valorEstornado`).
  ESTORNADO_PARCIAL = 'ESTORNADO_PARCIAL',
  // P0-07 — Pix pós-pago vencido sem pagamento (pendência do passageiro, CAP-11).
  EXPIRADO = 'EXPIRADO',
}

export enum ReferenciaPagamento {
  CORRIDA = 'CORRIDA',
  MENSALIDADE = 'MENSALIDADE',
  DIARIA = 'DIARIA',
}

@Entity('payments')
export class Payment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // P7 (hardening — certificação nacional): sem unicidade real no banco,
  // duas requisições POST /payments concorrentes para a mesma corrida
  // passavam ambas pela checagem em código (`findOne({rideId}) → null`)
  // antes de qualquer uma commitar, criando dois Payments com referenceId
  // (payment.id) distintos — o índice único de idempotência do settlement
  // (wallet_transactions) é por referenceId, então não pega esse caso: a
  // franquia e o motorista eram creditados em dobro por uma única corrida.
  // Achado real por teste de concorrência HTTP contra Postgres real.
  @Column({ name: 'ride_id', type: 'uuid', unique: true, nullable: true })
  rideId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passenger_id', type: 'uuid', nullable: true })
  passengerId: string;

  @Column({ name: 'driver_id', nullable: true })
  driverId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2 })
  amount: number;

  @Column({ name: 'driver_amount', type: 'decimal', precision: 10, scale: 2, default: 0 })
  driverAmount: number;

  @Column({ name: 'platform_fee', type: 'decimal', precision: 10, scale: 2, default: 0 })
  platformFee: number;

  @Column({ type: 'enum', enum: PaymentMethod })
  method: PaymentMethod;

  @Column({ type: 'enum', enum: PaymentStatus, default: PaymentStatus.PENDENTE })
  status: PaymentStatus;

  @Column({ name: 'external_id', nullable: true })
  externalId: string;

  @Column({ name: 'asaas_payment_id', nullable: true })
  asaasPaymentId: string;

  @Column({ name: 'asaas_customer_id', nullable: true })
  asaasCustomerId: string;

  @Column({ name: 'pix_payload', type: 'text', nullable: true })
  pixPayload: string;

  @Column({ name: 'pix_qr_code', type: 'text', nullable: true })
  pixQrCode: string;

  @Column({ name: 'refund_reason', nullable: true })
  refundReason: string;

  // Preenchidos só quando method = BOLETO (billingType real do Asaas, RN:
  // status só vira APROVADO via webhook quando o cliente efetivamente paga —
  // diferente de PIX/cartão, que aqui ficam aprovados na hora).
  @Column({ name: 'boleto_url', nullable: true })
  boletoUrl: string | null;

  @Column({ name: 'boleto_linha_digitavel', nullable: true })
  boletoLinhaDigitavel: string | null;

  @Column({ name: 'boleto_vencimento', type: 'date', nullable: true })
  boletoVencimento: Date | null;

  // Qual gateway (Asaas/Mercado Pago/...) do tenant processou esta cobrança —
  // resolvido pelo PaymentRouterService, necessário pro webhook validar com o
  // segredo certo (cada tenant_payment_provider tem seu próprio webhookSecret).
  @Column({ name: 'tenant_payment_provider_id', nullable: true })
  tenantPaymentProviderId: string | null;

  // ─── Etapa 2 (migration 1700000200000) ──────────────────────────────────
  // CAP-04 — valor reservado no cartão e o que foi efetivamente capturado.
  // MEN-03 / DIA-01 (migration 1700000202000) — o que esta cobrança paga:
  // CORRIDA (ride_id), MENSALIDADE (parcela da assinatura) ou DIARIA.
  @Column({ name: 'referencia_tipo', type: 'varchar', length: 20, default: ReferenciaPagamento.CORRIDA })
  referenciaTipo: ReferenciaPagamento;

  @Column({ name: 'referencia_id', type: 'uuid', nullable: true })
  referenciaId: string | null;

  @Column({ name: 'valor_autorizado', type: 'decimal', precision: 10, scale: 2, nullable: true })
  valorAutorizado: number | null;

  @Column({ name: 'valor_capturado', type: 'decimal', precision: 10, scale: 2, nullable: true })
  valorCapturado: number | null;

  // CAP-05 — estornado acumulado (parcial ou total).
  @Column({ name: 'valor_estornado', type: 'decimal', precision: 10, scale: 2, default: 0 })
  valorEstornado: number;

  // Captura pedida no fechamento que não completou (incerto) — o worker repete.
  @Column({ name: 'captura_pendente_valor', type: 'decimal', precision: 10, scale: 2, nullable: true })
  capturaPendenteValor: number | null;

  // P0-07 / CAP-14 — validade do Pix decidida pelo SERVIDOR (o app só exibe a contagem).
  @Column({ name: 'pix_expira_em', type: 'timestamp', nullable: true })
  pixExpiraEm: Date | null;

  // F3-02 — cartão escolhido pelo passageiro (passenger_card_tokens.id).
  @Column({ name: 'cartao_id', type: 'uuid', nullable: true })
  cartaoId: string | null;

  // RN-051 — nº da tentativa: compõe a Idempotency-Key enviada ao gateway
  // (`<payment.id>:<operação>:<tentativa>`). Retry da MESMA tentativa reusa a
  // chave (nunca cobra 2x); nova tentativa explícita (F3-13) incrementa.
  @Column({ type: 'int', default: 0 })
  tentativas: number;

  // P0-05 — retry do estorno que falhou.
  @Column({ name: 'estorno_tentativas', type: 'int', default: 0 })
  estornoTentativas: number;

  /** Valor do estorno pendente; null com ESTORNO_PENDENTE = liberar a pré-autorização (cancelar). */
  @Column({ name: 'estorno_valor_pendente', type: 'decimal', precision: 10, scale: 2, nullable: true })
  estornoValorPendente: number | null;

  @Column({ name: 'estorno_proxima_tentativa_em', type: 'timestamp', nullable: true })
  estornoProximaTentativaEm: Date | null;

  // RN-047 — resultado incerto do gateway: conciliação por consulta a partir desta hora.
  @Column({ name: 'conciliar_apos', type: 'timestamp', nullable: true })
  conciliarApos: Date | null;

  @Column({ name: 'ultimo_erro', type: 'varchar', length: 500, nullable: true })
  ultimoErro: string | null;

  // P0-11 / RN-048 (Etapa 6) — ajuste estimativa → valor final no gateway.
  // COMPLEMENTO: o final passou do autorizado/capturado e a diferença é uma
  // cobrança nova no mesmo cartão (pelo roteador). ESTORNO_PARCIAL: o
  // capturado passou do final e a diferença volta ao passageiro. Status:
  // PENDENTE (worker repete com recuo) · CONCLUIDO · RECUSADO (emissor negou —
  // pendência manual) · DISPENSADO (complemento abaixo do mínimo cobrável) ·
  // FALHOU (tentativas esgotadas).
  @Column({ name: 'ajuste_tipo', type: 'varchar', length: 20, nullable: true })
  ajusteTipo: 'COMPLEMENTO' | 'ESTORNO_PARCIAL' | null;

  @Column({ name: 'ajuste_valor', type: 'decimal', precision: 10, scale: 2, nullable: true })
  ajusteValor: number | null;

  @Column({ name: 'ajuste_status', type: 'varchar', length: 20, nullable: true })
  ajusteStatus: 'PENDENTE' | 'CONCLUIDO' | 'RECUSADO' | 'DISPENSADO' | 'FALHOU' | null;

  @Column({ name: 'ajuste_external_id', type: 'varchar', length: 120, nullable: true })
  ajusteExternalId: string | null;

  @Column({ name: 'ajuste_tentativas', type: 'int', default: 0 })
  ajusteTentativas: number;

  @Column({ name: 'ajuste_proxima_tentativa_em', type: 'timestamp', nullable: true })
  ajusteProximaTentativaEm: Date | null;

  // P0-07 — cobranças Pix anteriores desta corrida (reemissão): pagamento de
  // uma delas ainda quita a corrida; em duplicidade, é devolvido.
  @Column({ name: 'external_ids_anteriores', type: 'jsonb', default: () => "'[]'::jsonb" })
  externalIdsAnteriores: string[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
