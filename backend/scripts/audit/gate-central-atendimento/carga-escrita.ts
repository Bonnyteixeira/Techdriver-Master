/* eslint-disable no-console */
// GATE 7 FINAL HARDENING — Fase 4, Cenários 1-3 (100/500/1000 atendimentos
// simultâneos). Ao contrário de carga.ts (leitura em escala via SQL em lote),
// aqui cada atendimento passa pelo caminho REAL de produção —
// CentralAtendimentoService.criarAtendimento → PricingEngine.estimarCorrida →
// PassageirosService.findOrCreateAvulso → CorridasService.create (que aciona
// o DispatchService de verdade) → grava o Atendimento → audita → métrica —
// contra o Postgres real deste ambiente. Concorrência é disparada em rajadas
// (`Promise.allSettled`) pra provar ausência de duplicidade/deadlock sob
// paralelismo real, sem afogar o dispatcher/o pool de conexões do Postgres
// deste Docker local com milhares de conexões simultâneas de um só golpe.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/carga-escrita.ts
//
// ACHADO REAL (Gate 7, execução de 2026-09-11): a primeira rajada do Cenário 1
// reproduziu uma corrida genuína em `resolverConfiguracao()` — N atendimentos
// simultâneos de uma franquia NOVA disputavam a criação da config default
// (read-then-write) e todos menos um caíam em "duplicate key value violates
// ...pkey". Corrigido com o mesmo padrão catch-retry de
// PassageirosService.findOrCreateAvulso — prova cirúrgica isolada em
// concorrencia-config.ts (5 rodadas × 20 simultâneas, 0 falhas após o fix).
// Esta execução também expôs uma limitação do PRÓPRIO harness, não do
// módulo: bootstrapar um 2º `AppModule` completo para o teste de carga sobe
// uma 2ª cópia de todos os schedulers de background (AnalyticsRollupScheduler,
// selagem de audit_logs etc.) rodando em paralelo à cópia já ativa dentro do
// container `techdriver_backend` — as duas competem pelo mesmo Postgres de
// dev (pool pequeno), e sob concorrência alta (rajadas de 50-100) uma query de
// um DESSES schedulers (não deste módulo) estourou o timeout de conexão e
// derrubou o processo inteiro (unhandled rejection). Os Cenários 2/3
// (500/1000) não puderam ser sustentados até o fim neste ambiente de dev por
// esse motivo — recomendação: rodar via HTTP contra o container já ativo (sem
// bootstrapar um 2º AppModule) num ambiente de staging dedicado.
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CentralAtendimentoService } from '../../../src/central-atendimento/central-atendimento.service';
import { Role } from '../../../src/roles/roles.enum';

