import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { contextoRls, registrarQuerySemContexto, rlsLigado, sqlDoContexto } from './rls-context';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS — faz o contexto declarado (rls-context.ts) valer DENTRO do Postgres em
//  toda query que a aplicação executa pelo TypeORM (repositories, QueryBuilder,
//  dataSource.query, transações), sem trocar código de nenhum módulo.
//
//  • Transação da aplicação (dataSource.transaction / queryRunner.startTransaction):
//    logo após o START TRANSACTION, `set_config(..., true)` = SET LOCAL.
//  • Query avulsa (autocommit): `BEGIN; SET LOCAL` num único envio → query →
//    COMMIT, na MESMA conexão do QueryRunner. Com PgBouncer em modo
//    transaction, isso garante que o SET e a query rodam na mesma conexão de
//    servidor; nunca SET de sessão.
//
//  Sem contexto (ou contexto `indefinido`): comportamento byte a byte o de
//  antes — padrão do papel — e a query entra no contador de "sem contexto"
//  (pré-requisito do corte do bypass, ADR-0001).
//  `DB_RLS_ENFORCED=false`: nenhum SET, volta à Fase A (interruptor).
// ─────────────────────────────────────────────────────────────────────────────
let instalado = false;

export function instalarRlsNoQueryRunner(): void {
  if (instalado) return;
  instalado = true;

  const proto = PostgresQueryRunner.prototype as any;
  const queryOriginal = proto.query as (this: any, q: string, p?: unknown[], s?: boolean) => Promise<any>;
  const startOriginal = proto.startTransaction as (this: any, iso?: unknown) => Promise<void>;

  proto.startTransaction = async function (this: any, isolationLevel?: unknown): Promise<void> {
    const raiz = this.transactionDepth === 0;
    await startOriginal.call(this, isolationLevel);
    if (!raiz) return;
    const ctx = contextoRls();
    const sql = ctx ? sqlDoContexto(ctx) : null;
    if (!sql) { registrarQuerySemContexto(ctx, 'START TRANSACTION'); return; }
    if (rlsLigado()) await queryOriginal.call(this, sql);
  };

  proto.query = async function (this: any, query: string, parameters?: unknown[], useStructuredResult?: boolean): Promise<any> {
    // Dentro de transação: o SET LOCAL já foi feito no START TRANSACTION.
    if (this.isTransactionActive) return queryOriginal.call(this, query, parameters, useStructuredResult);
    const ctx = contextoRls();
    const sql = ctx ? sqlDoContexto(ctx) : null;
    if (!sql) {
      registrarQuerySemContexto(ctx, query);
      return queryOriginal.call(this, query, parameters, useStructuredResult);
    }
    if (!rlsLigado()) return queryOriginal.call(this, query, parameters, useStructuredResult);
    await queryOriginal.call(this, `BEGIN; ${sql}`);
    try {
      const resultado = await queryOriginal.call(this, query, parameters, useStructuredResult);
      await queryOriginal.call(this, 'COMMIT');
      return resultado;
    } catch (erro) {
      await queryOriginal.call(this, 'ROLLBACK').catch(() => undefined);
      throw erro;
    }
  };
}
