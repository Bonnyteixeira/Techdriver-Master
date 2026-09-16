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

  // Wizard de autocadastro (app mobile) — categoria real escolhida pelo
  // motorista, do catálogo dinâmico por tenant (service_categories, ex.:
  // GO/PLUS/BLACK). `categoria` acima é o enum fixo legado, mantido só para
  // não quebrar telas admin existentes; esta FK é a fonte de verdade para
  // veículos cadastrados pelo wizard.
  @Column({ name: 'service_category_id', nullable: true })
  serviceCategoryId: string | null;

  // Missão Enterprise Gold (Serviços Personalizados, achado C —
  // Elegibilidade) — carroceria real do veículo, distinta de `categoria`
  // acima (que é FAIXA COMERCIAL: ECONOMICO/CONFORTO/PREMIUM/SUV/VAN/MOTO,
  // não carroceria). Sem isso, `compatibilidade.veiculosPermitidos`/
  // `veiculosBloqueados` (que usam vocabulário de carroceria — SEDAN/SUV/
  // MINIVAN/UTILITARIO/MOTO/COMPACTO) nunca conseguem diferenciar SEDAN de
  // COMPACTO dentro de ECONOMICO. Nullable de propósito: veículo sem
  // carroceria informada é um critério não verificável (nunca um bloqueio
  // silencioso) — ver custom-service-eligibility.ts.
  @Column({ type: 'varchar', length: 20, nullable: true })
  carroceria: 'SEDAN' | 'SUV' | 'MINIVAN' | 'UTILITARIO' | 'MOTO' | 'COMPACTO' | null;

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
