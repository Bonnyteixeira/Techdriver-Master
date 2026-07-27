import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum StatusCupomVinculado {
  DISPONIVEL = 'DISPONIVEL',
  UTILIZADO = 'UTILIZADO',
  EXPIRADO = 'EXPIRADO',
}

// Cupom concedido manualmente a um passageiro específico (Tela "Cupons
// Vinculados") — distinto de `Cupom` (código genérico, qualquer passageiro
// pode usar via CuponsService.validar()). Sem denormalizar código/tipo/valor
// do cupom (resolvido por lookup em memória contra CuponsService, mesmo
// padrão de Corporate/Dispatch). Transição pra UTILIZADO ainda não é
// automática — não existe hoje vínculo entre pagamento/corrida e um cupom
// vinculado específico; a tela nunca ofereceu essa ação manualmente também
// no protótipo local que ela substitui, então nenhum comportamento foi perdido.
@Entity('cupons_vinculados')
export class CupomVinculado {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'cupom_id' })
  cupomId: string;

  @Column({ type: 'enum', enum: StatusCupomVinculado, default: StatusCupomVinculado.DISPONIVEL })
  status: StatusCupomVinculado;

  @Column({ name: 'data_utilizacao', type: 'timestamp', nullable: true })
  dataUtilizacao: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
