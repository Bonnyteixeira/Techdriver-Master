/* eslint-disable no-console */
// REMEDIAÇÃO CENTRAL DE ATENDIMENTO — prova de concorrência (Postgres real).
// N chamadas SIMULTÂNEAS de findOrCreateAvulso() para o MESMO (tenant, phone).
// O índice único parcial uq_cliente_frequente... não cobre passageiros; a
// garantia aqui é a checagem read-then-insert sob a constraint natural — o
// banco tem que deixar no máximo 1 linha nascer (as demais reaproveitam ou
// colidem e são reconciliadas). Prova de que não há corrida criando N
// passageiros avulsos duplicados para o mesmo telefone numa franquia.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/concorrencia.ts
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { PassageirosService } from '../../../src/passageiros/passageiros.service';
import { Role } from '../../../src/roles/roles.enum';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const paxSvc = app.get(PassageirosService);
  const ds = app.get(DataSource);

  const tenantId = randomUUID();
  await ds.query(
    `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
     VALUES ($1,'CA Conc',$2,'FRANQUIA',$3,'ATIVO',$4,'SP',now(),now())`,
    [tenantId, `ca-conc-${tenantId.slice(0, 8)}`, `ca-conc-${tenantId.slice(0, 8)}@x.test`, `Cidade ${tenantId.slice(0, 8)}`],
  );
  const op = { role: Role.ATTENDANT, tenantId, sub: randomUUID() };

  const RODADAS = 10;
  const CONC = 8;
  let todasOk = true;

  try {
    for (let r = 1; r <= RODADAS; r++) {
      const telefone = `1197777${String(r).padStart(4, '0')}`;
      const res = await Promise.allSettled(
        Array.from({ length: CONC }, () =>
          paxSvc.findOrCreateAvulso({ tenantId, nome: `Cliente R${r}`, telefone }, op as any)),
      );
      const ids = new Set(
        res.filter((x): x is PromiseFulfilledResult<any> => x.status === 'fulfilled').map((x) => x.value.id),
      );
      const [{ n }] = await ds.query(
        `SELECT COUNT(*)::int n FROM passageiros WHERE tenant_id=$1 AND phone=$2`, [tenantId, telefone]);
      const ok = Number(n) === 1 && ids.size === 1;
      todasOk = todasOk && ok;
      console.error(`ROW ${JSON.stringify({ rodada: r, conc: CONC, ids_distintos: ids.size, linhas_no_banco: Number(n), veredito: ok ? 'OK (1 avulso)' : 'FALHA (duplicou)' })}`);
    }
  } finally {
    await ds.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM tenants WHERE id=$1`, [tenantId]).catch(() => undefined);
    await app.close();
  }

  console.error(todasOk
    ? `RESULTADO: ${RODADAS}/${RODADAS} rodadas — exatamente 1 passageiro avulso por (tenant, telefone).`
    : 'RESULTADO: FALHA — telefone com mais de 1 passageiro avulso na mesma franquia.');
  process.exit(todasOk ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
