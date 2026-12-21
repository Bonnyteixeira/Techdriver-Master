import { MigrationInterface, QueryRunner } from 'typeorm';

// Serviços Personalizados — modelo simples (decisão de produto, 2026-12):
// a franquia cria o serviço com um PREÇO FIXO (ex.: Wi-Fi R$ 8,00), o
// passageiro escolhe e o valor soma na corrida, o motorista aceita oferecer.
// Saem as configurações avançadas (6 tipos de preço, compatibilidade,
// elegibilidade, 9 regras operacionais, multa, upload, aprovação, áreas
// geográficas) — 4 dessas regras travavam o app se ligadas.
//
// Para cada serviço:
//  - `config` passa a ter só `precificacao` {tipo FIXO, valor} e a
//    `distribuicao` que já existia (o rateio motorista/franquia de quem já
//    configurou continua valendo; sem rateio = comissão do plano do motorista);
//  - `disponibilidade` = AMBOS (passageiro escolhe, motorista aceita);
//  - quem estava ATIVO com preço que NÃO era fixo vira INATIVO: o valor
//    antigo era R$/km, %, etc. e não pode virar reais fixos sem a franquia
//    revisar — ela reativa no painel depois de conferir o preço.
// Irreversível de propósito (o down não recria a configuração apagada).
export class SimplificaServicosPersonalizados1700000299000 implements MigrationInterface {
  name = 'SimplificaServicosPersonalizados1700000299000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE custom_services
         SET status = 'INATIVO'
       WHERE status = 'ATIVO'
         AND coalesce(config->'precificacao'->>'tipo', 'FIXO') <> 'FIXO'
    `);
    await queryRunner.query(`
      UPDATE custom_services
         SET disponibilidade = 'AMBOS',
             config = jsonb_strip_nulls(jsonb_build_object(
               'precificacao', jsonb_build_object(
                 'tipo', 'FIXO',
                 'valor', CASE
                   WHEN coalesce(config->'precificacao'->>'valor', '') ~ '^[0-9]+(\\.[0-9]+)?$'
                     THEN round((config->'precificacao'->>'valor')::numeric, 2)
                   ELSE 0
                 END
               ),
               'distribuicao', config->'distribuicao'
             ))
    `);
  }

  public async down(): Promise<void> {
    // Sem volta: a configuração avançada removida não é recriada.
  }
}
