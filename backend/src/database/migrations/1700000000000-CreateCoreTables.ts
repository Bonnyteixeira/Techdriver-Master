import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateCoreTables1700000000000 implements MigrationInterface {
  name = 'CreateCoreTables1700000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.createTable(new Table({
      name: 'tenants',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'slug', type: 'varchar', length: '100', isUnique: true },
        { name: 'tenant_type', type: 'enum', enum: ['PROPRIA', 'FRANQUIA', 'WHITE_LABEL'], default: "'FRANQUIA'" },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'EM_ANALISE', 'ATIVO', 'SUSPENSO', 'BLOQUEADO', 'ENCERRADO'], default: "'PENDENTE'" },
        { name: 'document', type: 'varchar', isNullable: true },
        { name: 'contact_email', type: 'varchar' },
        { name: 'contact_phone', type: 'varchar', isNullable: true },
        { name: 'address', type: 'varchar', isNullable: true },
        { name: 'city', type: 'varchar', isNullable: true },
        { name: 'state', type: 'varchar', length: '2', isNullable: true },
        { name: 'country', type: 'varchar', length: '5', default: "'BR'" },
        { name: 'app_name', type: 'varchar', isNullable: true },
        { name: 'logo_url', type: 'varchar', isNullable: true },
        { name: 'icon_url', type: 'varchar', isNullable: true },
        { name: 'splash_url', type: 'varchar', isNullable: true },
        { name: 'primary_color', type: 'varchar', length: '20', default: "'#0055FF'" },
        { name: 'secondary_color', type: 'varchar', length: '20', default: "'#111111'" },
        { name: 'accent_color', type: 'varchar', length: '20', isNullable: true },
        { name: 'font_family', type: 'varchar', default: "'Inter'" },
        { name: 'suspension_reason', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
        { name: 'deleted_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'users',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'email', type: 'varchar', isUnique: true },
        { name: 'phone', type: 'varchar', isNullable: true },
        { name: 'password_hash', type: 'varchar' },
        { name: 'role', type: 'enum', enum: ['MASTER_ADMIN', 'SUPER_ADMIN', 'TENANT_ADMIN', 'MANAGER', 'SUPERVISOR', 'OPERATOR', 'FINANCIAL', 'SUPPORT', 'DRIVER', 'PASSENGER', 'FRANCHISEE'], default: "'TENANT_ADMIN'" },
        { name: 'status', type: 'enum', enum: ['ATIVO', 'INATIVO', 'BLOQUEADO', 'PENDENTE'], default: "'ATIVO'" },
        { name: 'last_login_at', type: 'timestamp', isNullable: true },
        { name: 'mfa_enabled', type: 'boolean', default: false },
        { name: 'mfa_secret', type: 'varchar', isNullable: true },
        { name: 'refresh_token', type: 'varchar', isNullable: true },
        { name: 'reset_password_token', type: 'varchar', isNullable: true },
        { name: 'reset_password_expiry', type: 'timestamp', isNullable: true },
        { name: 'fcm_token', type: 'varchar', isNullable: true },
        { name: 'fcm_token_updated_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
        { name: 'deleted_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createForeignKey('users', new TableForeignKey({
      columnNames: ['tenant_id'],
      referencedColumnNames: ['id'],
      referencedTableName: 'tenants',
      onDelete: 'SET NULL',
    }));

    await queryRunner.createIndex('users', new TableIndex({ name: 'IDX_users_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('users', new TableIndex({ name: 'IDX_users_email', columnNames: ['email'] }));
    await queryRunner.createIndex('tenants', new TableIndex({ name: 'IDX_tenants_slug', columnNames: ['slug'] }));
    await queryRunner.createIndex('tenants', new TableIndex({ name: 'IDX_tenants_status', columnNames: ['status'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('users', true);
    await queryRunner.dropTable('tenants', true);
  }
}
