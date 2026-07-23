import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum CustomServiceCategoryStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
}

// Agrupamento visual dos Serviços Personalizados (ex.: "Conforto", "Premium")
// — não confundir com service-categories (categorias de veículo: Econômico/
// Executivo/etc.), domínio completamente diferente.
@Entity('custom_service_categories')
export class CustomServiceCategory {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ default: 'Gift' })
  icone: string;

  @Column({ default: '#0055FF' })
  cor: string;

  @Column({ default: 0 })
  ordem: number;

  @Column({ type: 'enum', enum: CustomServiceCategoryStatus, default: CustomServiceCategoryStatus.ATIVO })
  status: CustomServiceCategoryStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
