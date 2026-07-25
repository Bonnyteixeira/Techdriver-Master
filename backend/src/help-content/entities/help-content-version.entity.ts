import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Histórico de versões de um HelpContent — usuário, data/hora, conteúdo
// anterior e novo (snapshot dos campos editáveis). `helpContentId` é
// referência solta (sem FK/relation), mesmo padrão de Corrida.motoristaId.
@Entity('help_content_versions')
export class HelpContentVersion {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'help_content_id' })
  helpContentId: string;

  @Column({ name: 'user_id', nullable: true })
  userId: string;

  @Column({ name: 'conteudo_anterior', type: 'jsonb' })
  conteudoAnterior: Record<string, unknown>;

  @Column({ name: 'conteudo_novo', type: 'jsonb' })
  conteudoNovo: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
