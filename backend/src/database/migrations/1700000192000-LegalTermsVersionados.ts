import { MigrationInterface, QueryRunner } from 'typeorm';

// ─────────────────────────────────────────────────────────────────────────────
//  RN-040 — Termos versionados servidos pelo backend. Antes o texto dos termos
//  do passageiro era fixo no app e a versão gravada era sempre '1.0' (nada
//  forçava novo aceite quando o texto mudava); o motorista não tinha termo de
//  dados nenhum. Uma linha por (público, documento, versão); a versão vigente
//  é a publicada mais recente. Termos são da REDE (a Matriz governa a
//  plataforma) — sem tenant_id, portanto sem RLS (mesmo caso de `tenants`).
//  A 1.0 é semeada com o texto que estava fixo no app, para os aceites já
//  gravados como '1.0' continuarem válidos.
// ─────────────────────────────────────────────────────────────────────────────
const TEXTO_PASSAGEIRO = `Bem-vindo ao TechDriver!

Ao criar uma conta, você concorda com os seguintes Termos de Uso, Política de Privacidade, tratamento de dados pessoais (LGPD) e Regras de Utilização do Serviço.

1. USO DA PLATAFORMA
O aplicativo TechDriver conecta passageiros e motoristas parceiros para realização de viagens urbanas. O uso está condicionado ao cumprimento destes termos.

2. DADOS PESSOAIS
Seus dados são coletados e armazenados conforme nossa Política de Privacidade, em conformidade com a LGPD (Lei 13.709/2018). Utilizamos seus dados exclusivamente para prestação dos serviços da plataforma.

3. RESPONSABILIDADES
O passageiro é responsável pelas informações fornecidas no cadastro.

4. PAGAMENTOS
Os valores das corridas são determinados pelo sistema e pela franquia operante na cidade, conforme os métodos de pagamento configurados.

5. CANCELAMENTOS
Cancelamentos pré-match são gratuitos. Cancelamentos pós-match podem estar sujeitos a taxa.

6. ALTERAÇÕES
A TechDriver reserva-se o direito de atualizar estes termos; a cada nova versão um novo aceite será solicitado no aplicativo.`;

const TEXTO_LGPD_MOTORISTA = `Tratamento de dados pessoais do motorista parceiro (LGPD — Lei 13.709/2018)

1. DADOS COLETADOS
Dados de identificação (nome, CPF, data de nascimento, CNH), contato, endereço, dados do veículo, documentos enviados, conta de recebimento, foto de perfil e localização durante o uso do aplicativo no modo operacional.

2. FINALIDADE
Análise e aprovação do cadastro pela franquia, intermediação de corridas, segurança dos passageiros e do motorista, repasse de valores e cumprimento de obrigações legais e regulatórias.

3. COMPARTILHAMENTO
Com a franquia operante na cidade, com o passageiro da corrida (nome, foto, veículo e localização durante a viagem) e com prestadores necessários à operação (meios de pagamento, mapas, notificações), sempre no limite da finalidade.

4. DIREITOS DO TITULAR
Acesso, correção, portabilidade, exclusão e revogação do consentimento pelos canais do aplicativo (Central de Segurança e Excluir Conta).

5. ALTERAÇÕES
A cada nova versão deste termo um novo aceite será solicitado no aplicativo.`;

const DOCS: Array<[string, string, string, string]> = [
  // [publico, document_type, titulo, conteudo]
  ['PASSAGEIRO', 'TERMOS_USO', 'Termos de Uso', TEXTO_PASSAGEIRO],
  ['PASSAGEIRO', 'POLITICA_PRIVACIDADE', 'Política de Privacidade', TEXTO_PASSAGEIRO],
  ['PASSAGEIRO', 'LGPD', 'Tratamento de dados pessoais (LGPD)', TEXTO_PASSAGEIRO],
  ['PASSAGEIRO', 'REGRAS_USO', 'Regras de Utilização do Serviço', TEXTO_PASSAGEIRO],
  ['MOTORISTA', 'LGPD', 'Tratamento de dados pessoais (LGPD)', TEXTO_LGPD_MOTORISTA],
];

export class LegalTermsVersionados1700000192000 implements MigrationInterface {
  name = 'LegalTermsVersionados1700000192000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE IF NOT EXISTS "legal_terms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "publico" varchar(20) NOT NULL,
        "document_type" varchar(40) NOT NULL,
        "versao" varchar(20) NOT NULL,
        "titulo" varchar(200) NOT NULL,
        "conteudo" text NOT NULL,
        "obrigatorio" boolean NOT NULL DEFAULT true,
        "publicado_em" TIMESTAMP NOT NULL DEFAULT now(),
        "publicado_por" uuid NULL,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_legal_terms" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_legal_terms_publico" CHECK ("publico" IN ('PASSAGEIRO', 'MOTORISTA')),
        CONSTRAINT "CHK_legal_terms_document_type" CHECK ("document_type" ~ '^[A-Z][A-Z_]{1,39}$')
      )
    `);
    await qr.query(`CREATE UNIQUE INDEX IF NOT EXISTS "UQ_legal_terms_publico_doc_versao" ON "legal_terms" ("publico", "document_type", "versao")`);
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_legal_terms_vigente" ON "legal_terms" ("publico", "document_type", "publicado_em" DESC)`);
    // Consulta de pendências de reaceite (usuário × documento × versão).
    await qr.query(`CREATE INDEX IF NOT EXISTS "IDX_consent_records_user_doc" ON "consent_records" ("user_id", "document_type", "term_version")`);
    for (const [publico, doc, titulo, conteudo] of DOCS) {
      await qr.query(
        `INSERT INTO "legal_terms" ("publico", "document_type", "versao", "titulo", "conteudo", "publicado_em")
         VALUES ($1, $2, '1.0', $3, $4, '2026-01-01T00:00:00Z') ON CONFLICT DO NOTHING`,
        [publico, doc, titulo, conteudo],
      );
    }
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP INDEX IF EXISTS "IDX_consent_records_user_doc"`);
    await qr.query(`DROP TABLE IF EXISTS "legal_terms"`);
  }
}
