import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Card 02 — Corrida Aceita. Mensagem Rápida enviada pelo motorista pro
// passageiro. Unidirecional por decisão de escopo (ver migration
// 1700000066000-CreateCorridaMensagens): escrita real, sem consumidor do lado
// do Passageiro ainda.
export enum CorridaMensagemTexto {
  ESTOU_CHEGANDO = 'ESTOU_CHEGANDO',
  CHEGO_EM_ALGUNS_MINUTOS = 'CHEGO_EM_ALGUNS_MINUTOS',
  ESTOU_NO_LOCAL = 'ESTOU_NO_LOCAL',
}

export const CORRIDA_MENSAGEM_LABEL: Record<CorridaMensagemTexto, string> = {
  [CorridaMensagemTexto.ESTOU_CHEGANDO]: 'Estou chegando',
  [CorridaMensagemTexto.CHEGO_EM_ALGUNS_MINUTOS]: 'Chego em alguns minutos',
  [CorridaMensagemTexto.ESTOU_NO_LOCAL]: 'Estou no local',
};

@Entity('corrida_mensagens')
export class CorridaMensagem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ name: 'motorista_id' })
  motoristaId: string;

  // varchar simples (não enum nativo do Postgres) — mesma escolha já usada em
  // outras colunas "enum de fato, tipo de banco simples" desta base (ex.:
  // Corrida.metodoDespacho) pra nunca correr o risco de drift entre o enum
  // do TypeScript e um tipo `enum` do Postgres criado à mão numa migration
  // (ver CLAUDE.md — wallet_transactions_type_enum). Validação de valor
  // fica no DTO (class-validator @IsEnum), não no banco.
  @Column({ type: 'varchar' })
  texto: CorridaMensagemTexto;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
