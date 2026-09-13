import { MigrationInterface, QueryRunner, TableColumn } from 'typeorm';

// Gate 8 (2026-09) — Storage Corporativo: registra ONDE cada anexo real vive
// (local = embutido no próprio file_url, como sempre foi; s3 = objeto num
// bucket S3-compatível — MinIO/R2/S3). Linhas existentes (todas de antes
// desta migration) ficam com ambas as colunas NULL, que StorageService trata
// exatamente como "local" na hora de apagar — comportamento idêntico ao
// anterior, nada quebra.
export class MessagingStorageProvider1700000152000 implements MigrationInterface {
  name = 'MessagingStorageProvider1700000152000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumns('messages', [
      new TableColumn({ name: 'storage_provider', type: 'varchar', length: '10', isNullable: true }),
      new TableColumn({ name: 'storage_key', type: 'varchar', length: '500', isNullable: true }),
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn('messages', 'storage_key');
    await queryRunner.dropColumn('messages', 'storage_provider');
  }
}
