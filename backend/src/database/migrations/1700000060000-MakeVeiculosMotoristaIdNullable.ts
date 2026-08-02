import { MigrationInterface, QueryRunner } from 'typeorm';

// Achado real na validação E2E do autocadastro de motorista (POST /drivers/register):
// a entity Veiculo já declarava `motoristaId` como `nullable: true` (e o próprio
// CreateVeiculoDto do admin panel trata `motoristaId` como opcional — "cadastrar
// veículo, vincular motorista depois" é um fluxo válido), mas a coluna no Postgres
// continuava NOT NULL desde a migration original. Mesma classe de drift schema↔entity
// já corrigida antes para passageiros/motoristas (migrations 1700000054000/1700000057000).
// O autocadastro do motorista é o primeiro código a de fato inserir um Veiculo sem
// motorista_id (cria o veículo antes do motorista existir) e por isso foi o primeiro
// a expor o bug: 500 "null value in column motorista_id violates not-null constraint".
export class MakeVeiculosMotoristaIdNullable1700000060000 implements MigrationInterface {
  name = 'MakeVeiculosMotoristaIdNullable1700000060000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "veiculos" ALTER COLUMN "motorista_id" DROP NOT NULL`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE "veiculos" ALTER COLUMN "motorista_id" SET NOT NULL`);
  }
}
