import { MigrationInterface, QueryRunner } from 'typeorm';

// Fase 2 item 8 do roadmap — Gestão de Usuários Administrativos, expandida a
// pedido do usuário para incluir cargos customizáveis por franquia e
// permissões granulares por conta (módulo + subpágina, mesma taxonomia de
// frontend/src/lib/modulosPermissao.ts, espelhando a etapa "Módulos &
// Permissões" do wizard de franquias e o mock de RH — mas aqui aplicado de
// verdade, checado pelo ModuleAccessGuard). `admin_cargos` é por tenant (cada
// franquia define os próprios cargos); `users.permissoes` é um snapshot
// editável carregado a partir do cargo no momento do cadastro, não uma
// referência viva — trocar o cargo depois não altera retroativamente quem já
// carregou as permissões.
export class CreateAdminCargosAndUserPermissions1700000025000 implements MigrationInterface {
  name = 'CreateAdminCargosAndUserPermissions1700000025000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      CREATE TYPE admin_cargos_nivel_hierarquico_enum AS ENUM ('Estrategico','Tatico','Operacional');
      CREATE TABLE admin_cargos (
        id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        tenant_id         UUID NOT NULL,
        nome              VARCHAR(160) NOT NULL,
        descricao         TEXT,
        nivel_hierarquico admin_cargos_nivel_hierarquico_enum NOT NULL DEFAULT 'Operacional',
        permissoes_padrao JSONB NOT NULL DEFAULT '{}',
        created_at        TIMESTAMP NOT NULL DEFAULT now(),
        updated_at        TIMESTAMP NOT NULL DEFAULT now()
      );
      CREATE INDEX IDX_admin_cargos_tenant_id ON admin_cargos (tenant_id);

      ALTER TABLE users
        ADD COLUMN cargo_id UUID,
        ADD COLUMN permissoes JSONB;
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE users
        DROP COLUMN permissoes,
        DROP COLUMN cargo_id;

      DROP TABLE IF EXISTS admin_cargos;
      DROP TYPE IF EXISTS admin_cargos_nivel_hierarquico_enum;
    `);
  }
}
