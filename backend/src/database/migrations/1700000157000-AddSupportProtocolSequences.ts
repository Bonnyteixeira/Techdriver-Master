import { MigrationInterface, QueryRunner } from 'typeorm';

// Gate Final Enterprise Gold — Central de Suporte (2026-09): achado real sob
// 500 criações simultâneas do mesmo tipo — o contador em
// support_ticket_protocol_counters (UPSERT numa única linha, migration
// 1700000155000) resolvia a corrida em 100/250 concorrentes, mas em 500 vira
// um gargalo sério: um UPDATE numa linha compartilhada é bloqueante no
// Postgres — cada transação concorrente espera a anterior COMMITAR pra
// adquirir o lock, formando uma fila serial. Sob 500 simultâneas isso esgota
// o pool de conexões (cada uma presa esperando a vez) e 82% das requisições
// falhavam com "timeout exceeded when trying to connect" — 0 corrupção, mas
// disponibilidade real comprometida.
//
// Correção: SEQUENCE nativa por tipo de ticket. `nextval()` usa um lock leve
// e NÃO-transacional (não fica preso a COMMIT/ROLLBACK) — é o mecanismo que o
// próprio Postgres oferece exatamente pra geração de contador sob alta
// concorrência, ao contrário de um UPDATE de linha comum. Efeito colateral
// aceito conscientemente: o número não reinicia mais a cada ano (só o
// prefixo+ano no protocolo continuam corretos) — troca aceitável por não ter
// mais nenhum ponto de serialização na criação de ticket.
export class AddSupportProtocolSequences1700000157000 implements MigrationInterface {
  name = 'AddSupportProtocolSequences1700000157000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS support_protocol_seq_chamado;`);
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS support_protocol_seq_solicitacao;`);
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS support_protocol_seq_incidente;`);
    await qr.query(`CREATE SEQUENCE IF NOT EXISTS support_protocol_seq_objeto_perdido;`);
    // Continua a numeração de onde o contador antigo parou, por tipo/ano
    // corrente, pra nunca colidir com protocolos já emitidos.
    const rows: { tipo: string; seq: string }[] = await qr.query(
      `SELECT tipo, seq FROM support_ticket_protocol_counters WHERE ano = date_part('year', now())`,
    );
    const seqTable: Record<string, string> = {
      CHAMADO: 'support_protocol_seq_chamado',
      SOLICITACAO: 'support_protocol_seq_solicitacao',
      INCIDENTE: 'support_protocol_seq_incidente',
      OBJETO_PERDIDO: 'support_protocol_seq_objeto_perdido',
    };
    for (const row of rows) {
      const seqName = seqTable[row.tipo];
      if (seqName) await qr.query(`SELECT setval('${seqName}', $1)`, [Number(row.seq)]);
    }
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`DROP SEQUENCE IF EXISTS support_protocol_seq_chamado;`);
    await qr.query(`DROP SEQUENCE IF EXISTS support_protocol_seq_solicitacao;`);
    await qr.query(`DROP SEQUENCE IF EXISTS support_protocol_seq_incidente;`);
    await qr.query(`DROP SEQUENCE IF EXISTS support_protocol_seq_objeto_perdido;`);
  }
}
