import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Contatos de emergência do motorista (Central SOS, app mobile) — pertencem
// exclusivamente a ele (BR-SOS-006/007), nunca visíveis a outro motorista
// nem editáveis pelo Painel Master (só o limite de quantos cabem vem de lá,
// ver SecurityRule.sosMaxContatosEmergencia).
@Entity('driver_emergency_contacts')
export class DriverEmergencyContact {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;
  @Column() nome: string;
  @Column() parentesco: string;
  @Column() telefone: string;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
