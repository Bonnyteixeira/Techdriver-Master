import { MigrationInterface, QueryRunner } from 'typeorm';

// `Wallet.ownerId` sempre foi declarado `unique: true` na entity, mas o
// schema real só tinha um índice comum (IDX_wallets_owner_id) — achado ao
// vivo testando a Carteira do passageiro: dois findOrCreateWallet()
// concorrentes pro mesmo owner (ex.: duas chamadas simultâneas antes da
// primeira carteira existir) podiam criar duas linhas pra um único dono,
// cada débito/crédito subsequente pegando uma aleatoriamente (Financial
// Settlement Engine já usa lock pessimista por linha, mas isso não ajuda se
// existem duas linhas pra travar). Sem duplicata hoje (checado antes de
// aplicar); a constraint fecha a janela de corrida daqui pra frente.
export class AddWalletsOwnerIdUniqueConstraint1700000091000 implements MigrationInterface {
  name = 'AddWalletsOwnerIdUniqueConstraint1700000091000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_wallets_owner_id";`);
    await qr.query(`ALTER TABLE wallets ADD CONSTRAINT "UQ_wallets_owner_id" UNIQUE (owner_id);`);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`ALTER TABLE wallets DROP CONSTRAINT IF EXISTS "UQ_wallets_owner_id";`);
    await qr.query(`CREATE INDEX "IDX_wallets_owner_id" ON wallets(owner_id);`);
  }
}
