import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { CorporateStatusItem } from './corporate-cost-center.entity';

@Entity('corporate_employees')
export class CorporateEmployee {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'empresa_id' })
  empresaId: string;

  @Column({ name: 'centro_custo_id', nullable: true })
  centroCustoId: string | null;

  @Column()
  nome: string;

  @Column({ nullable: true })
  cpf: string;

  @Column({ nullable: true })
  email: string;

  @Column({ nullable: true })
  telefone: string;

  @Column({ nullable: true })
  cargo: string;

  @Column({ nullable: true })
  departamento: string;

  @Column({ name: 'limite_valor_diario', type: 'decimal', precision: 10, scale: 2, default: 0 })
  limiteValorDiario: number;

  @Column({ name: 'limite_valor_mensal', type: 'decimal', precision: 10, scale: 2, default: 0 })
  limiteValorMensal: number;

  @Column({ name: 'limite_qtd_corridas', type: 'int', default: 0 })
  limiteQtdCorridas: number;

  @Column({ name: 'horario_inicio', nullable: true })
  horarioInicio: string;

  @Column({ name: 'horario_fim', nullable: true })
  horarioFim: string;

  @Column({ type: 'enum', enum: CorporateStatusItem, default: CorporateStatusItem.ATIVO })
  status: CorporateStatusItem;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
