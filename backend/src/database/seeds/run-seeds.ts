import { DataSource } from 'typeorm';
import * as bcrypt from 'bcryptjs';
import * as dotenv from 'dotenv';

// Entities
import { User } from '../../users/entities/user.entity';
import { Tenant, TenantType, TenantStatus } from '../../tenants/entities/tenant.entity';
import { Motorista } from '../../motoristas/entities/motorista.entity';
import { Passageiro } from '../../passageiros/entities/passageiro.entity';
import { Veiculo } from '../../veiculos/entities/veiculo.entity';
import { Corrida } from '../../corridas/entities/corrida.entity';
import { City } from '../../cities/entities/city.entity';
import { Rating } from '../../ratings/entities/rating.entity';
import { Wallet } from '../../wallets/entities/wallet.entity';
import { WalletTransaction } from '../../wallets/entities/wallet-transaction.entity';
import { Payment } from '../../payments/entities/payment.entity';
import { Location } from '../../tracking/entities/location.entity';
import { Notification } from '../../notifications/entities/notification.entity';
import { Role } from '../../roles/roles.enum';

dotenv.config();

const dataSource = new DataSource({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USERNAME || 'techdriver',
  password: process.env.DB_PASSWORD || 'techdriver_password',
  database: process.env.DB_NAME || 'techdriver_db',
  // Registra TODAS as entidades para criar as tabelas via synchronize
  entities: [
    User, Tenant, Motorista, Passageiro, Veiculo, Corrida,
    City, Rating, Wallet, WalletTransaction, Payment, Location, Notification,
  ],
  synchronize: true,
  logging: false,
});

async function runSeeds() {
  console.log('\n🌱 Iniciando seeds do TechDriver...\n');

  await dataSource.initialize();
  console.log('✅ Banco de dados conectado');
  console.log('✅ Tabelas sincronizadas (synchronize: true)\n');

  const tenantRepo = dataSource.getRepository(Tenant);
  const userRepo   = dataSource.getRepository(User);

  // ── Tenant Master ──────────────────────────────────────────────────────────
  let masterTenant = await tenantRepo.findOne({ where: { slug: 'techdriver-holding' } });
  if (!masterTenant) {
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
    const passwordHash = await bcrypt.hash(adminPassword, 12);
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
    const passwordHash = await bcrypt.hash('SuperAdmin@2024', 12);
    await userRepo.save(userRepo.create({
      name: 'Super Admin',
      email: superEmail,
      passwordHash,
      role: Role.SUPER_ADMIN,
      tenantId: null,
    }));
    console.log(`✅ Super Admin criado: ${superEmail} / SuperAdmin@2024`);
  }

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
