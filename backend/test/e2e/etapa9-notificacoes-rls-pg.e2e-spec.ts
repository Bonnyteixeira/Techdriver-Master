import { randomUUID } from 'crypto';
import { join } from 'path';
import { DataSource } from 'typeorm';
import { NotificationsService } from '../../src/notifications/notifications.service';
import { Notification } from '../../src/notifications/entities/notification.entity';
import { Motorista } from '../../src/motoristas/entities/motorista.entity';
import { Passageiro } from '../../src/passageiros/entities/passageiro.entity';
import { executarComContexto } from '../../src/common/rls/rls-context';
import { instalarRlsNoQueryRunner } from '../../src/common/rls/rls-query-runner.patch';
import { comBanco } from './helpers/api';

// AN-56 (Etapa 9) — prova no Postgres REAL, com o papel da aplicação
// (techdriver_app) e a RLS ligada (o mesmo patch do QueryRunner que roda no
// container): quando o MOTORISTA age na corrida, o aviso ao PASSAGEIRO é
// gravado no request do motorista (contexto de posse). O INSERT … RETURNING do
// TypeORM passa pela política de leitura `rls_posse` de `notifications`
// (user_id = usuário do JWT) e era recusado — aceite, a caminho, chegada,
// início, fim, cancelamento e redespacho nunca chegavam ao outro lado.
// Nenhum segredo é impresso; fixtures apagadas no fim.

const TENANT = randomUUID();
const TS = Date.now().toString(36);
let ds: DataSource;
let service: NotificationsService;
let passageiroUser = '';
let motoristaUser = '';

const posse = (userId: string, papel: 'DRIVER' | 'PASSENGER') => ({ tipo: 'posse' as const, tenantId: TENANT, userId, papel, origem: 'e2e-etapa9' });

beforeAll(async () => {
  if (!process.env.E2E_APP_DB_USER) throw new Error('E2E_APP_DB_USER ausente — rode via test/e2e/run-e2e.sh');
  await comBanco(async (db) => {
    await db.query(
      `INSERT INTO tenants (id, name, slug, contact_email, city, state, status, tenant_type, referral_code)
       VALUES ($1, $2, $3, $4, 'CidadeE9N', 'SP', 'ATIVO', 'FRANQUIA', $5)`,
      [TENANT, `E2E E9 Notif ${TS}`, `e2e-e9-notif-${TS}`, `e2e.e9n.${TS}@techdriver.test`, `E9N${TS}`.slice(0, 12)],
    );
    const usuario = async (role: string) => (await db.query(
      `INSERT INTO users (name, email, password_hash, role, status, tenant_id, perfis_app)
       VALUES ('E2E E9 Notif', $1, 'e2e-sem-login', $2, 'ATIVO', $3, $4::varchar[]) RETURNING id`,
      [`e2e.e9n.${role.toLowerCase()}.${TS}@techdriver.test`, role, TENANT, `{${role}}`],
    )).rows[0].id as string;
    passageiroUser = await usuario('PASSENGER');
    motoristaUser = await usuario('DRIVER');
  });

  instalarRlsNoQueryRunner();
  ds = new DataSource({
    type: 'postgres',
    host: process.env.E2E_DB_HOST || '127.0.0.1',
    port: parseInt(process.env.E2E_DB_PORT || '5434', 10),
    username: process.env.E2E_APP_DB_USER,
    password: process.env.E2E_APP_DB_PASSWORD,
    database: process.env.E2E_DB_NAME,
    entities: [join(__dirname, '..', '..', 'src', '**', '*.entity.ts')],
    synchronize: false,
    extra: { max: 4 },
  });
  await ds.initialize();
  const fcm = { sendToToken: jest.fn().mockResolvedValue(undefined) };
  const gateway = { notifyUser: jest.fn() };
  service = new NotificationsService(
    ds.getRepository(Notification), ds.getRepository(Motorista), ds.getRepository(Passageiro), fcm as any, gateway as any,
  );
}, 60000);

afterAll(async () => {
  await ds?.destroy();
  await comBanco(async (db) => {
    await db.query(`DELETE FROM notifications WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM users WHERE tenant_id = $1`, [TENANT]);
    await db.query(`DELETE FROM tenants WHERE id = $1`, [TENANT]);
  });
});

const notificacoesDe = (userId: string) => comBanco(async (db) => (await db.query(
  `SELECT title, channel FROM notifications WHERE user_id = $1 ORDER BY created_at`, [userId],
)).rows);

describe('AN-56 — aviso ao outro lado da corrida com RLS ligada (Postgres real, papel da aplicação)', () => {
  it('pré-condição: o contexto de posse chega ao banco (bypass desligado, usuário e papel do JWT)', async () => {
    const [cfg] = await executarComContexto(posse(motoristaUser, 'DRIVER'), () => ds.query(
      `SELECT current_user AS papel_db, current_setting('app.bypass_rls', true) AS bypass,
              current_setting('app.current_user', true) AS usuario, current_setting('app.current_role', true) AS papel`,
    ));
    expect(cfg).toMatchObject({ papel_db: 'techdriver_app', bypass: 'off', usuario: motoristaUser, papel: 'DRIVER' });
  });

  it('request do MOTORISTA grava o push do PASSAGEIRO (antes: "new row violates row-level security policy rls_posse")', async () => {
    await executarComContexto(posse(motoristaUser, 'DRIVER'), () =>
      service.sendPush(passageiroUser, TENANT, 'Motorista Encontrado!', 'E2E aceitou sua corrida', undefined, { type: 'RIDE_ACCEPTED' }));
    expect(await notificacoesDe(passageiroUser)).toEqual([{ title: 'Motorista Encontrado!', channel: 'PUSH' }]);
  });

  it('request do PASSAGEIRO grava o aviso de cancelamento do MOTORISTA', async () => {
    await executarComContexto(posse(passageiroUser, 'PASSENGER'), () =>
      service.sendPush(motoristaUser, TENANT, 'Corrida Cancelada', 'Cancelada por: Passageiro', undefined, { type: 'RIDE_CANCELLED' }));
    expect((await notificacoesDe(motoristaUser)).map((n) => n.title)).toEqual(['Corrida Cancelada']);
  });

  it('a posse de LEITURA continua valendo: no request do passageiro, as notificações do motorista não aparecem', async () => {
    const vistas = await executarComContexto(posse(passageiroUser, 'PASSENGER'), () =>
      ds.getRepository(Notification).find({ where: { userId: motoristaUser } }));
    expect(vistas).toEqual([]);
    const proprias = await executarComContexto(posse(passageiroUser, 'PASSENGER'), () =>
      ds.getRepository(Notification).find({ where: { userId: passageiroUser } }));
    expect(proprias.map((n) => n.title)).toEqual(['Motorista Encontrado!']);
  });
});
