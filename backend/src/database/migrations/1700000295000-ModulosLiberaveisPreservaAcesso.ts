import { MigrationInterface, QueryRunner } from 'typeorm';

// "Dashboard Corporativo" e "Gestão Operacional" passaram a ser módulos
// liberáveis no wizard de franquia (antes eram sempre visíveis e o backend não
// os travava). O ModuleAccessGuard agora checa os dois — sem esta migration,
// toda franquia (e todo usuário de franquia com permissões por cargo) que já
// tinha `enabledModules`/`permissoes` configurados perderia o acesso a eles no
// deploy, porque a chave não existia (gestao-operacional) ou estava `false`
// por um preset antigo que nunca valia de verdade (dashboard-corporativo).
//
// Preserva exatamente o acesso de hoje: liga os dois onde já havia restrição
// ativa. Tenant/usuário sem restrição (null / {} / nada habilitado) fica como
// está — continua aberto. Nada é desligado. `plataforma-integracoes` não entra:
// antes era exclusivo da Matriz, então nenhuma franquia tinha acesso a perder.
export class ModulosLiberaveisPreservaAcesso1700000295000 implements MigrationInterface {
  name = 'ModulosLiberaveisPreservaAcesso1700000295000';

  public async up(qr: QueryRunner): Promise<void> {
    // users tem RLS forçado — a migration atua na rede inteira.
    await qr.query(`SELECT set_config('app.bypass_rls', 'on', true)`);

    const ligar = (coluna: string) => `
      ${coluna}
        || jsonb_build_object('dashboard-corporativo', jsonb_build_object(
             'habilitado', true,
             'itens', COALESCE(${coluna}->'dashboard-corporativo'->'itens', '{}'::jsonb)))
        || jsonb_build_object('gestao-operacional', jsonb_build_object(
             'habilitado', true,
             'itens', COALESCE(${coluna}->'gestao-operacional'->'itens', '{}'::jsonb)))`;

    // Tenant: ModuleAccessGuard restringe quando enabled_modules tem QUALQUER chave.
    await qr.query(`
      UPDATE "tenants" SET "enabled_modules" = ${ligar('"enabled_modules"')}
      WHERE "enabled_modules" IS NOT NULL
        AND jsonb_typeof("enabled_modules") = 'object'
        AND "enabled_modules" <> '{}'::jsonb
    `);

    // Usuário: restringe só quando ALGUM módulo está habilitado — ligar módulos
    // num usuário sem nenhum habilitado ATIVARIA uma restrição que não existia.
    await qr.query(`
      UPDATE "users" SET "permissoes" = ${ligar('"permissoes"')}
      WHERE "permissoes" IS NOT NULL
        AND jsonb_typeof("permissoes") = 'object'
        AND EXISTS (
          SELECT 1 FROM jsonb_each("permissoes") m
          WHERE jsonb_typeof(m.value) = 'object' AND (m.value->>'habilitado') = 'true'
        )
    `);
  }

  public async down(): Promise<void> {
    // Sem volta automática: não dá para distinguir quem tinha os módulos
    // ligados antes desta migration de quem ganhou aqui, e desligar tiraria
    // acesso. Reverter o código basta — sem @RequireModule as chaves são inertes.
  }
}
