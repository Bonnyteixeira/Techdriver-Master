import { MigrationInterface, QueryRunner, Table, TableIndex } from 'typeorm';

export class CreateWebsiteTables1700000005000 implements MigrationInterface {
  name = 'CreateWebsiteTables1700000005000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({
      name: 'leads',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'email', type: 'varchar' },
        { name: 'phone', type: 'varchar', isNullable: true },
        { name: 'whatsapp', type: 'varchar', isNullable: true },
        { name: 'type', type: 'enum', enum: ['CONTACT', 'FRANCHISE', 'WHITE_LABEL', 'DRIVER', 'INVESTOR', 'OTHER'], default: "'CONTACT'" },
        { name: 'status', type: 'enum', enum: ['NOVO', 'EM_CONTATO', 'QUALIFICADO', 'CONVERTIDO', 'PERDIDO'], default: "'NOVO'" },
        { name: 'message', type: 'text', isNullable: true },
        { name: 'city', type: 'varchar', isNullable: true },
        { name: 'state', type: 'varchar', length: '2', isNullable: true },
        { name: 'cep', type: 'varchar', length: '10', isNullable: true },
        { name: 'capital', type: 'varchar', isNullable: true },
        { name: 'experience', type: 'text', isNullable: true },
        { name: 'interest', type: 'varchar', isNullable: true },
        { name: 'metadata', type: 'jsonb', isNullable: true },
        { name: 'source', type: 'varchar', isNullable: true },
        { name: 'assigned_to', type: 'uuid', isNullable: true },
        { name: 'notes', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'website_content',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'section', type: 'varchar', length: '100' },
        { name: 'key', type: 'varchar', length: '100' },
        { name: 'value', type: 'text' },
        { name: 'type', type: 'enum', enum: ['TEXT', 'HTML', 'JSON', 'IMAGE_URL'], default: "'TEXT'" },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'updated_by', type: 'uuid', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createIndex('leads', new TableIndex({ name: 'IDX_leads_type', columnNames: ['type'] }));
    await queryRunner.createIndex('leads', new TableIndex({ name: 'IDX_leads_status', columnNames: ['status'] }));
    await queryRunner.createIndex('leads', new TableIndex({ name: 'IDX_leads_created_at', columnNames: ['created_at'] }));
    await queryRunner.createIndex('website_content', new TableIndex({ name: 'IDX_website_content_section_key', columnNames: ['section', 'key'], isUnique: true }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('website_content', true);
    await queryRunner.dropTable('leads', true);
  }
}
