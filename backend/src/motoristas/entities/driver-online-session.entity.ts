import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, Index } from 'typeorm';

// Histórico real de sessões Online/Offline do motorista — usado pelo card
// "Tempo Online" do Histórico (mobile). Antes desta entidade não existia
// nenhum rastreamento de sessão (só `motoristas.online_status`, um valor
// atual sem histórico) — ver MotoristasService.setOnlineStatus, que abre uma
// linha aqui ao entrar ONLINE/BUSY e fecha (`finalizadoAt`) ao ir OFFLINE.
// `finalizadoAt` nulo = sessão em aberto (motorista online agora).
@Entity('driver_online_sessions')
@Index(['motoristaId', 'iniciadoAt'])
export class DriverOnlineSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'motorista_id' })
  motoristaId: string;

  @Column({ name: 'iniciado_at', type: 'timestamp' })
  iniciadoAt: Date;

  @Column({ name: 'finalizado_at', type: 'timestamp', nullable: true })
  finalizadoAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
