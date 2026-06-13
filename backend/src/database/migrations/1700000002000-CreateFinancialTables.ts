import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateFinancialTables1700000002000 implements MigrationInterface {
  name = 'CreateFinancialTables1700000002000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ─── Billing Plans ──────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'billing_plans',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'name', type: 'varchar', length: '100' },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'commission_percent', type: 'decimal', precision: 5, scale: 2 },
        { name: 'monthly_fee', type: 'decimal', precision: 10, scale: 2, default: 0 },
        { name: 'max_drivers', type: 'integer', isNullable: true },
        { name: 'max_cities', type: 'integer', isNullable: true },
        { name: 'features', type: 'jsonb', isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'driver_billing_plans',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'plan_id', type: 'uuid', isNullable: true },
        { name: 'commission_percent', type: 'decimal', precision: 5, scale: 2, default: 15 },
        { name: 'monthly_fee', type: 'decimal', precision: 10, scale: 2, default: 0 },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'driver_subscriptions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'driver_id', type: 'uuid' },
        { name: 'plan_id', type: 'uuid' },
        { name: 'status', type: 'enum', enum: ['ATIVO', 'SUSPENSO', 'CANCELADO', 'INADIMPLENTE'], default: "'ATIVO'" },
        { name: 'started_at', type: 'timestamp', default: 'now()' },
        { name: 'expires_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Pricing Rules ──────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'pricing_rules',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'name', type: 'varchar', length: '100' },
        { name: 'type', type: 'enum', enum: ['BASE_PER_KM', 'BASE_PER_MINUTE', 'MINIMUM_FARE', 'NIGHT_SURCHARGE', 'SURGE_MULTIPLIER', 'BOOKING_FEE'] },
        { name: 'value', type: 'decimal', precision: 10, scale: 4 },
        { name: 'night_surcharge_percent', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'surge_multiplier', type: 'decimal', precision: 4, scale: 2, isNullable: true },
        { name: 'booking_fee', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Payments ───────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'payments',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'ride_id', type: 'uuid' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'passenger_id', type: 'uuid' },
        { name: 'driver_id', type: 'uuid', isNullable: true },
        { name: 'amount', type: 'decimal', precision: 10, scale: 2 },
        { name: 'driver_amount', type: 'decimal', precision: 10, scale: 2, default: 0 },
        { name: 'platform_fee', type: 'decimal', precision: 10, scale: 2, default: 0 },
        { name: 'method', type: 'enum', enum: ['CARTAO_CREDITO', 'CARTAO_DEBITO', 'PIX', 'DINHEIRO', 'CARTEIRA'] },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'PROCESSANDO', 'APROVADO', 'RECUSADO', 'ESTORNADO', 'CANCELADO'], default: "'PENDENTE'" },
        { name: 'external_id', type: 'varchar', isNullable: true },
        { name: 'asaas_payment_id', type: 'varchar', isNullable: true },
        { name: 'asaas_customer_id', type: 'varchar', isNullable: true },
        { name: 'pix_payload', type: 'text', isNullable: true },
        { name: 'pix_qr_code', type: 'text', isNullable: true },
        { name: 'refund_reason', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Wallets ────────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'wallets',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'owner_id', type: 'uuid' },
        { name: 'owner_type', type: 'enum', enum: ['MOTORISTA', 'TENANT', 'PASSAGEIRO'] },
        { name: 'balance', type: 'decimal', precision: 12, scale: 2, default: 0 },
        { name: 'blocked_balance', type: 'decimal', precision: 12, scale: 2, default: 0 },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'wallet_transactions',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'wallet_id', type: 'uuid' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'type', type: 'enum', enum: ['CREDITO', 'DEBITO', 'SAQUE', 'REEMBOLSO', 'TAXA', 'BONUS', 'AJUSTE'] },
        { name: 'amount', type: 'decimal', precision: 12, scale: 2 },
        { name: 'balance_after', type: 'decimal', precision: 12, scale: 2 },
        { name: 'description', type: 'varchar', isNullable: true },
        { name: 'reference_id', type: 'uuid', isNullable: true },
        { name: 'reference_type', type: 'varchar', isNullable: true },
        { name: 'asaas_transfer_id', type: 'varchar', isNullable: true },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'CONCLUIDO', 'FALHOU', 'CANCELADO'], default: "'CONCLUIDO'" },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Cupons ─────────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'cupons',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'code', type: 'varchar', length: '30' },
        { name: 'discount_type', type: 'enum', enum: ['PERCENTUAL', 'FIXO'] },
        { name: 'discount_value', type: 'decimal', precision: 10, scale: 2 },
        { name: 'min_ride_value', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'max_discount', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'max_uses', type: 'integer', isNullable: true },
        { name: 'current_uses', type: 'integer', default: 0 },
        { name: 'max_uses_per_user', type: 'integer', default: 1 },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'expires_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // Foreign keys
    await queryRunner.createForeignKey('wallet_transactions', new TableForeignKey({ columnNames: ['wallet_id'], referencedColumnNames: ['id'], referencedTableName: 'wallets', onDelete: 'CASCADE' }));

    // Indexes
    await queryRunner.createIndex('payments', new TableIndex({ name: 'IDX_payments_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('payments', new TableIndex({ name: 'IDX_payments_ride_id', columnNames: ['ride_id'] }));
    await queryRunner.createIndex('payments', new TableIndex({ name: 'IDX_payments_status', columnNames: ['status'] }));
    await queryRunner.createIndex('wallets', new TableIndex({ name: 'IDX_wallets_owner_id', columnNames: ['owner_id'] }));
    await queryRunner.createIndex('cupons', new TableIndex({ name: 'IDX_cupons_code', columnNames: ['code'] }));
    await queryRunner.createIndex('cupons', new TableIndex({ name: 'IDX_cupons_tenant_id', columnNames: ['tenant_id'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('cupons', true);
    await queryRunner.dropTable('wallet_transactions', true);
    await queryRunner.dropTable('wallets', true);
    await queryRunner.dropTable('payments', true);
    await queryRunner.dropTable('pricing_rules', true);
    await queryRunner.dropTable('driver_subscriptions', true);
    await queryRunner.dropTable('driver_billing_plans', true);
    await queryRunner.dropTable('billing_plans', true);
  }
}
