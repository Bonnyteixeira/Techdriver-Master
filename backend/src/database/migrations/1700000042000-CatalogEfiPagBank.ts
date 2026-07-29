import { MigrationInterface, QueryRunner } from 'typeorm';

// Payment Routing Engine — Fase 1: os 6 gateways oficiais da diretriz são
// Asaas/Mercado Pago/Stripe/Pagar.me/PagBank/Efí. PagBank é o rebranding real
// da PagSeguro (mesma empresa, API evoluída) — renomeia a linha existente em
// vez de duplicar. Efí (ex-Gerencianet) é gateway novo no catálogo.
export class CatalogEfiPagBank1700000042000 implements MigrationInterface {
  name = 'CatalogEfiPagBank1700000042000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      UPDATE payment_providers SET code = 'PAGBANK', nome = 'PagBank', implementado = true WHERE code = 'PAGSEGURO';
      INSERT INTO payment_providers (code, nome, implementado) VALUES ('EFI', 'Efí', true)
        ON CONFLICT (code) DO NOTHING;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DELETE FROM payment_providers WHERE code = 'EFI';
      UPDATE payment_providers SET code = 'PAGSEGURO', nome = 'PagSeguro' WHERE code = 'PAGBANK';
    `);
  }
}
