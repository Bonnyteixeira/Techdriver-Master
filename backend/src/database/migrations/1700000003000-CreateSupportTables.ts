import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateSupportTables1700000003000 implements MigrationInterface {
  name = 'CreateSupportTables1700000003000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({
      name: 'cities',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'name', type: 'varchar', length: '100' },
        { name: 'state', type: 'varchar', length: '2' },
        { name: 'country', type: 'varchar', length: '5', default: "'BR'" },
        { name: 'lat', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'lng', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'settings',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'key', type: 'varchar', length: '100' },
        { name: 'value', type: 'text' },
        { name: 'type', type: 'enum', enum: ['STRING', 'NUMBER', 'BOOLEAN', 'JSON'], default: "'STRING'" },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'notifications',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'user_id', type: 'uuid' },
        { name: 'user_type', type: 'enum', enum: ['MOTORISTA', 'PASSAGEIRO', 'ADMIN'], default: "'ADMIN'" },
        { name: 'title', type: 'varchar', length: '200' },
        { name: 'body', type: 'text' },
        { name: 'type', type: 'enum', enum: ['RIDE', 'PAYMENT', 'SYSTEM', 'PROMO', 'ALERT'], default: "'SYSTEM'" },
        { name: 'data', type: 'jsonb', isNullable: true },
        { name: 'is_read', type: 'boolean', default: false },
        { name: 'read_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'audit_logs',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'user_id', type: 'uuid', isNullable: true },
        { name: 'action', type: 'varchar', length: '100' },
        { name: 'resource', type: 'varchar', length: '100' },
        { name: 'resource_id', type: 'varchar', isNullable: true },
        { name: 'old_value', type: 'jsonb', isNullable: true },
        { name: 'new_value', type: 'jsonb', isNullable: true },
        { name: 'ip_address', type: 'varchar', length: '45', isNullable: true },
        { name: 'user_agent', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'ratings',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'ride_id', type: 'uuid' },
        { name: 'rater_id', type: 'uuid' },
        { name: 'rated_id', type: 'uuid' },
        { name: 'rater_type', type: 'enum', enum: ['MOTORISTA', 'PASSAGEIRO'] },
        { name: 'score', type: 'decimal', precision: 2, scale: 1 },
        { name: 'comment', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'tracking_locations',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'driver_id', type: 'uuid' },
        { name: 'ride_id', type: 'uuid', isNullable: true },
        { name: 'lat', type: 'decimal', precision: 10, scale: 7 },
        { name: 'lng', type: 'decimal', precision: 10, scale: 7 },
        { name: 'speed', type: 'decimal', precision: 6, scale: 2, isNullable: true },
        { name: 'heading', type: 'decimal', precision: 5, scale: 2, isNullable: true },
        { name: 'accuracy', type: 'decimal', precision: 8, scale: 2, isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // Indexes
    await queryRunner.createIndex('notifications', new TableIndex({ name: 'IDX_notifications_user_id', columnNames: ['user_id'] }));
    await queryRunner.createIndex('notifications', new TableIndex({ name: 'IDX_notifications_is_read', columnNames: ['is_read'] }));
    await queryRunner.createIndex('audit_logs', new TableIndex({ name: 'IDX_audit_logs_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('audit_logs', new TableIndex({ name: 'IDX_audit_logs_created_at', columnNames: ['created_at'] }));
    await queryRunner.createIndex('tracking_locations', new TableIndex({ name: 'IDX_tracking_driver_id', columnNames: ['driver_id'] }));
    await queryRunner.createIndex('tracking_locations', new TableIndex({ name: 'IDX_tracking_ride_id', columnNames: ['ride_id'] }));
    await queryRunner.createIndex('settings', new TableIndex({ name: 'IDX_settings_tenant_key', columnNames: ['tenant_id', 'key'], isUnique: true }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('tracking_locations', true);
    await queryRunner.dropTable('ratings', true);
    await queryRunner.dropTable('audit_logs', true);
    await queryRunner.dropTable('notifications', true);
    await queryRunner.dropTable('settings', true);
    await queryRunner.dropTable('cities', true);
  }
}
