import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

// Regra de despacho por categoria de serviço — uma linha por (tenantId, categoriaId).
// Sem FK pra service_categories nem categoriaNome denormalizado: o nome é resolvido por
// lookup em memória no service (mesmo padrão do Corporativo — Map id→nome, não
// join/coluna própria), já que a categoria pode ser removida depois da regra existir.
@Entity('dispatch_category_rules')
export class DispatchCategoryRule {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;
  @Column({ name: 'categoria_id', type: 'uuid' }) categoriaId: string;

  @Column() metodo: string;
  @Column({ name: 'tempo_aceite_seg', type: 'int', default: 15 }) tempoAceiteSeg: number;
  @Column({ name: 'raio_inicial_km', type: 'decimal', precision: 6, scale: 2, default: 3 }) raioInicialKm: number;
  @Column({ name: 'raio_maximo_km', type: 'decimal', precision: 6, scale: 2, default: 10 }) raioMaximoKm: number;
  @Column({ name: 'expansao_automatica', default: true }) expansaoAutomatica: boolean;
  @Column({ default: true }) ativo: boolean;
}
