import { DataSource } from 'typeorm';
import { hashPassword } from '../../common/utils/password.util';

// Entities
import { User } from '../../users/entities/user.entity';
import { Tenant, TenantType, TenantStatus } from '../../tenants/entities/tenant.entity';
import { Role } from '../../roles/roles.enum';
import { typeOrmConfig } from '../typeorm.config';
import { HelpContent } from '../../help-content/entities/help-content.entity';
import { HELP_CONTENT_SEED } from './help-content.seed-data';

// Mesma config usada pelo app e pelas migrations (synchronize: false) — o seed depende de
// `npm run migration:run` já ter criado o schema. Uma DataSource própria com
// `synchronize: true` era usada aqui antes, o que alterava o schema por fora do histórico
// de migrations e causava divergência de tipos de coluna (ex.: users.tenant_id
// varchar vs. uuid) toda vez que o seed rodava — nunca mais.
const dataSource = new DataSource(typeOrmConfig);

async function runSeeds() {
  console.log('\n🌱 Iniciando seeds do TechDriver...\n');

  await dataSource.initialize();
  console.log('✅ Banco de dados conectado (schema gerenciado por migrations, não por synchronize)\n');

  const tenantRepo = dataSource.getRepository(Tenant);
  const userRepo   = dataSource.getRepository(User);

  // ── Tenant Master ──────────────────────────────────────────────────────────
  // Bootstrap de ambiente vazio, não uma âncora obrigatória: checar só pelo
  // slug fazia esse tenant reaparecer sozinho toda vez que o backend
  // reiniciava, mesmo depois de alguém deliberadamente montar seu próprio
  // conjunto de tenants (ex.: ambiente de homologação com tenants
  // específicos) — nenhum outro dado do seed depende dele (o MASTER_ADMIN
  // abaixo já nasce com tenantId null). Só cria se o banco realmente não tem
  // nenhum tenant ainda.
  let masterTenant = await tenantRepo.findOne({ where: { slug: 'techdriver-holding' } });
  if (!masterTenant && (await tenantRepo.count()) === 0) {
    masterTenant = tenantRepo.create({
      name: 'TechDriver Holding',
      slug: 'techdriver-holding',
      tenantType: TenantType.PROPRIA,
      status: TenantStatus.ATIVO,
      contactEmail: 'holding@techdriver.com.br',
      contactPhone: '(17) 3000-0000',
      // Sem city/state: a Holding só consolida a rede, não opera em cidade
      // nenhuma — com cidade ela entrava em "Cidades Operando" e na lista de
      // cidades do app. Cidades nascem só do cadastro de franquias.
      country: 'BR',
      primaryColor: '#0055FF',
    });
    await tenantRepo.save(masterTenant);
    console.log('✅ Tenant Master criado: TechDriver Holding');
  } else {
    console.log('⏭️  Tenant Master já existe, pulando...');
  }

  // ── Provisionamento de administradores (TD-C01 — Remediação Go-Live) ───────
  // Antes: MASTER_ADMIN caía num default público (`TechDriver@2024`) e o
  // SUPER_ADMIN era criado com senha fixa pública (`SuperAdmin@2024`) SEM
  // nenhum override — o primeiro atacante a chegar em produção assumia a
  // plataforma inteira. Agora:
  //  • em produção (NODE_ENV=production) as credenciais são OBRIGATÓRIAS via
  //    env — sem elas o admin simplesmente não é criado (nada de default);
  //  • fora de produção, um default de DEV explícito é permitido para o
  //    onboarding local, mas a senha NUNCA vai para o stdout/logs;
  //  • o SUPER_ADMIN só é criado se SUPER_ADMIN_EMAIL + SUPER_ADMIN_PASSWORD
  //    estiverem setados (em qualquer ambiente) — não há mais SUPER_ADMIN
  //    "de exemplo".
  const isProd = process.env.NODE_ENV === 'production';

  async function provisionarAdmin(
    label: string, role: Role,
    email: string | undefined, password: string | undefined, name: string,
    devDefaults?: { email: string; password: string },
  ): Promise<void> {
    if (!email || !password) {
      if (isProd || !devDefaults) {
        console.log(`⏭️  ${label} não provisionado — defina as variáveis de ambiente de credenciais para criá-lo.`);
        return;
      }
      email = devDefaults.email;
      password = devDefaults.password;
      console.log(`ℹ️  ${label}: usando credenciais de DESENVOLVIMENTO (${email}). Não use este ambiente em produção.`);
    }
    const existente = await userRepo.findOne({ where: { email } });
    if (existente) {
      console.log(`⏭️  ${label} já existe (${email}), pulando...`);
      return;
    }
    await userRepo.save(userRepo.create({
      name, email, passwordHash: await hashPassword(password), role, tenantId: null,
    } as Partial<User>));
    console.log(`✅ ${label} criado: ${email} (senha definida via ambiente — recomenda-se trocá-la no 1º login).`);
  }

  await provisionarAdmin(
    'Admin Master', Role.MASTER_ADMIN,
    process.env.MASTER_ADMIN_EMAIL, process.env.MASTER_ADMIN_PASSWORD,
    process.env.MASTER_ADMIN_NAME || 'TechDriver Master',
    { email: 'admin@techdriver.com.br', password: 'dev-Only-Change-Me-8925' },
  );

  await provisionarAdmin(
    'Super Admin', Role.SUPER_ADMIN,
    process.env.SUPER_ADMIN_EMAIL, process.env.SUPER_ADMIN_PASSWORD,
    process.env.SUPER_ADMIN_NAME || 'Super Admin',
    // sem devDefaults: fora de produção também só cria se as envs existirem.
  );

  // ── TGHS — TechDriver Global Help System (conteúdo corporativo global) ────
  const helpRepo = dataSource.getRepository(HelpContent);
  let helpCriados = 0;
  for (const item of HELP_CONTENT_SEED) {
    const existe = await helpRepo.findOne({ where: { codigo: item.codigo } });
    if (!existe) {
      await helpRepo.save(helpRepo.create({ ...item, status: 'ATIVO' }));
      helpCriados++;
    }
  }
  console.log(helpCriados > 0 ? `✅ ${helpCriados} conteúdo(s) de ajuda (TGHS) criado(s)` : '⏭️  Conteúdos de ajuda (TGHS) já existem, pulando...');

  await dataSource.destroy();

  console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🎉 Seeds executados com sucesso!');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('');
  // TD-C01 / TD-M14: NUNCA logar senhas. As credenciais são as definidas nas
  // variáveis de ambiente (MASTER_ADMIN_EMAIL/PASSWORD, SUPER_ADMIN_EMAIL/PASSWORD).
  console.log('  Admins provisionados conforme as variáveis de ambiente configuradas.');
  console.log('  API:    http://localhost:3001/api/v1');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

runSeeds().catch((err) => {
  console.error('\n❌ Erro ao executar seeds:', err.message);
  process.exit(1);
});
