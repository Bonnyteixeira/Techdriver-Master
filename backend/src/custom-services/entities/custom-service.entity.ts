import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum CustomServiceDisponibilidade {
  PASSAGEIRO = 'PASSAGEIRO',
  MOTORISTA = 'MOTORISTA',
  AMBOS = 'AMBOS',
}

export enum CustomServiceStatus {
  ATIVO = 'ATIVO',
  INATIVO = 'INATIVO',
  ARQUIVADO = 'ARQUIVADO',
}

// Serviço adicional de corrida configurável por franquia (Pet, Wi-Fi,
// Cadeirinha Infantil, Veículo Executivo etc.). Os campos consultados/
// filtrados (nome, categoria, status, disponibilidade) são colunas próprias;
// o resto (precificação, compatibilidade, distribuição financeira, regras
// operacionais, áreas geográficas — tudo desenhado para ser livremente
// configurável por tela, nunca consultado via SQL) fica em `config` (JSONB),
// mesmo padrão já usado em DriverBillingPlan.paymentConfig e
// Tenant.enabledModules.
//
// `utilizacao`/`receita` começam em 0 e só teriam dado real se Corrida
// passasse a registrar quais serviços personalizados foram usados em cada
// viagem — isso ainda não existe (fora do escopo desta migração), então os
// números aqui são reais (nunca inventados), só ainda não alimentados.
@Entity('custom_services')
export class CustomService {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ name: 'nome_interno', nullable: true })
  nomeInterno: string;

  @Column({ nullable: true })
  codigo: string;

  @Column({ type: 'text', nullable: true })
  descricao: string;

  @Column({ name: 'categoria_id', nullable: true })
  categoriaId: string | null;

  @Column({ default: 'Gift' })
  icone: string;

  @Column({ default: '#0055FF' })
  cor: string;

  @Column({ default: 0 })
  ordem: number;

  @Column({ type: 'enum', enum: CustomServiceDisponibilidade, default: CustomServiceDisponibilidade.AMBOS })
  disponibilidade: CustomServiceDisponibilidade;

  @Column({ type: 'enum', enum: CustomServiceStatus, default: CustomServiceStatus.ATIVO })
  status: CustomServiceStatus;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, unknown>;

  @Column({ default: 0 })
  utilizacao: number;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  receita: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