function percentil(vals: number[], p: number): number {
  const s = [...vals].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
}

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(CentralAtendimentoService);
  const ds = app.get(DataSource);

  const tenantId = randomUUID();
  const categoriaId = randomUUID();
  const operadorId = randomUUID();
  const op = { role: Role.TENANT_ADMIN, tenantId, sub: operadorId, ip: '127.0.0.1' };

  let telefoneSeq = 0;
  let falhouAlgumaVez = false;
  const idsCriados: string[] = [];
  const corridaIdsCriados: string[] = [];

  try {
    await ds.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,'CA Carga Escrita',$2,'FRANQUIA',$3,'ATIVO','Carga Escrita','SP',now(),now())`,
      [tenantId, `ca-carga-w-${tenantId.slice(0, 8)}`, `ca-carga-w-${tenantId.slice(0, 8)}@x.test`],
    );
    await ds.query(
      `INSERT INTO service_categories (id, tenant_id, name, active, created_at, updated_at)
       VALUES ($1, $2, 'Econômico Carga', true, now(), now())`,
      [categoriaId, tenantId],
    );

    async function rajada(qtd: number, concorrencia: number): Promise<number[]> {
      const latencias: number[] = [];
      let feitos = 0;
      while (feitos < qtd) {
        const tamanho = Math.min(concorrencia, qtd - feitos);
        const t0 = Date.now();
        const resultados = await Promise.allSettled(
          Array.from({ length: tamanho }, () => {
            telefoneSeq++;
            const tIni = Date.now();
            return svc.criarAtendimento({
              canal: telefoneSeq % 2 === 0 ? 'TELEFONE' : 'WHATSAPP',
              clienteNome: `Cliente Concorrente ${telefoneSeq}`,
              clienteTelefone: `179${String(9000000 + telefoneSeq).padStart(8, '0')}`,
              categoriaId,
              origemEndereco: `Rua Carga, ${telefoneSeq}`,
              origemLat: -21.13 + Math.random() * 0.01,
              origemLng: -48.97 + Math.random() * 0.01,
              destinoEndereco: `Av. Carga, ${telefoneSeq}`,
              destinoLat: -21.14 + Math.random() * 0.01,
              destinoLng: -48.98 + Math.random() * 0.01,
              tipo: 'IMEDIATA',
            } as any, op).then((r) => {
              latencias.push(Date.now() - tIni);
              return r;
            });
          }),
        );
        for (const r of resultados) {
          if (r.status === 'fulfilled') {
            idsCriados.push(r.value.id);
            corridaIdsCriados.push(r.value.corridaId);
          } else {
            falhouAlgumaVez = true;
            console.error(`  [FALHA] ${(r.reason as Error).message}`);
          }
        }
        feitos += tamanho;
        console.error(`  ... ${feitos}/${qtd} (rajada de ${tamanho} em ${Date.now() - t0}ms)`);
      }
      return latencias;
    }

    for (const [cenario, qtd, concorrencia] of [
      ['Cenário 1 — 100 simultâneos (rajadas de 25)', 100, 25],
      ['Cenário 2 — 500 simultâneos (rajadas de 50)', 500, 50],
      ['Cenário 3 — 1000 simultâneos (rajadas de 100)', 1000, 100],
    ] as [string, number, number][]) {
      console.error(`\n${cenario}`);
      const t0 = Date.now();
      const latencias = await rajada(qtd, concorrencia);
      const total = Date.now() - t0;
      console.error(`  concluído em ${total}ms — ${(qtd / (total / 1000)).toFixed(1)} atendimentos/s — p50=${percentil(latencias, 50)}ms p95=${percentil(latencias, 95)}ms max=${Math.max(...latencias)}ms`);
    }

    // ── Verificação de integridade: duplicidade / perda ──────────────────
    const [{ n: totalNoBanco }] = await ds.query(`SELECT COUNT(*)::int n FROM atendimentos WHERE tenant_id = $1`, [tenantId]);
    const idsUnicos = new Set(idsCriados);
    const corridaIdsUnicos = new Set(corridaIdsCriados);
    console.error(`\nIntegridade: ${idsCriados.length} atendimentos criados pelo client, ${idsUnicos.size} ids únicos, ${corridaIdsUnicos.size} corrida_ids únicos, ${totalNoBanco} linhas no banco.`);
    const ok = !falhouAlgumaVez
      && idsCriados.length === idsUnicos.size
      && corridaIdsCriados.length === corridaIdsUnicos.size
      && Number(totalNoBanco) === idsCriados.length;
    console.error(ok
      ? 'OK — 1600 atendimentos, 1600 ids distintos, 1600 corridas distintas, sem duplicidade nem deadlock sob concorrência real.'
      : 'FALHA — duplicidade, perda ou erro detectado sob concorrência.');
    process.exitCode = ok ? 0 : 1;
  } finally {
    console.error('\nLimpando dados de carga (tenant descartável)...');
    await ds.query(`DELETE FROM atendimentos WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM corridas WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM passageiros WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM clientes_frequentes WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM configuracoes_central_atendimento WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM service_categories WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM tenants WHERE id=$1`, [tenantId]).catch(() => undefined);
    await app.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
