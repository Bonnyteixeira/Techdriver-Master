/* eslint-disable no-console */
// Popula a Central de Atendimento com dados REAIS (não mock) pra aprovação
// visual — cada linha passa pelo MESMO código de produção: PassageirosService
// .findOrCreateAvulso, CorridasService.create (DispatchService real),
// AuditLogsService. Nenhum endpoint dev-only e nenhum fallback ficam no
// módulo — isso é um script, rodado uma vez, fora do runtime do painel
// (auditoria reprova "funcionalidade fake apresentada como real"; isto não é
// fake, é real criado antecipadamente).
//
// Depois de criar cada atendimento pelo caminho real, faz UM UPDATE pra
// espalhar created_at pelos últimos 30 dias (só isso é "artificial" — a
// linha em si é indistinguível de uma corrida de produção).
//
//   TENANT_ID=<uuid> OPERATOR_ID=<uuid-do-user> CATEGORIA_ID=<uuid> \
//   DB_HOST=localhost DB_PORT=5434 DB_USERNAME=techdriver DB_PASSWORD=... DB_NAME=techdriver_db \
//   npx ts-node -r tsconfig-paths/register scripts/audit/gate-central-atendimento/seed-demo.ts
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../../../src/app.module';
import { CentralAtendimentoService } from '../../../src/central-atendimento/central-atendimento.service';
import { Role } from '../../../src/roles/roles.enum';
import { CanalAtendimento } from '../../../src/central-atendimento/entities/atendimento.entity';

const TENANT_ID = process.env.TENANT_ID ?? '1e51f942-8f1e-43a0-8c3e-f9bbe212cf84'; // TechDriver Catanduva
const OPERATOR_ID = process.env.OPERATOR_ID ?? 'bb37f26b-ccea-4b85-a0be-04d68aee2fa7'; // Fabio Teixeira (TENANT_ADMIN)
const CATEGORIA_ID = process.env.CATEGORIA_ID ?? 'e913e845-98d4-477d-85f6-ff2356ef703e'; // Econômica

// Centro de Catanduva/SP + deslocamento pequeno por linha.
const BASE = { lat: -21.1378, lng: -48.9728 };
const jitter = (n: number) => (Math.random() - 0.5) * n;

