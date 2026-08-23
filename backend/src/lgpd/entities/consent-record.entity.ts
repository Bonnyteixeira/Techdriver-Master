import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

@Entity('consent_records')
export class ConsentRecord {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'user_id' })
  userId: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string;

  @Column({ name: 'term_version' })
  termVersion: string;

  // Onboarding do passageiro (BR-PASS-009) — qual documento foi aceito
  // (TERMOS_USO/POLITICA_PRIVACIDADE/LGPD/REGRAS_USO/MARKETING), pra não
  // depender de um único aceite genérico cobrindo tudo. 'TERMOS_GERAL' é o
  // valor de compatibilidade das linhas gravadas antes desta coluna existir.
  @Column({ name: 'document_type', default: 'TERMOS_GERAL' })
  documentType: string;

  @Column({ nullable: true })
  ip: string;

  @Column({ name: 'consented_at', type: 'timestamp' })
  consentedAt: Date;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
