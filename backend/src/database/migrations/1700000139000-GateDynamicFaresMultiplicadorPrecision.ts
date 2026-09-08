import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Enterprise Tarifas Dinâmicas — `CorridasService.finalizar()` calcula
// `multiplicador = +(1 + acrescimoPercentual/100).toFixed(4)` (4 casas) e usa
// ESSE valor pra derivar `valor_total`. A coluna, porém, era
// `numeric(4,2)` — truncava o multiplicador armazenado pra 2 casas. Com
// percentuais somados fracionários (ex.: 12,5% → 1,125 → gravava 1,13) uma
// reconciliação a nível de banco `tarifa_base × tarifa_dinamica_multiplicador`
// divergia do `valor_total` (que estava certo) por alguns centavos. Percentuais
// inteiros (10/20/25%) nunca foram afetados.
//
// Alarga pra numeric(6,4): comporta os mesmos 4 decimais que o código já
// produz (máx. 6,0000 = teto de 500% do DTO + folga). Aditivo, sem perda —
// valores existentes (1,00 / 1,20 …) cabem sem alteração.
export class GateDynamicFaresMultiplicadorPrecision1700000139000 implements MigrationInterface {
  name = 'GateDynamicFaresMultiplicadorPrecision1700000139000';

  async up(qr: QueryRunner): Promise<void> {
    // ALTER COLUMN TYPE numeric(6,4) reescreve a tabela inteira (1M+ corridas) —
    // acima do statement_timeout do pool. Como todo valor de numeric(4,2) já é
    // válido em numeric(6,4) sem perda, é seguro: só zera o timeout desta txn.
    await qr.query(`SET LOCAL statement_timeout = 0`);
    await qr.query(
      `ALTER TABLE corridas
       ALTER COLUMN tarifa_dinamica_multiplicador TYPE numeric(6,4)`,
    );
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(
      `ALTER TABLE corridas
       ALTER COLUMN tarifa_dinamica_multiplicador TYPE numeric(4,2)
       USING ROUND(tarifa_dinamica_multiplicador, 2)::numeric(4,2)`,
    );
  }
}
