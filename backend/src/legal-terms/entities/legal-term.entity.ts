import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

export enum PublicoTermo {
  PASSAGEIRO = 'PASSAGEIRO',
  MOTORISTA = 'MOTORISTA',
}

// RN-040 — versão de um documento legal (Termos de Uso, Política de
// Privacidade, LGPD, Regras de Uso) por público. A vigente é a publicada mais
// recente de cada (publico, documentType). Documento da rede — sem tenant_id.
@Entity('legal_terms')
export class LegalTerm {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  publico: PublicoTermo;

  @Column({ name: 'document_type', type: 'varchar', length: 40 })
  documentType: string;

  @Column({ type: 'varchar', length: 20 })
  versao: string;

  @Column({ type: 'varchar', length: 200 })
  titulo: string;

  @Column({ type: 'text' })
  conteudo: string;

  @Column({ default: true })
  obrigatorio: boolean;

  @Column({ name: 'publicado_em', type: 'timestamp' })
  publicadoEm: Date;

  @Column({ name: 'publicado_por', type: 'uuid', nullable: true })
  publicadoPor: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
