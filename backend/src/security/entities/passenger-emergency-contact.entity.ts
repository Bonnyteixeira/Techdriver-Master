import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

// Contato de emergência do passageiro (Onboarding, etapa 4 — BR-PASS-008) —
// mesma forma de driver-emergency-contact.entity.ts, só troca a FK. Opcional
// no cadastro; pertence exclusivamente ao passageiro dono.
@Entity('passenger_emergency_contacts')
export class PassengerEmergencyContact {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'passageiro_id', type: 'uuid' }) passageiroId: string;
  @Column() nome: string;
  @Column() parentesco: string;
  @Column() telefone: string;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
