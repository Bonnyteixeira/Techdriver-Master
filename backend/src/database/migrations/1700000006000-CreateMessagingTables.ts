import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateMessagingTables1700000006000 implements MigrationInterface {
  name = 'CreateMessagingTables1700000006000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.createTable(new Table({
      name: 'conversations',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'type', type: 'enum', enum: ['DIRECT', 'GROUP', 'SUPPORT'], default: "'DIRECT'" },
        { name: 'name', type: 'varchar', length: '200', isNullable: true },
        { name: 'description', type: 'text', isNullable: true },
        { name: 'avatar_url', type: 'varchar', isNullable: true },
        { name: 'tenant_id', type: 'uuid', isNullable: true },
        { name: 'created_by', type: 'uuid' },
        { name: 'is_archived', type: 'boolean', default: false },
        { name: 'last_message_at', type: 'timestamp', isNullable: true },
        { name: 'last_message_preview', type: 'varchar', length: '300', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'conversation_members',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'conversation_id', type: 'uuid' },
        { name: 'user_id', type: 'uuid' },
        { name: 'role', type: 'enum', enum: ['ADMIN', 'MEMBER'], default: "'MEMBER'" },
        { name: 'last_read_at', type: 'timestamp', isNullable: true },
        { name: 'is_muted', type: 'boolean', default: false },
        { name: 'joined_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'messages',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'conversation_id', type: 'uuid' },
        { name: 'sender_id', type: 'uuid' },
        { name: 'content', type: 'text' },
        { name: 'type', type: 'enum', enum: ['TEXT', 'IMAGE', 'FILE', 'SYSTEM'], default: "'TEXT'" },
        { name: 'file_url', type: 'varchar', isNullable: true },
        { name: 'file_name', type: 'varchar', isNullable: true },
        { name: 'reply_to_id', type: 'uuid', isNullable: true },
        { name: 'is_edited', type: 'boolean', default: false },
        { name: 'edited_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'deleted_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createForeignKey('conversation_members', new TableForeignKey({
      columnNames: ['conversation_id'], referencedColumnNames: ['id'],
      referencedTableName: 'conversations', onDelete: 'CASCADE',
    }));
    await queryRunner.createForeignKey('messages', new TableForeignKey({
      columnNames: ['conversation_id'], referencedColumnNames: ['id'],
      referencedTableName: 'conversations', onDelete: 'CASCADE',
    }));

    await queryRunner.createIndex('conversations', new TableIndex({ name: 'IDX_conv_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('conversations', new TableIndex({ name: 'IDX_conv_last_msg', columnNames: ['last_message_at'] }));
    await queryRunner.createIndex('conversation_members', new TableIndex({ name: 'IDX_conv_member_conv_user', columnNames: ['conversation_id', 'user_id'], isUnique: true }));
    await queryRunner.createIndex('conversation_members', new TableIndex({ name: 'IDX_conv_member_user_id', columnNames: ['user_id'] }));
    await queryRunner.createIndex('messages', new TableIndex({ name: 'IDX_msg_conversation_id', columnNames: ['conversation_id'] }));
    await queryRunner.createIndex('messages', new TableIndex({ name: 'IDX_msg_created_at', columnNames: ['created_at'] }));
    await queryRunner.createIndex('messages', new TableIndex({ name: 'IDX_msg_sender_id', columnNames: ['sender_id'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('messages', true);
    await queryRunner.dropTable('conversation_members', true);
    await queryRunner.dropTable('conversations', true);
  }
}
