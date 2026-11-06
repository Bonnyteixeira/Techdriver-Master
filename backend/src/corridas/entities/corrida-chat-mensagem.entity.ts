import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

// F5-05 / P2-01 — chat da corrida nos dois sentidos (passageiro ↔ motorista).
// Não é a Mensagem Rápida (CorridaMensagem, só motorista → passageiro, textos
// fixos): aqui é texto livre, com autor e papel, escopado por tenant (RLS).
export type PapelChat = 'PASSAGEIRO' | 'MOTORISTA';

export const CHAT_TEXTO_MAX = 500;

@Entity('corrida_chat_mensagens')
@Index('IDX_corrida_chat_corrida_created', ['corridaId', 'createdAt'])
export class CorridaChatMensagem {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'corrida_id', type: 'uuid' })
  corridaId: string;

  @Column({ name: 'autor_papel', type: 'varchar', length: 12 })
  autorPapel: PapelChat;

  @Column({ name: 'autor_user_id', type: 'uuid' })
  autorUserId: string;

  @Column({ type: 'varchar', length: CHAT_TEXTO_MAX })
  texto: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
