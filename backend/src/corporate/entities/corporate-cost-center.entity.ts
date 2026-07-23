import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CorporateStatusItem {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

@Entity('corporate_cost_centers')
export class CorporateCostCenter {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column()
  codigo: string;

  @Column()
  nome: string;

  @Column({ type: 'text', nullable: true })
  descricao: string;

  @Column({ nullable: true })
  gestor: string;

  @Column({ type: 'enum', enum: CorporateStatusItem, default: CorporateStatusItem.ATIVO })
  status: CorporateStatusItem;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
