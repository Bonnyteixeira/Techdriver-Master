import { MigrationInterface, QueryRunner } from 'typeorm';

// Tela de Oferta de Corrida (mobile motorista) fullscreen: o card antigo não
// tinha onde exibir paradas intermediárias nem uma observação livre do
// passageiro no pedido — porque `corridas` nunca teve essas colunas. Nenhum
// fluxo (passageiro/dispatch/pricing) preenche `paradas`/`observacao_passageiro`
// ainda — isso só prepara a estrutura real (ver RideOfferDto.paradas/observacao)
// para quando o app do passageiro passar a enviá-las; até lá, a tela trata
// ambas como ausentes/vazias.
export class AddParadasAndObservacaoToCorridas1700000068000 implements MigrationInterface {
  name = 'AddParadasAndObservacaoToCorridas1700000068000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas
        ADD COLUMN IF NOT EXISTS paradas JSONB,
        ADD COLUMN IF NOT EXISTS observacao_passageiro TEXT;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE corridas
        DROP COLUMN IF EXISTS paradas,
        DROP COLUMN IF EXISTS observacao_passageiro;
    `);
  }
}
