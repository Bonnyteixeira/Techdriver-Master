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
      city: 'São Paulo',
      state: 'SP',
      country: 'BR',
      primaryColor: '#0055FF',
    });
    await tenantRepo.save(masterTenant);
    console.log('✅ Tenant Master criado: TechDriver Holding');
  } else {
    console.log('⏭️  Tenant Master já existe, pulando...');
  }

  // ── Usuário MASTER_ADMIN ──────────────────────────────────────────────────
  const adminEmail    = process.env.MASTER_ADMIN_EMAIL    || 'admin@techdriver.com.br';
  const adminPassword = process.env.MASTER_ADMIN_PASSWORD || 'TechDriver@2024';
  const adminName     = process.env.MASTER_ADMIN_NAME     || 'TechDriver Master';

  let adminUser = await userRepo.findOne({ where: { email: adminEmail } });
  if (!adminUser) {
    const passwordHash = await hashPassword(adminPassword);
    adminUser = userRepo.create({
      name: adminName,
      email: adminEmail,
      passwordHash,
      role: Role.MASTER_ADMIN,
      tenantId: null,
    });
    await userRepo.save(adminUser);
    console.log(`✅ Admin Master criado: ${adminEmail}`);
    console.log(`   Senha: ${adminPassword}`);
    console.log('   ⚠️  ALTERE A SENHA APÓS O PRIMEIRO LOGIN EM PRODUÇÃO!');
  } else {
    console.log(`⏭️  Admin Master já existe (${adminEmail}), pulando...`);
  }

  // ── Usuário SUPER_ADMIN de exemplo ────────────────────────────────────────
  const superEmail = 'super@techdriver.com.br';
  const superExists = await userRepo.findOne({ where: { email: superEmail } });
  if (!superExists) {
    const passwordHash = await hashPassword('SuperAdmin@2024');
    await userRepo.save(userRepo.create({
      name: 'Super Admin',
      email: superEmail,
      passwordHash,
      role: Role.SUPER_ADMIN,
      tenantId: null,
    }));
    console.log(`✅ Super Admin criado: ${superEmail} / SuperAdmin@2024`);
  }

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
  console.log('  Credenciais de acesso:');
  console.log(`  MASTER → ${adminEmail} / ${adminPassword}`);
  console.log('  SUPER  → super@techdriver.com.br / SuperAdmin@2024');
  console.log('');
  console.log('  Painel: http://localhost:3000');
  console.log('  API:    http://localhost:3001/api/v1');
  console.log('  Docs:   http://localhost:3000/api/docs');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
}

runSeeds().catch((err) => {
  console.error('\n❌ Erro ao executar seeds:', err.message);
  process.exit(1);
});
