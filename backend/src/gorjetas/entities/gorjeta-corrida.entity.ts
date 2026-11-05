import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { decimalTransformer } from '../../common/utils/decimal.transformer';

// RN-067 — gorjeta do passageiro ao motorista, depois da corrida finalizada.
// 100% do valor vai para a carteira do motorista: sem comissão da franquia e
// sem nada para a Matriz (D1).
export enum GorjetaMetodo {
  CARTEIRA = 'CARTEIRA',
  // Pix e cartão entram pelo roteador de pagamentos (D2/D3) — pendentes da
  // interface de capacidades/captura da Etapa 2 (ver gorjetas.service.ts).
  PIX = 'PIX',
  CARTAO_CREDITO = 'CARTAO_CREDITO',
}

export enum GorjetaStatus {
  PENDENTE = 'PENDENTE',
  PAGA = 'PAGA',
  FALHOU = 'FALHOU',
  CANCELADA = 'CANCELADA',
}

@Entity('gorjetas_corrida')
export class GorjetaCorrida {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ name: 'passageiro_id' })
  passageiroId: string;

  @Column({ name: 'motorista_id' })
  motoristaId: string;

  @Column({ type: 'decimal', precision: 10, scale: 2, transformer: decimalTransformer })
  valor: number;

  @Column({ type: 'varchar', length: 20 })
  metodo: GorjetaMetodo;

  @Column({ type: 'varchar', length: 20, default: GorjetaStatus.PENDENTE })
  status: GorjetaStatus;

  @Column({ name: 'paga_at', type: 'timestamp', nullable: true })
  pagaAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
