import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { encryptedColumn } from '../../common/crypto/encrypted-column.transformer';

export type AmbienteGateway = 'Sandbox' | 'Produção';
export type StatusGateway = 'ATIVO' | 'INATIVO' | 'ERRO';

// Uma credencial de gateway configurada por um tenant (franquia) ou pela
// Matriz (tenant_id NULL = default global, mesmo padrão de Setting/
// DispatchSettings). Um tenant pode ter VÁRIAS linhas — Asaas + Mercado Pago +
// Stripe simultaneamente — não existe unicidade tenant→gateway (RN oficial:
// "Tenant → Regras → Payment Router → Gateway", nunca "Tenant → Gateway").
@Entity('tenant_payment_providers')
export class TenantPaymentProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column()
  nome: string;

  // Código do payment_providers.code (ASAAS/MERCADO_PAGO/...) — sem FK formal
  // pra não exigir join só pra exibir a linha (mesmo padrão de categoriaId em
  // Dispatch/Corporate, resolvido por lookup em memória quando precisa do nome).
  @Column()
  fornecedor: string;

  @Column({ type: 'varchar', default: 'Sandbox' })
  ambiente: AmbienteGateway;

  @Column({ name: 'public_key', nullable: true })
  publicKey: string | null;

  // P7 (hardening): credenciais reais de gateway — criptografadas em repouso
  // (AES-256-GCM, transparente via encryptedColumn — nenhum service precisou
  // mudar). Antes desta mudança, um dump do banco expunha em texto puro as
  // credenciais de pagamento de toda a rede de franquias.
  @Column({ name: 'secret_key', nullable: true, transformer: encryptedColumn })
  secretKey: string | null;

  @Column({ name: 'access_token', nullable: true, transformer: encryptedColumn })
  accessToken: string | null;

  @Column({ name: 'webhook_secret', nullable: true, transformer: encryptedColumn })
  webhookSecret: string | null;

  // Específicos da Efí (API Pix) — certificado mTLS (.p12/.pem em base64,
  // exigido em toda chamada) e a chave Pix já registrada na conta. Ficam
  // nulos pra qualquer outro fornecedor.
  @Column({ type: 'text', nullable: true, transformer: encryptedColumn })
  certificado: string | null;

  @Column({ name: 'chave_pix', nullable: true, transformer: encryptedColumn })
  chavePix: string | null;

  // P0-07 / CAP-14 — validade (minutos) do Pix gerado por este gateway, definida
  // pelo operador no painel. Null = padrão do servidor (PIX_EXPIRACAO_PADRAO_MIN).
  @Column({ name: 'pix_expiracao_minutos', type: 'int', nullable: true })
  pixExpiracaoMinutos: number | null;

  // MEN-08 — tarifa do boleto neste gateway (R$), cadastrada no painel. Somada
  // à parcela da mensalidade quando o plano repassa o custo
  // (`paymentConfig.boletoRepasseCustos`). Null = sem custo cadastrado.
  @Column({ name: 'custo_boleto', type: 'decimal', precision: 10, scale: 2, nullable: true })
  custoBoleto: number | null;

  @Column({ name: 'url_callback', nullable: true })
  urlCallback: string | null;

  @Column({ nullable: true })
  descricao: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  servicos: string[];

  @Column({ type: 'varchar', default: 'INATIVO' })
  status: StatusGateway;

  @Column({ name: 'ultimo_teste', type: 'timestamp', nullable: true })
  ultimoTeste: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
