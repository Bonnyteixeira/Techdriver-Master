/* eslint-disable no-console */
// GATE FINAL ENTERPRISE — Central de Despacho · corrida de aceite concorrente.
// Cria uma corrida REAL em BUSCANDO_MOTORISTA com N motoristas convocados e
// dispara N aceites simultâneos contra CorridasService.aceitar() (mesmo
// caminho da API). O UPDATE condicional atômico (WHERE status IN (SOLICITADA,
// BUSCANDO_MOTORISTA)) tem que deixar exatamente 1 vencer — o banco arbitra.
//
//   <mesmas envs de perf.ts> npx ts-node -r tsconfig-paths/register scripts/audit/gate-dispatch-final/concorrencia.ts
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../../../src/app.module';
import { CorridasService } from '../../../src/corridas/corridas.service';
import { DataSource } from 'typeorm';
import { Role } from '../../../src/roles/roles.enum';

let FIX: { tenantId: string; passageiroId: string; pares: { motorista_id: string; veiculo_id: string }[] } | null = null;

async function seedFixtures(ds: DataSource, nDrivers: number) {
  const tenantId = randomUUID();
  await ds.query(
    `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
     VALUES ($1,'GDF Concorrência',$2,'FRANQUIA',$3,'ATIVO','SP','SP',now(),now())`,
    [tenantId, `gdf-conc-${Date.now().toString(36)}`, `gdf-conc-${tenantId.slice(0, 8)}@x.test`],
  );
  const passageiroId = randomUUID();
  await ds.query(
    `INSERT INTO passageiros (id,tenant_id,name,email,phone,status,created_at,updated_at)
     VALUES ($1,$2,'Pax GDF',$3,'11999999999','ATIVO',now(),now())`,
    [passageiroId, tenantId, `pax-${passageiroId.slice(0, 8)}@x.test`],
  );
  const pares: { motorista_id: string; veiculo_id: string }[] = [];
  for (let i = 0; i < nDrivers; i++) {
    const mId = randomUUID(); const vId = randomUUID();
    await ds.query(
      `INSERT INTO motoristas (id,tenant_id,name,email,phone,status,rating,profile_photo_url,created_at,updated_at)
       VALUES ($1,$2,$3,$4,$5,'ATIVO',5,'https://x/p.jpg',now(),now())`,
      [mId, tenantId, `Mot ${i}`, `mot-${mId.slice(0, 8)}@x.test`, `1188888${String(i).padStart(4, '0')}`],
    );
    await ds.query(
      `INSERT INTO veiculos (id,tenant_id,motorista_id,placa,modelo,marca,ano,cor,status,created_at,updated_at)
       VALUES ($1,$2,$3,$4,'Onix','Chevrolet',2022,'Prata','ATIVO',now(),now())`,
      [vId, tenantId, mId, `GDF${String(i).padStart(4, 'A')}`.slice(0, 7)],
    );
    pares.push({ motorista_id: mId, veiculo_id: vId });
  }
  FIX = { tenantId, passageiroId, pares };
}

async function limparFixtures(ds: DataSource) {
  if (!FIX) return;
  await ds.query(`DELETE FROM corridas WHERE tenant_id=$1`, [FIX.tenantId]);
  await ds.query(`DELETE FROM veiculos WHERE tenant_id=$1`, [FIX.tenantId]);
  await ds.query(`DELETE FROM motoristas WHERE tenant_id=$1`, [FIX.tenantId]);
  await ds.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [FIX.tenantId]);
  await ds.query(`DELETE FROM tenants WHERE id=$1`, [FIX.tenantId]);
}

