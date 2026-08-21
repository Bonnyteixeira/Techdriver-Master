import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('help_categories')
export class HelpCategory {
  @PrimaryGeneratedColumn('uuid') id: string;

  // null = categoria da rede inteira (Matriz); com valor = categoria própria
  // de uma franquia, nunca visível às demais (mesmo padrão de tenantId
  // nulo/rede usado em notification_campaigns e dynamic_fares).
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  // Nome de ícone lucide-react (painel) / lucide-react-native (app) — ex.: "car", "wallet".
  @Column({ nullable: true }) icone: string | null;
  @Column({ default: 0 }) ordem: number;
  @Column({ default: true }) ativo: boolean;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
