import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateAdvancedTables1700000004000 implements MigrationInterface {
  name = 'CreateAdvancedTables1700000004000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({
      name: 'franchisees',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'document', type: 'varchar', length: '20' },
        { name: 'email', type: 'varchar' },
        { name: 'phone', type: 'varchar', isNullable: true },
        { name: 'city', type: 'varchar', isNullable: true },
        { name: 'state', type: 'varchar', length: '2', isNullable: true },
        { name: 'royalty_percent', type: 'decimal', precision: 5, scale: 2, default: 5 },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'ATIVO', 'SUSPENSO', 'ENCERRADO'], default: "'PENDENTE'" },
        { name: 'contract_start', type: 'date', isNullable: true },
        { name: 'contract_end', type: 'date', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'franchisee_royalties',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'franchisee_id', type: 'uuid' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'period_month', type: 'integer' },
        { name: 'period_year', type: 'integer' },
        { name: 'gross_revenue', type: 'decimal', precision: 12, scale: 2 },
        { name: 'royalty_percent', type: 'decimal', precision: 5, scale: 2 },
        { name: 'royalty_amount', type: 'decimal', precision: 12, scale: 2 },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'PAGO', 'ATRASADO', 'CANCELADO'], default: "'PENDENTE'" },
        { name: 'due_date', type: 'date', isNullable: true },
        { name: 'paid_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'branding',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isUnique: true },
        { name: 'app_name', type: 'varchar', isNullable: true },
        { name: 'logo_url', type: 'varchar', isNullable: true },
        { name: 'icon_url', type: 'varchar', isNullable: true },
        { name: 'primary_color', type: 'varchar', length: '20', isNullable: true },
        { name: 'secondary_color', type: 'varchar', length: '20', isNullable: true },
        { name: 'custom_domain', type: 'varchar', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'marketplace_partners',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'name', type: 'varchar', length: '200' },
        { name: 'category', type: 'enum', enum: ['OFICINA', 'LAVA_RAPIDO', 'SEGURADORA', 'RASTREADOR', 'PECAS', 'BENEFICIO', 'OUTRO'] },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'logo_url', type: 'varchar', isNullable: true },
        { name: 'website_url', type: 'varchar', isNullable: true },
        { name: 'discount_percent', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'ai_logs',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'type', type: 'enum', enum: ['FRAUD_CHECK', 'DYNAMIC_PRICING', 'DEMAND_FORECAST', 'ROUTE_OPTIMIZE'] },
        { name: 'input', type: 'jsonb', isNullable: true },
        { name: 'output', type: 'jsonb', isNullable: true },
        { name: 'score', type: 'decimal', precision: 5, scale: 4, isNullable: true },
        { name: 'action_taken', type: 'varchar', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'siem_events',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'user_id', type: 'uuid', isNullable: true },
        { name: 'event_type', type: 'varchar', length: '100' },
        { name: 'severity', type: 'enum', enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'], default: "'LOW'" },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'ip_address', type: 'varchar', length: '45', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'lgpd_requests',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'user_id', type: 'uuid' },
        { name: 'type', type: 'enum', enum: ['EXPORT', 'DELETE', 'CORRECTION', 'PORTABILITY'] },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'EM_PROCESSAMENTO', 'CONCLUIDO', 'REJEITADO'], default: "'PENDENTE'" },
        { name: 'notes', type: 'text', isNullable: true },
        { name: 'completed_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'consent_records',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'user_id', type: 'uuid' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'consent_type', type: 'varchar', length: '100' },
        { name: 'granted', type: 'boolean', default: true },
        { name: 'ip_address', type: 'varchar', length: '45', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'tenant_locales',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isUnique: true },
        { name: 'language', type: 'varchar', length: '10', default: "'pt-BR'" },
        { name: 'currency', type: 'varchar', length: '10', default: "'BRL'" },
        { name: 'timezone', type: 'varchar', length: '50', default: "'America/Sao_Paulo'" },
        { name: 'date_format', type: 'varchar', length: '20', default: "'DD/MM/YYYY'" },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createForeignKey('franchisee_royalties', new TableForeignKey({ columnNames: ['franchisee_id'], referencedColumnNames: ['id'], referencedTableName: 'franchisees', onDelete: 'CASCADE' }));

    await queryRunner.createIndex('siem_events', new TableIndex({ name: 'IDX_siem_severity', columnNames: ['severity'] }));
    await queryRunner.createIndex('siem_events', new TableIndex({ name: 'IDX_siem_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('franchisees', new TableIndex({ name: 'IDX_franchisees_tenant_id', columnNames: ['tenant_id'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('tenant_locales', true);
    await queryRunner.dropTable('consent_records', true);
    await queryRunner.dropTable('lgpd_requests', true);
    await queryRunner.dropTable('siem_events', true);
    await queryRunner.dropTable('ai_logs', true);
    await queryRunner.dropTable('marketplace_partners', true);
    await queryRunner.dropTable('branding', true);
    await queryRunner.dropTable('franchisee_royalties', true);
    await queryRunner.dropTable('franchisees', true);
  }
}
