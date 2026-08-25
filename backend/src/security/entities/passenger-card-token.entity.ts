import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { encryptedColumn } from '../../common/crypto/encrypted-column.transformer';

export enum PassengerCardTipo {
  CREDITO = 'CREDITO',
  DEBITO = 'DEBITO',
}

// Cartão de crédito/débito tokenizado do passageiro (Onboarding Etapa 05,
// BR-PASS-011) — NUNCA guarda número/CVV/validade brutos, só o que o gateway
// devolve depois da tokenização (PassengerPaymentMethodsService.tokenizeCard,
// AsaasAdapter.tokenizeCard). `gatewayToken` é cifrado em repouso com o mesmo
// helper que já protege TenantPaymentProvider.secretKey.
@Entity('passenger_card_tokens')
export class PassengerCardToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passenger_id' })
  passengerId: string;

  // Qual TenantPaymentProvider (gateway) tokenizou este cartão — precisa pra
  // cobrar depois usando o mesmo gateway/credenciais.
  @Column({ name: 'tenant_payment_provider_id', nullable: true })
  tenantPaymentProviderId: string | null;

  @Column({ name: 'gateway_customer_id' })
  gatewayCustomerId: string;

  @Column({ name: 'gateway_token', transformer: encryptedColumn })
  gatewayToken: string;

  @Column({ nullable: true })
  brand: string | null;

  @Column({ nullable: true })
  last4: string | null;

  // Nome impresso no cartão — não é dado sensível de PCI-DSS (só PAN/CVV/
  // trilha magnética são), guardado só pra exibir na Tela Forma de
  // Pagamento ("Visa •••• 4589 — João Silva"), nunca usado pra cobrança.
  @Column({ name: 'holder_name', nullable: true })
  holderName: string | null;

  // Crédito/Débito escolhido no cadastro — o gateway não distingue isso na
  // tokenização, mas o app precisa saber pra exibir corretamente e pra
  // "Método Padrão" apontar pro CARTAO_CREDITO/CARTAO_DEBITO certo.
  @Column({ type: 'enum', enum: PassengerCardTipo, default: PassengerCardTipo.CREDITO })
  tipo: PassengerCardTipo;

  @Column({ name: 'exp_month', type: 'smallint', nullable: true })
  expMonth: number | null;

  @Column({ name: 'exp_year', type: 'smallint', nullable: true })
  expYear: number | null;

  @Column({ name: 'is_principal', default: false })
  isPrincipal: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
