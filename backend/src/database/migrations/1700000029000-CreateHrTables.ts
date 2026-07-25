import { MigrationInterface, QueryRunner } from 'typeorm';

// Módulo Recursos Humanos — departamentos, funções/cargos e funcionários (fase 3 do
// roadmap). tenant_id NULL em qualquer das 3 tabelas = registro da própria Matriz
// (mesma convenção de escopo independente de DispatchSettings/Geofence). hr_employees
// pode se ligar a um User real (user_id) quando o funcionário recebe acesso ao
// sistema — decisão de produto: "Acesso ao Sistema" cria login funcional de
// verdade, não simulado (ver HrService.criarOuAtualizarAcesso).
export class CreateHrTables1700000029000 implements MigrationInterface {
  name = 'CreateHrTables1700000029000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TABLE hr_departments (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID,
        nome                   VARCHAR(160) NOT NULL,
        descricao              TEXT,
        gestor_responsavel_id  UUID,
        created_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_hr_departments_tenant_id ON hr_departments (tenant_id);

      CREATE TYPE hr_funcoes_nivel_enum AS ENUM ('Diretoria','Gerência','Supervisão','Operacional','Estagiário');
      CREATE TABLE hr_funcoes (
        id                 UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id          UUID,
        nome               VARCHAR(160) NOT NULL,
        descricao          TEXT,
        departamento_id    UUID,
        nivel_hierarquico  hr_funcoes_nivel_enum NOT NULL DEFAULT 'Operacional',
        permissoes_padrao  JSONB NOT NULL DEFAULT '{}',
        created_at         TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_hr_funcoes_tenant_id ON hr_funcoes (tenant_id);

      CREATE TYPE hr_employees_sexo_enum AS ENUM ('MASCULINO','FEMININO','OUTRO');
      CREATE TYPE hr_employees_estado_civil_enum AS ENUM ('SOLTEIRO','CASADO','DIVORCIADO','VIUVO','UNIAO_ESTAVEL');
      CREATE TYPE hr_employees_tipo_vinculo_enum AS ENUM ('CLT','PJ','TERCEIRIZADO','ESTAGIO','TEMPORARIO');
      CREATE TYPE hr_employees_status_enum AS ENUM ('ATIVO','INATIVO','AFASTADO');
      CREATE TYPE hr_employees_status_acesso_enum AS ENUM ('CONVITE_ENVIADO','AGUARDANDO_PRIMEIRO_ACESSO','ATIVO','BLOQUEADO','INATIVO');

      CREATE TABLE hr_employees (
        id                     UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id              UUID,
        user_id                UUID,
        foto                   TEXT,

        nome                   VARCHAR(200) NOT NULL,
        cpf                    VARCHAR(20) NOT NULL,
        rg                     VARCHAR(20),
        data_nascimento        DATE,
        sexo                   hr_employees_sexo_enum,
        estado_civil           hr_employees_estado_civil_enum,

        telefone               VARCHAR(20),
        celular                VARCHAR(20),
        whatsapp               VARCHAR(20),
        email                  VARCHAR(200) NOT NULL,

        cep                    VARCHAR(10),
        rua                    VARCHAR(200),
        numero                 VARCHAR(20),
        complemento            VARCHAR(100),
        bairro                 VARCHAR(120),
        cidade                 VARCHAR(120),
        estado                 VARCHAR(2),

        matricula              VARCHAR(40) NOT NULL,
        data_admissao          DATE NOT NULL,
        departamento_id        UUID,
        funcao_id              UUID,
        cargo                  VARCHAR(160),
        gestor_responsavel_id  UUID,
        tipo_vinculo           hr_employees_tipo_vinculo_enum NOT NULL DEFAULT 'CLT',
        status                 hr_employees_status_enum NOT NULL DEFAULT 'ATIVO',

        possui_acesso          BOOLEAN NOT NULL DEFAULT false,
        email_acesso           VARCHAR(200),
        login                  VARCHAR(80),
        perfil_acesso          VARCHAR(40),
        status_acesso          hr_employees_status_acesso_enum NOT NULL DEFAULT 'INATIVO',

        permissoes             JSONB NOT NULL DEFAULT '{}',

        created_at             TIMESTAMP NOT NULL DEFAULT now(),
        updated_at             TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_hr_employees_tenant_id ON hr_employees (tenant_id);
      CREATE INDEX IDX_hr_employees_user_id ON hr_employees (user_id);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      DROP TABLE IF EXISTS hr_employees;
      DROP TYPE IF EXISTS hr_employees_status_acesso_enum;
      DROP TYPE IF EXISTS hr_employees_status_enum;
      DROP TYPE IF EXISTS hr_employees_tipo_vinculo_enum;
      DROP TYPE IF EXISTS hr_employees_estado_civil_enum;
      DROP TYPE IF EXISTS hr_employees_sexo_enum;
      DROP TABLE IF EXISTS hr_funcoes;
      DROP TYPE IF EXISTS hr_funcoes_nivel_enum;
      DROP TABLE IF EXISTS hr_departments;
    `);
  }
}
