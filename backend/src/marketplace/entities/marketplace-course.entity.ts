import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { MarketplaceItemStatus } from './marketplace-product.entity';

export enum MarketplaceCourseFormat { PRESENCIAL = 'PRESENCIAL', ONLINE = 'ONLINE', HIBRIDO = 'HIBRIDO' }

@Entity('marketplace_courses')
export class MarketplaceCourse {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id' }) tenantId: string;
  @Column() titulo: string;
  @Column({ nullable: true }) categoria: string;
  @Column({ nullable: true }) instrutor: string;
  @Column({ type: 'text', nullable: true }) descricao: string;
  @Column({ name: 'carga_horaria_horas', default: 0 }) cargaHorariaHoras: number;
  @Column({ default: false }) certificado: boolean;
  @Column({ type: 'enum', enum: MarketplaceCourseFormat, default: MarketplaceCourseFormat.ONLINE }) formato: MarketplaceCourseFormat;
  @Column({ type: 'enum', enum: MarketplaceItemStatus, default: MarketplaceItemStatus.ATIVO }) status: MarketplaceItemStatus;
  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
}
