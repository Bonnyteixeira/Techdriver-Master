import { MigrationInterface, QueryRunner, Table, TableForeignKey, TableIndex } from 'typeorm';

export class CreateOperationalTables1700000001000 implements MigrationInterface {
  name = 'CreateOperationalTables1700000001000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // ─── Motoristas ────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'motoristas',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'user_id', type: 'uuid', isNullable: true },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'email', type: 'varchar', isUnique: true },
        { name: 'phone', type: 'varchar' },
        { name: 'cpf', type: 'varchar', length: '14', isNullable: true },
        { name: 'birth_date', type: 'date', isNullable: true },
        { name: 'cnh', type: 'varchar', length: '20', isNullable: true },
        { name: 'cnh_category', type: 'varchar', length: '5', isNullable: true },
        { name: 'cnh_expiry', type: 'date', isNullable: true },
        { name: 'photo_url', type: 'varchar', isNullable: true },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'EM_ANALISE', 'ATIVO', 'INATIVO', 'SUSPENSO', 'BLOQUEADO', 'REPROVADO'], default: "'PENDENTE'" },
        { name: 'online_status', type: 'enum', enum: ['ONLINE', 'OFFLINE', 'OCUPADO'], default: "'OFFLINE'" },
        { name: 'current_lat', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'current_lng', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'location_updated_at', type: 'timestamp', isNullable: true },
        { name: 'rating', type: 'decimal', precision: 3, scale: 2, default: 5.0 },
        { name: 'total_rides', type: 'integer', default: 0 },
        { name: 'pix_key', type: 'varchar', isNullable: true },
        { name: 'pix_key_type', type: 'varchar', length: '10', isNullable: true },
        { name: 'fcm_token', type: 'varchar', isNullable: true },
        { name: 'asaas_customer_id', type: 'varchar', isNullable: true },
        { name: 'rejection_reason', type: 'text', isNullable: true },
        { name: 'suspension_reason', type: 'text', isNullable: true },
        { name: 'password_hash', type: 'varchar', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
        { name: 'deleted_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    await queryRunner.createTable(new Table({
      name: 'driver_documents',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'motorista_id', type: 'uuid' },
        { name: 'type', type: 'enum', enum: ['CNH', 'RG', 'CPF', 'COMPROVANTE_RESIDENCIA', 'FOTO_SELFIE', 'ANTECEDENTES', 'VEICULO_FOTO', 'VEICULO_DOCUMENTO'] },
        { name: 'url', type: 'varchar' },
        { name: 'status', type: 'enum', enum: ['PENDENTE', 'APROVADO', 'REPROVADO'], default: "'PENDENTE'" },
        { name: 'rejection_reason', type: 'text', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Passageiros ────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'passageiros',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'name', type: 'varchar', length: '255' },
        { name: 'email', type: 'varchar', isUnique: true },
        { name: 'phone', type: 'varchar' },
        { name: 'cpf', type: 'varchar', length: '14', isNullable: true },
        { name: 'birth_date', type: 'date', isNullable: true },
        { name: 'photo_url', type: 'varchar', isNullable: true },
        { name: 'status', type: 'enum', enum: ['ATIVO', 'INATIVO', 'BLOQUEADO', 'PENDENTE'], default: "'ATIVO'" },
        { name: 'rating', type: 'decimal', precision: 3, scale: 2, default: 5.0 },
        { name: 'total_rides', type: 'integer', default: 0 },
        { name: 'fcm_token', type: 'varchar', isNullable: true },
        { name: 'asaas_customer_id', type: 'varchar', isNullable: true },
        { name: 'password_hash', type: 'varchar', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
        { name: 'deleted_at', type: 'timestamp', isNullable: true },
      ],
    }), true);

    // ─── Veículos ───────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'veiculos',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'motorista_id', type: 'uuid' },
        { name: 'brand', type: 'varchar', length: '100' },
        { name: 'model', type: 'varchar', length: '100' },
        { name: 'year', type: 'integer' },
        { name: 'color', type: 'varchar', length: '50' },
        { name: 'plate', type: 'varchar', length: '10' },
        { name: 'renavam', type: 'varchar', length: '20', isNullable: true },
        { name: 'category', type: 'varchar', length: '50', isNullable: true },
        { name: 'is_active', type: 'boolean', default: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // ─── Corridas ───────────────────────────────────────────────────────────────
    await queryRunner.createTable(new Table({
      name: 'corridas',
      columns: [
        { name: 'id', type: 'uuid', isPrimary: true, default: 'uuid_generate_v4()' },
        { name: 'tenant_id', type: 'uuid' },
        { name: 'passageiro_id', type: 'uuid' },
        { name: 'motorista_id', type: 'uuid', isNullable: true },
        { name: 'veiculo_id', type: 'uuid', isNullable: true },
        { name: 'status', type: 'enum', enum: ['SOLICITADA', 'BUSCANDO_MOTORISTA', 'MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO', 'FINALIZADA', 'CANCELADA'], default: "'SOLICITADA'" },
        { name: 'origem_endereco', type: 'varchar' },
        { name: 'origem_lat', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'origem_lng', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'destino_endereco', type: 'varchar' },
        { name: 'destino_lat', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'destino_lng', type: 'decimal', precision: 10, scale: 7, isNullable: true },
        { name: 'distancia_km', type: 'decimal', precision: 8, scale: 2, isNullable: true },
        { name: 'duracao_minutos', type: 'integer', isNullable: true },
        { name: 'tarifa_base', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'tarifa_dinamica_multiplicador', type: 'decimal', precision: 4, scale: 2, default: 1 },
        { name: 'valor_total', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'comissao_plataforma', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'valor_motorista', type: 'decimal', precision: 10, scale: 2, isNullable: true },
        { name: 'pagamento_metodo', type: 'enum', enum: ['PIX', 'CARTAO_CREDITO', 'CARTAO_DEBITO', 'CARTEIRA_DIGITAL', 'DINHEIRO'], isNullable: true },
        { name: 'pagamento_status', type: 'enum', enum: ['PENDENTE', 'APROVADO', 'RECUSADO', 'ESTORNADO'], default: "'PENDENTE'" },
        { name: 'rating_passageiro', type: 'decimal', precision: 2, scale: 1, isNullable: true },
        { name: 'rating_motorista', type: 'decimal', precision: 2, scale: 1, isNullable: true },
        { name: 'comentario_passageiro', type: 'text', isNullable: true },
        { name: 'cancelamento_motivo', type: 'enum', enum: ['PASSAGEIRO_CANCELOU', 'MOTORISTA_CANCELOU', 'TEMPO_ESGOTADO', 'PROBLEMA_TECNICO', 'MOTORISTA_NAO_ENCONTRADO'], isNullable: true },
        { name: 'cancelamento_descricao', type: 'text', isNullable: true },
        { name: 'aceito_at', type: 'timestamp', isNullable: true },
        { name: 'iniciado_at', type: 'timestamp', isNullable: true },
        { name: 'finalizado_at', type: 'timestamp', isNullable: true },
        { name: 'cancelado_at', type: 'timestamp', isNullable: true },
        { name: 'created_at', type: 'timestamp', default: 'now()' },
        { name: 'updated_at', type: 'timestamp', default: 'now()' },
      ],
    }), true);

    // Foreign keys
    await queryRunner.createForeignKey('driver_documents', new TableForeignKey({ columnNames: ['motorista_id'], referencedColumnNames: ['id'], referencedTableName: 'motoristas', onDelete: 'CASCADE' }));
    await queryRunner.createForeignKey('veiculos', new TableForeignKey({ columnNames: ['motorista_id'], referencedColumnNames: ['id'], referencedTableName: 'motoristas', onDelete: 'CASCADE' }));

    // Indexes
    await queryRunner.createIndex('motoristas', new TableIndex({ name: 'IDX_motoristas_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('motoristas', new TableIndex({ name: 'IDX_motoristas_status', columnNames: ['status'] }));
    await queryRunner.createIndex('passageiros', new TableIndex({ name: 'IDX_passageiros_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('corridas', new TableIndex({ name: 'IDX_corridas_tenant_id', columnNames: ['tenant_id'] }));
    await queryRunner.createIndex('corridas', new TableIndex({ name: 'IDX_corridas_status', columnNames: ['status'] }));
    await queryRunner.createIndex('corridas', new TableIndex({ name: 'IDX_corridas_passageiro_id', columnNames: ['passageiro_id'] }));
    await queryRunner.createIndex('corridas', new TableIndex({ name: 'IDX_corridas_motorista_id', columnNames: ['motorista_id'] }));
    await queryRunner.createIndex('corridas', new TableIndex({ name: 'IDX_corridas_created_at', columnNames: ['created_at'] }));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropTable('corridas', true);
    await queryRunner.dropTable('veiculos', true);
    await queryRunner.dropTable('passageiros', true);
    await queryRunner.dropTable('driver_documents', true);
    await queryRunner.dropTable('motoristas', true);
  }
}