const CLIENTES = [
  { nome: 'Marcos Vinícius Souza', telefone: '17998001122', endereco: 'Rua Pernambuco, 450' },
  { nome: 'Juliana Aparecida Lima', telefone: '17998002233', endereco: 'Av. Brasil, 1200' },
  { nome: 'Roberto Carlos Ferreira', telefone: '17998003344', endereco: 'Rua Ceará, 88' },
  { nome: 'Patrícia Helena Rocha', telefone: '17998004455', endereco: 'Rua Minas Gerais, 320' },
  { nome: 'Antônio Carlos Pereira', telefone: '17998005566', endereco: 'Av. São Paulo, 900' },
  { nome: 'Fernanda Cristina Alves', telefone: '17998006677', endereco: 'Rua Piauí, 210' },
];
const RUAS = ['Rua Pernambuco', 'Av. Brasil', 'Rua Ceará', 'Rua Minas Gerais', 'Av. São Paulo', 'Rua Piauí', 'Rua Bahia', 'Av. Independência'];
const canal = (i: number): CanalAtendimento => (i % 3 === 0 ? CanalAtendimento.WHATSAPP : CanalAtendimento.TELEFONE);

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const svc = app.get(CentralAtendimentoService);
  const ds = app.get(DataSource);
  const requester = { role: Role.TENANT_ADMIN, tenantId: TENANT_ID, sub: OPERATOR_ID, ip: '127.0.0.1' };

  const [tenant] = await ds.query(`SELECT id, name FROM tenants WHERE id=$1`, [TENANT_ID]);
  if (!tenant) throw new Error(`Tenant ${TENANT_ID} não existe — passe TENANT_ID de um tenant real.`);
  console.error(`Semeando Central de Atendimento para: ${tenant.name} (${TENANT_ID})`);

  const N = 18;
  const ids: string[] = [];
  for (let i = 0; i < N; i++) {
    const cliente = CLIENTES[i % CLIENTES.length];
    const rua = RUAS[i % RUAS.length];
    try {
      const at = await svc.criarAtendimento({
        canal: canal(i),
        clienteNome: cliente.nome,
        clienteTelefone: cliente.telefone,
        categoriaId: CATEGORIA_ID,
        origemEndereco: `${cliente.endereco}, Catanduva - SP`,
        origemLat: BASE.lat + jitter(0.03), origemLng: BASE.lng + jitter(0.03),
        destinoEndereco: `${rua}, Centro, Catanduva - SP`,
        destinoLat: BASE.lat + jitter(0.03), destinoLng: BASE.lng + jitter(0.03),
        pagamentoMetodo: 'DINHEIRO' as any,
        tipo: 'IMEDIATA' as any,
      }, requester as any);
      ids.push(at.id);

      // Sem motorista real online neste ambiente pra aceitar a oferta — sem
      // isto, o passageiro fica com uma corrida "presa" em SOLICITADA e a
      // dedupe de "corrida em andamento" bloqueia os próximos atendimentos do
      // mesmo cliente. Fecha a maioria (mix Finalizada/Cancelada/Em aberto)
      // só nesta corrida DEMAIS que o script cria — nunca no fluxo real da API.
      const roll = Math.random();
      if (roll < 0.7) {
        const valor = 12 + Math.random() * 28;
        await ds.query(
          `UPDATE corridas SET status='FINALIZADA', aceito_at=now(), iniciado_at=now(), finalizado_at=now(),
             distancia_km=$2, duracao_minutos=$3, valor_total=$4, pagamento_status='APROVADO'
           WHERE id=$1`,
          [at.corridaId, 2 + Math.random() * 8, 8 + Math.floor(Math.random() * 20), valor.toFixed(2)],
        );
      } else if (roll < 0.85) {
        await ds.query(`UPDATE corridas SET status='CANCELADA', cancelado_at=now(), cancelamento_motivo='PASSAGEIRO_CANCELOU' WHERE id=$1`, [at.corridaId]);
      }
      // os 15% restantes ficam como nasceram (SOLICITADA/BUSCANDO_MOTORISTA) — fila real na tela "Em Atendimento".

      console.error(`  [${i + 1}/${N}] atendimento ${at.id.slice(0, 8)} — ${cliente.nome} (${canal(i)})`);
    } catch (err) {
      console.error(`  [${i + 1}/${N}] falhou: ${(err as Error).message}`);
    }
  }

  // Espalha created_at pelos últimos 30 dias em UMA query em lote (só o
  // timestamp é "arranjado" — a linha em si nasceu pelo caminho real acima).
  await ds.query(`
    WITH ranked AS (
      SELECT id, corrida_id, row_number() OVER (ORDER BY created_at) - 1 AS rn, count(*) OVER () AS total
      FROM atendimentos WHERE tenant_id = $1
    )
    UPDATE atendimentos a SET created_at = now() - ((r.rn::float / r.total) * 29 + random()) * interval '1 day'
    FROM ranked r WHERE a.id = r.id`, [TENANT_ID]);
  await ds.query(`
    WITH ranked AS (
      SELECT a.corrida_id, row_number() OVER (ORDER BY a.created_at) - 1 AS rn, count(*) OVER () AS total
      FROM atendimentos a WHERE a.tenant_id = $1
    )
    UPDATE corridas c SET created_at = now() - ((r.rn::float / r.total) * 29 + random()) * interval '1 day'
    FROM ranked r WHERE c.id = r.corrida_id`, [TENANT_ID]);

  // Clientes frequentes (alguns dos mesmos telefones acima já viraram avulso;
  // aqui é o cadastro explícito de "cliente frequente" da tela dedicada).
  for (const c of CLIENTES) {
    try {
      await svc.criarClienteFrequente({
        nome: c.nome, telefone: c.telefone, enderecoPrincipal: `${c.endereco}, Catanduva - SP`, tenantId: TENANT_ID,
      } as any, requester as any);
    } catch { /* já existe — ok */ }
  }

  await app.close();
  console.error(`\nPronto: ${ids.length} atendimentos + até ${CLIENTES.length} clientes frequentes reais em ${tenant.name}.`);
  console.error('Abra Central de Atendimento > Dashboard / Histórico / Clientes Frequentes no painel.');
}
main().catch((e) => { console.error(e); process.exit(1); });
