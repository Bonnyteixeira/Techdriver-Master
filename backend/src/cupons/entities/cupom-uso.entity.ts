import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

// Um registro por (cupom, corrida) — nunca por (cupom, passageiro), porque um
// mesmo passageiro pode ter direito a mais de um uso (Cupom.limiteUsoPorUsuario
// pode ser > 1). É esta tabela, e não só o contador agregado
// `Cupom.totalUsado`, que sustenta o enforcement de limiteUsoPorUsuario —
// ver CuponsService.registrarUsoAtomico.
@Entity('cupom_usos')
export class CupomUso {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'cupom_id' })
  cupomId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'valor_desconto', type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  valorDesconto: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
