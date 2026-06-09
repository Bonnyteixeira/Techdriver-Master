import {
  Entity, Column, PrimaryGeneratedColumn,
  CreateDateColumn, UpdateDateColumn,
} from 'typeorm';

export enum TipoDesconto {
  PERCENTUAL = 'PERCENTUAL',
  VALOR_FIXO = 'VALOR_FIXO',
}

export enum CupomStatus {
  ATIVO    = 'ATIVO',
  INATIVO  = 'INATIVO',
  EXPIRADO = 'EXPIRADO',
}

@Entity('cupons')
export class Cupom {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column({ unique: true })
  codigo: string;

  @Column({ nullable: true })
  descricao: string;

  @Column({ name: 'tipo_desconto', type: 'enum', enum: TipoDesconto })
  tipoDesconto: TipoDesconto;

  @Column({ name: 'valor_desconto', type: 'decimal', precision: 10, scale: 2 })
  valorDesconto: number;

  @Column({ name: 'valor_minimo_corrida', type: 'decimal', precision: 10, scale: 2, default: 0 })
  valorMinimoCorrida: number;

  @Column({ name: 'limite_uso_total', nullable: true })
  limiteUsoTotal: number | null;

  @Column({ name: 'limite_uso_por_usuario', default: 1 })
  limiteUsoPorUsuario: number;

  @Column({ name: 'total_usado', default: 0 })
  totalUsado: number;

  @Column({ name: 'valido_de', type: 'timestamp', nullable: true })
  validoDe: Date | null;

  @Column({ name: 'valido_ate', type: 'timestamp', nullable: true })
  validoAte: Date | null;

  @Column({ name: 'cidade_id', nullable: true })
  cidadeId: string | null;

  @Column({ name: 'categoria_id', nullable: true })
  categoriaId: string | null;

  @Column({ type: 'enum', enum: CupomStatus, default: CupomStatus.ATIVO })
  status: CupomStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
