import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Serviços Personalizados — a divisão da receita de cada serviço passa a
 * seguir SEMPRE a modalidade de cobrança do motorista (Comissão/Híbrido: a
 * franquia fica com o % do plano; Mensalista/Diarista: 100% do motorista).
 * Remove a divisão manual por serviço (`config.distribuicao`), que vinha das
 * telas antigas e podia até carregar uma parte da Matriz.
 * Irreversível de propósito: a divisão manual não volta a existir.
 */
export class ServicosPersonalizadosDivisaoPelaModalidade1700000299100 implements MigrationInterface {
  name = 'ServicosPersonalizadosDivisaoPelaModalidade1700000299100';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`UPDATE custom_services SET config = config - 'distribuicao' WHERE config ? 'distribuicao'`);
  }

  public async down(): Promise<void> {
    // Nada a desfazer.
  }
}
