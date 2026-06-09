import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn } from 'typeorm';

export enum VeiculoStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  EM_MANUTENCAO = 'EM_MANUTENCAO',
  BLOQUEADO = 'BLOQUEADO',
}

export enum VeiculoCategoria {
  ECONOMICO = 'ECONOMICO',
  CONFORTO = 'CONFORTO',
  PREMIUM = 'PREMIUM',
  SUV = 'SUV',
  VAN = 'VAN',
  MOTO = 'MOTO',
}

@Entity('veiculos')
export class Veiculo {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'motorista_id', nullable: true })
  motoristaId: string;

  @Column()
  placa: string;

  @Column()
  marca: string;

  @Column()
  modelo: string;

  @Column()
  ano: number;

  @Column()
  cor: string;

  @Column({ nullable: true })
  renavam: string;

  @Column({ nullable: true })
  chassi: string;

  @Column({ type: 'enum', enum: VeiculoCategoria, default: VeiculoCategoria.ECONOMICO })
  categoria: VeiculoCategoria;

  @Column({ type: 'enum', enum: VeiculoStatus, default: VeiculoStatus.ATIVO })
  status: VeiculoStatus;

  @Column({ name: 'foto_url', nullable: true })
  fotoUrl: string;

  @Column({ name: 'crlv_url', nullable: true })
  crlvUrl: string;

  @Column({ name: 'vistoria_url', nullable: true })
  vistoriaUrl: string;

  @Column({ name: 'vistoria_expiry', type: 'date', nullable: true })
  vistoriaExpiry: Date;

  @Column({ name: 'seguro_expiry', type: 'date', nullable: true })
  seguroExpiry: Date;

  @Column({ name: 'block_reason', nullable: true })
  blockReason: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date;
}
