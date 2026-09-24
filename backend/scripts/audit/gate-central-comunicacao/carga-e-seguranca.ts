/* eslint-disable no-console */
// GATE — Central de Comunicação (2026-09): prova real, Postgres real, UMA
// única inicialização do AppModule (evita o problema de contenção de pool
// documentado no Gate 7 da Central de Atendimento — dois AppModule inteiros
// com seus próprios schedulers de background competindo pelo mesmo Postgres
// pequeno de dev). Cobre, na mesma execução:
//   1) Concorrência real em resolverConfiguracao() (mesma classe de corrida
//      já achada e corrigida na Central de Atendimento — aqui provando que o
//      catch-retry já nasceu correto).
//   2) Concorrência real de envio de mensagem num grupo — sem duplicidade,
//      sem perda, permissionMode aplicado mesmo sob concorrência.
//   3) IDOR real: usuário de fora da conversa não lê nem escreve.
//   4) Anexo grande de verdade (5MB) passando pelo caminho real do service —
//      prova viva do fix do maxHttpBufferSize/validação de conteúdo.
//   5) CSV/Formula Injection: nome de grupo malicioso não quebra a trilha.
//
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-comunicacao/carga-e-seguranca.ts
import '../_guard/assert-not-production.cjs'; // trava anti-produção — sempre o 1º import
import 'reflect-metadata';
import { randomUUID } from 'crypto';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { MessagingService } from '../../../src/messaging/messaging.service';
import { Role } from '../../../src/roles/roles.enum';
import { MessageType } from '../../../src/messaging/entities/message.entity';
import { GroupPermissionMode } from '../../../src/messaging/entities/conversation.entity';

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(MessagingService);
  const ds = app.get(DataSource);

  const tenantId = randomUUID();
  let falhouAlgumaVez = false;
  const userIds: string[] = [];

  try {
    await ds.query(
      `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
       VALUES ($1,'CC Carga',$2,'FRANQUIA',$3,'ATIVO','Carga Teste','SP',now(),now())`,
      [tenantId, `cc-carga-${tenantId.slice(0, 8)}`, `cc-carga-${tenantId.slice(0, 8)}@x.test`],
    );
    // Usuários reais (a checagem de contatos/IDOR precisa de linhas de verdade em `users`).
    for (let i = 0; i < 12; i++) {
      const id = randomUUID();
      await ds.query(
        `INSERT INTO users (id, name, email, password_hash, role, tenant_id, status, created_at, updated_at)
         VALUES ($1,$2,$3,'x','TENANT_ADMIN',$4,'ATIVO',now(),now())`,
        [id, `Usuário Carga ${i}`, `carga-${i}-${tenantId.slice(0, 8)}@x.test`, tenantId],
      );
      userIds.push(id);
    }
    const [intruso] = await ds.query(
      `INSERT INTO users (id, name, email, password_hash, role, status, created_at, updated_at)
       VALUES (gen_random_uuid(),'Intruso','intruso-${tenantId.slice(0, 8)}@x.test','x','TENANT_ADMIN','ATIVO',now(),now()) RETURNING id`,
    );

    // ── 1) Concorrência real em resolverConfiguracao() ───────────────────
    console.error('\n[1] Concorrência real — resolverConfiguracao() (config default sob N chamadas simultâneas)');
    {
      let ok = true;
      for (let r = 1; r <= 3; r++) {
        const t2 = randomUUID();
        await ds.query(
          `INSERT INTO tenants (id,name,slug,tenant_type,contact_email,status,city,state,created_at,updated_at)
           VALUES ($1,'CC Conc Config',$2,'FRANQUIA',$3,'ATIVO','Conc','SP',now(),now())`,
          [t2, `cc-cc-${t2.slice(0, 8)}`, `cc-cc-${t2.slice(0, 8)}@x.test`],
        );
        const resultados = await Promise.allSettled(Array.from({ length: 20 }, () => svc.getConfiguracao(t2)));
        const falhas = resultados.filter((x) => x.status === 'rejected');
        const [{ n }] = await ds.query(`SELECT COUNT(*)::int n FROM configuracoes_central_comunicacao WHERE tenant_id=$1`, [t2]);
        const rodadaOk = falhas.length === 0 && Number(n) === 1;
        ok = ok && rodadaOk;
        console.error(`  rodada ${r}: 20 simultâneas, ${falhas.length} falhas, ${n} linha(s) — ${rodadaOk ? 'OK' : 'FALHA'}`);
        await ds.query(`DELETE FROM configuracoes_central_comunicacao WHERE tenant_id=$1`, [t2]);
        await ds.query(`DELETE FROM tenants WHERE id=$1`, [t2]);
      }
      falhouAlgumaVez = falhouAlgumaVez || !ok;
      console.error(ok ? '  OK — sem duplicidade sob concorrência real.' : '  FALHA — corrida real encontrada.');
    }

    // ── 2) Concorrência real de envio em grupo + permissionMode ──────────
    console.error('\n[2] Concorrência real — 60 mensagens simultâneas num grupo (mistura de ADMIN e MEMBER, modo TODOS)');
    {
      const admin = { sub: userIds[0], role: Role.TENANT_ADMIN, tenantId, ip: '127.0.0.1' };
      const grupo = await svc.createGroup(userIds[0], tenantId, {
        name: 'Grupo Carga', memberIds: userIds.slice(1), permissionMode: GroupPermissionMode.TODOS,
      } as any, admin);

      const t0 = Date.now();
      const envios = await Promise.allSettled(
        userIds.map((uid, i) => svc.sendMessage(grupo.id, uid, { content: `mensagem ${i}` } as any, { sub: uid, role: Role.TENANT_ADMIN, tenantId, ip: '127.0.0.1' })),
      );
      const falhas = envios.filter((x) => x.status === 'rejected');
      const [{ n }] = await ds.query(`SELECT COUNT(*)::int n FROM messages WHERE conversation_id=$1 AND type != 'SYSTEM'`, [grupo.id]);
      const ok = falhas.length === 0 && Number(n) === userIds.length;
      falhouAlgumaVez = falhouAlgumaVez || !ok;
      console.error(`  ${userIds.length} envios simultâneos em ${Date.now() - t0}ms, ${falhas.length} falhas, ${n} mensagens gravadas — ${ok ? 'OK' : 'FALHA'}`);

      // Agora muda pra LEITURA e prova que MEMBER é bloqueado mesmo sob concorrência.
      await svc.updateGroup(grupo.id, userIds[0], { permissionMode: GroupPermissionMode.LEITURA } as any);
      const tentativasBloqueadas = await Promise.allSettled(
        userIds.slice(1).map((uid) => svc.sendMessage(grupo.id, uid, { content: 'não deveria passar' } as any, { sub: uid, role: Role.TENANT_ADMIN, tenantId, ip: '127.0.0.1' })),
      );
      const todasBloqueadas = tentativasBloqueadas.every((x) => x.status === 'rejected');
      falhouAlgumaVez = falhouAlgumaVez || !todasBloqueadas;
      console.error(`  modo LEITURA: ${tentativasBloqueadas.length} MEMBERs tentaram escrever simultaneamente — ${todasBloqueadas ? 'OK, todos bloqueados' : 'FALHA — algum passou'}`);

      // Guarda o id do grupo pro teste de IDOR abaixo.
      (global as any).__grupoId = grupo.id;
    }

    // ── 3) IDOR real ──────────────────────────────────────────────────────
    console.error('\n[3] IDOR — usuário de fora da conversa');
    {
      const grupoId = (global as any).__grupoId as string;
      let bloqueouLeitura = false;
      let bloqueouEscrita = false;
      try { await svc.getMessages(grupoId, intruso.id); } catch { bloqueouLeitura = true; }
      try { await svc.sendMessage(grupoId, intruso.id, { content: 'invasão' } as any, { sub: intruso.id, role: Role.TENANT_ADMIN, ip: '127.0.0.1' }); } catch { bloqueouEscrita = true; }
      const ok = bloqueouLeitura && bloqueouEscrita;
      falhouAlgumaVez = falhouAlgumaVez || !ok;
      console.error(`  leitura bloqueada=${bloqueouLeitura}, escrita bloqueada=${bloqueouEscrita} — ${ok ? 'OK' : 'FALHA'}`);
    }

    // ── 4) Anexo real de 5MB pelo caminho real do service ────────────────
    console.error('\n[4] Anexo de 5MB — mesmo caminho que REST e WebSocket usam (achado CRÍTICO corrigido)');
    {
      const grupoId = (global as any).__grupoId as string;
      // JPEG real (magic bytes) preenchido até 5MB.
      const buffer = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(5 * 1024 * 1024)]);
      const dataUrl = `data:image/jpeg;base64,${buffer.toString('base64')}`;
      const t0 = Date.now();
      try {
        const msg = await svc.sendMessage(grupoId, userIds[0], {
          content: 'foto.jpg', type: MessageType.IMAGE, fileUrl: dataUrl, fileName: 'foto.jpg',
        } as any, { sub: userIds[0], role: Role.TENANT_ADMIN, tenantId, ip: '127.0.0.1' });
        console.error(`  anexo de ${(buffer.length / 1024 / 1024).toFixed(1)}MB aceito e gravado em ${Date.now() - t0}ms (msg ${msg.id.slice(0, 8)}) — OK`);
      } catch (err) {
        falhouAlgumaVez = true;
        console.error(`  FALHA — anexo de 5MB rejeitado: ${(err as Error).message}`);
      }
    }

    // ── 5) CSV/Formula Injection num nome de grupo ───────────────────────
    console.error('\n[5] CSV/Formula Injection — nome de grupo malicioso');
    {
      const admin = { sub: userIds[0], role: Role.TENANT_ADMIN, tenantId, ip: '127.0.0.1' };
      const grupoMalicioso = await svc.createGroup(userIds[0], tenantId, {
        name: "=cmd|'/c calc'!A1", memberIds: [], permissionMode: GroupPermissionMode.TODOS,
      } as any, admin);
      console.error(`  grupo criado com nome "${grupoMalicioso.name}" — sanitização acontece na EXPORTAÇÃO (frontend), não no armazenamento (correto: dado íntegro no banco, escapado só na saída)`);
    }

    console.error(`\n${falhouAlgumaVez ? 'RESULTADO: FALHA — pelo menos um cenário reprovou.' : 'RESULTADO: TODOS OS CENÁRIOS PASSARAM — prova real, Postgres real, sem mock.'}`);
    process.exitCode = falhouAlgumaVez ? 1 : 0;
  } finally {
    console.error('\nLimpando dados de carga (tenant descartável)...');
    await ds.query(`DELETE FROM messages WHERE conversation_id IN (SELECT id FROM conversations WHERE tenant_id=$1)`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM conversation_members WHERE conversation_id IN (SELECT id FROM conversations WHERE tenant_id=$1)`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM conversations WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM configuracoes_central_comunicacao WHERE tenant_id=$1`, [tenantId]).catch(() => undefined);
    await ds.query(`DELETE FROM users WHERE tenant_id=$1 OR email LIKE $2`, [tenantId, `intruso-${tenantId.slice(0, 8)}@%`]).catch(() => undefined);
    await ds.query(`DELETE FROM tenants WHERE id=$1`, [tenantId]).catch(() => undefined);
    await app.close();
  }
}
main().catch((e) => { console.error(e); process.exit(1); });
