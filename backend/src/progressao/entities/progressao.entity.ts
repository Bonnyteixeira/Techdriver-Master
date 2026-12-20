import { Column, CreateDateColumn, Entity, PrimaryColumn, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import {
  CriteriosDesempenho, MetricasMotorista, OrigemCategoriaMotorista, PoliticaFranquia, RequisitosVeiculo,
  StatusCategoriaMotorista, TipoEventoProgressao,
} from '../progressao.tipos';

/** Política de progressão: tenant_id NULL = padrão da Matriz; senão, personalização da franquia. */
@Entity('progressao_politicas')
export class ProgressaoPolitica {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ type: 'jsonb', default: () => "'{}'" }) config: PoliticaFranquia;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true }) updatedBy: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

/** Requisitos de acesso de uma categoria de corrida (1:1 com service_categories). */
@Entity('categoria_requisitos')
export class CategoriaRequisito {
  @PrimaryColumn({ name: 'categoria_id', type: 'uuid' }) categoriaId: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  /** Categoria inicial: todo motorista aprovado entra nela. */
  @Column({ default: false }) entrada: boolean;
  /** Perfil de requisitos da política (ENTRADA/CONFORTO/PREMIUM/…). */
  @Column({ name: 'perfil_id', type: 'varchar', length: 30, nullable: true }) perfilId: string | null;
  /** Critérios próprios (substituem o perfil). */
  @Column({ type: 'jsonb', nullable: true }) personalizado: CriteriosDesempenho | null;
  @Column({ type: 'jsonb', nullable: true }) veiculo: RequisitosVeiculo | null;
  /** Ordem na escada de categorias (menor = mais básica). */
  @Column({ type: 'int', default: 0 }) ordem: number;
  @Column({ name: 'updated_by', type: 'uuid', nullable: true }) updatedBy: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

/** Categoria liberada para um motorista (fonte do despacho quando a progressão está ligada). */
@Entity('motorista_categorias')
export class MotoristaCategoria {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;
  @Column({ name: 'categoria_id', type: 'uuid' }) categoriaId: string;
  @Column({ type: 'varchar', length: 12 }) status: StatusCategoriaMotorista;
  @Column({ type: 'varchar', length: 12 }) origem: OrigemCategoriaMotorista;
  /** Concessão manual fixada pela franquia: o motor não rebaixa. */
  @Column({ default: false }) fixada: boolean;
  /** Preferência do motorista: receber ou não corridas desta categoria. */
  @Column({ default: true }) recebendo: boolean;
  @Column({ name: 'aviso_em', type: 'timestamptz', nullable: true }) avisoEm: Date | null;
  @Column({ name: 'aviso_motivo', type: 'text', nullable: true }) avisoMotivo: string | null;
  @Column({ name: 'concedida_em', type: 'timestamptz', default: () => 'now()' }) concedidaEm: Date;
  @Column({ name: 'removida_em', type: 'timestamptz', nullable: true }) removidaEm: Date | null;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt: Date;
}

/** Snapshot por motorista: métricas da última avaliação + nível de fidelidade. */
@Entity('motorista_progresso')
export class MotoristaProgresso {
  @PrimaryColumn({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ type: 'jsonb' }) metricas: MetricasMotorista;
  @Column({ name: 'nivel_codigo', type: 'varchar', length: 30, nullable: true }) nivelCodigo: string | null;
  @Column({ name: 'nivel_garantido_ate', type: 'date', nullable: true }) nivelGarantidoAte: string | null;
  @Column({ name: 'ciclo_inicio', type: 'date', nullable: true }) cicloInicio: string | null;
  @Column({ name: 'ciclo_fim', type: 'date', nullable: true }) cicloFim: string | null;
  @Column({ name: 'beneficios_ativos', default: false }) beneficiosAtivos: boolean;
  @Column({ name: 'beneficios_motivo', type: 'text', nullable: true }) beneficiosMotivo: string | null;
  @Column({ name: 'calculado_em', type: 'timestamptz' }) calculadoEm: Date;
}

/** Linha do tempo da progressão (app do motorista + painel). */
@Entity('progressao_eventos')
export class ProgressaoEvento {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', type: 'uuid' }) tenantId: string;
  @Column({ name: 'motorista_id', type: 'uuid' }) motoristaId: string;
  @Column({ type: 'varchar', length: 20 }) tipo: TipoEventoProgressao;
  @Column({ name: 'categoria_id', type: 'uuid', nullable: true }) categoriaId: string | null;
  @Column({ type: 'varchar', length: 30, nullable: true }) nivel: string | null;
  @Column({ type: 'text' }) descricao: string;
  @Column({ type: 'jsonb', nullable: true }) detalhe: Record<string, unknown> | null;
  @Column({ name: 'criado_por', type: 'uuid', nullable: true }) criadoPor: string | null;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt: Date;
}

/** Checkpoints do motor (última varredura incremental / completa). */
@Entity('progressao_estado')
export class ProgressaoEstado {
  @PrimaryColumn({ type: 'varchar', length: 60 }) chave: string;
  @Column({ type: 'timestamptz' }) valor: Date;
}
