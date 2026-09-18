/* eslint-disable no-console */
// GATE 7 FINAL HARDENING — prova de correção do achado real de carga
// (Fase 4, Cenário 1): N chamadas SIMULTÂNEAS de getConfiguracao() para uma
// franquia NOVA (nenhuma config ainda) disputavam a criação da linha default
// — antes da correção, N-1 caíam em "duplicate key value violates unique
// constraint ...pkey" (visto ao vivo, ver central-atendimento-service.ts
// resolverConfiguracao). Escopo deliberadamente pequeno (20 simultâneas, 5
// rodadas) — o objetivo é reproduzir a corrida especificamente, não repetir
// o teste de volume completo (ver carga-escrita.ts e a nota sobre contenção
// de pool ao rodar um 2º AppModule inteiro lado a lado do container real).
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/concorrencia-config.ts
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CentralAtendimentoService } from '../../../src/central-atendimento/central-atendimento.service';
import { Role } from '../../../src/roles/roles.enum';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(CentralAtendimentoService);
  const ds = app.get(DataSource);

  const RODADAS = 5;
  const CONC = 20;
  let todasOk = true;

  try {
    for (let r = 1; r <= RODADAS; r++) {
      const tenantId = randomUUID();
      await ds.query(
        `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
         VALUES ($1,'CA Conc Config',$2,'FRANQUIA',$3,'ATIVO','Conc Config','SP',now(),now())`,
        [tenantId, `ca-cc-${tenantId.slice(0, 8)}`, `ca-cc-${tenantId.slice(0, 8)}@x.test`],
      );
      const op = { role: Role.TENANT_ADMIN, tenantId, sub: randomUUID() };

      const resultados = await Promise.allSettled(
        Array.from({ length: CONC }, () => svc.getConfiguracao(tenantId, op as any)),
      );
      const falhas = resultados.filter((x) => x.status === 'rejected');
      const [{ n }] = await ds.query(`SELECT COUNT(*)::int n FROM configuracoes_central_atendimento WHERE tenant_id=$1`, [tenantId]);
      const ok = falhas.length === 0 && Number(n) === 1;
      todasOk = todasOk && ok;
      console.error(`RODADA ${r}: ${CONC} chamadas simultâneas, ${falhas.length} falhas, ${n} linha(s) de config no banco — ${ok ? 'OK' : 'FALHA'}`);
      if (falhas.length) console.error('  primeira falha:', (falhas[0] as PromiseRejectedResult).reason?.message);

      await ds.query(`DELETE FROM configuracoes_central_atendimento WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
      await ds.query(`DELETE FROM tenants WHERE id=$1`, [tenantId]).catch(() => undefined);
    }
  } finally {
    await app.close();
  }

  console.error(todasOk
    ? `\nRESULTADO: ${RODADAS}/${RODADAS} rodadas — exatamente 1 config por franquia nova sob ${CONC}x concorrência real, 0 erro 500.`
    : '\nRESULTADO: FALHA — ainda há duplicidade ou erro sob concorrência.');
  process.exit(todasOk ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
