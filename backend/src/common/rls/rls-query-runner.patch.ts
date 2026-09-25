import { PostgresQueryRunner } from 'typeorm/driver/postgres/PostgresQueryRunner';
import { contextoRls, SQL_TENANT_LOCAL } from './rls-context';

// ─────────────────────────────────────────────────────────────────────────────
//  RLS — Fase B: faz o tenant do request valer DENTRO do Postgres em toda query
//  que a aplicação executa pelo TypeORM (repositories, QueryBuilder,
//  dataSource.query, transações), sem trocar código de nenhum módulo.
//
//  Só age quando há contexto (request HTTP de papel travado no tenant — ver
//  rls-context.ts). Sem contexto, o comportamento é byte a byte o de antes.
//
//  • Transação da aplicação (dataSource.transaction / queryRunner.startTransaction):
//    logo após o START TRANSACTION, `set_config(..., true)` = SET LOCAL.
//  • Query avulsa (autocommit): envolvida em BEGIN → SET LOCAL → query → COMMIT
//    na MESMA conexão do QueryRunner. Com PgBouncer em modo transaction, isso
//    garante que o SET e a query rodam na mesma conexão de servidor.
//
//  Custo: 3 round-trips extras por query avulsa, só para os papéis de franquia
//  (painel administrativo) — o caminho quente de corridas (motorista/passageiro)
//  e a Matriz não passam por aqui.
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
    const ctx = contextoRls();
    if (raiz && ctx) await queryOriginal.call(this, SQL_TENANT_LOCAL, [ctx.tenantId]);
  };

  proto.query = async function (this: any, query: string, parameters?: unknown[], useStructuredResult?: boolean): Promise<any> {
    const ctx = contextoRls();
    if (!ctx || this.isTransactionActive) return queryOriginal.call(this, query, parameters, useStructuredResult);
    await queryOriginal.call(this, 'BEGIN');
    try {
      await queryOriginal.call(this, SQL_TENANT_LOCAL, [ctx.tenantId]);
      const resultado = await queryOriginal.call(this, query, parameters, useStructuredResult);
      await queryOriginal.call(this, 'COMMIT');
      return resultado;
    } catch (erro) {
      await queryOriginal.call(this, 'ROLLBACK').catch(() => undefined);
      throw erro;
    }
  };
}