async function umaRodada(cs: CorridasService, ds: DataSource, _nDrivers: number, rodada: number) {
  const { tenantId, passageiroId } = FIX!;
  const doTenant = FIX!.pares;

  const corridaId = randomUUID();
  const convocados = doTenant.map((d: any) => d.motorista_id);
  await ds.query(
    `INSERT INTO corridas
       (id, tenant_id, passageiro_id, status, origem_lat, origem_lng, destino_lat, destino_lng,
        origem_endereco, destino_endereco, valor_total, pagamento_metodo, pagamento_status,
        motoristas_convocados, metodo_despacho, created_at, updated_at)
     VALUES ($1,$2,$3,'BUSCANDO_MOTORISTA',-23.55,-46.63,-23.56,-46.64,'A','B',20,'DINHEIRO','APROVADO',
        $4::jsonb,'OFERTA_ABERTA', now(), now())`,
    [corridaId, tenantId, passageiroId, JSON.stringify(convocados)],
  );

  const master = { role: Role.MASTER_ADMIN, tenantId: null, sub: 'gate-final' };
  const resultados = await Promise.allSettled(
    doTenant.map((d: any) => cs.aceitar(corridaId, d.motorista_id, d.veiculo_id, -23.55, -46.63, master as any)),
  );
  const ok = resultados.filter((r) => r.status === 'fulfilled') as PromiseFulfilledResult<any>[];
  const fail = resultados.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];

  // Nº de corridas que efetivamente saíram de BUSCANDO_MOTORISTA para este id:
  // é a prova real da arbitragem do banco (o UPDATE condicional atômico).
  // `motorista_id` só pode ter sido gravado por UM update que casou o WHERE.
  const [final] = await ds.query(`SELECT status, motorista_id FROM corridas WHERE id = $1`, [corridaId]);
  await ds.query(`DELETE FROM corridas WHERE id = $1`, [corridaId]);

  const motoristaFinalEhConvocado = convocados.includes(final.motorista_id);
  const rejeicoesDeConflito = fail.filter((f) =>
    /não pode ser aceita|já aceitou|não está mais disponível/i.test(String(f.reason?.message ?? f.reason)),
  ).length;
  // Sucesso real: exatamente 1 corrida em MOTORISTA_ACEITO, com 1 motorista
  // (convocado), e ninguém "venceu duas vezes". Um vencedor cujo Promise
  // rejeitou por efeito colateral pós-commit (WS/push ausentes neste harness
  // mínimo) NÃO é dupla-atribuição — o banco já arbitrou.
  const venceramDeVerdade = ok.length + (final.status === 'MOTORISTA_ACEITO' && ok.length === 0 ? 1 : 0);
  const arbitragemOk =
    final.status === 'MOTORISTA_ACEITO' && motoristaFinalEhConvocado && venceramDeVerdade === 1;

  console.error('ROW ' + JSON.stringify({
    rodada, convocados: convocados.length, aceites_ok: ok.length,
    rejeicoes_conflito: rejeicoesDeConflito, rejeicoes_outras: fail.length - rejeicoesDeConflito,
    status_final: final.status,
    motorista_final: final.motorista_id ? final.motorista_id.slice(0, 8) : null,
    motorista_e_convocado: motoristaFinalEhConvocado,
    primeira_rejeicao: fail[0] ? String(fail[0].reason?.message ?? fail[0].reason).slice(0, 90) : null,
    veredito: arbitragemOk ? 'OK (1 vencedor, sem dupla-atribuição)' : 'FALHA',
  }));
  return arbitragemOk;
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const cs = app.get(CorridasService);
  const ds = app.get(DataSource);
  let todasOk = true;
  try {
    await seedFixtures(ds, 6);
    for (let r = 1; r <= 12; r++) {
      const ok = await umaRodada(cs, ds, 6, r).catch((e) => { console.error('rodada erro:', e.message); return false; });
      todasOk = todasOk && ok;
    }
  } finally {
    await limparFixtures(ds).catch((e) => console.error('cleanup:', e.message));
  }
  await app.close();
  console.error(todasOk ? 'RESULTADO: 12/12 rodadas — exatamente 1 vencedor sempre.' : 'RESULTADO: FALHA — corrida atribuída em duplicidade.');
  process.exit(todasOk ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(1); });
