import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum TipoOcorrencia {
  RECLAMACAO = 'RECLAMACAO',
  COBRANCA_INDEVIDA = 'COBRANCA_INDEVIDA',
  ROTA_DIVERGENTE = 'ROTA_DIVERGENTE',
  COMPORTAMENTO_INADEQUADO = 'COMPORTAMENTO_INADEQUADO',
  OBJETO_PERDIDO = 'OBJETO_PERDIDO',
  PROBLEMA_OPERACIONAL = 'PROBLEMA_OPERACIONAL',
}

export enum StatusOcorrencia {
  ABERTA = 'ABERTA',
  EM_ANALISE = 'EM_ANALISE',
  RESOLVIDA = 'RESOLVIDA',
  ENCERRADA = 'ENCERRADA',
}

// Disputa/ocorrência sobre uma corrida real — motorista/passageiro não são
// denormalizados aqui (a Corrida já tem os dois), resolvidos por lookup.
@Entity('ocorrencias')
export class Ocorrencia {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'corrida_id' })
  corridaId: string;

  @Column({ type: 'enum', enum: TipoOcorrencia })
  tipo: TipoOcorrencia;

  @Column({ type: 'text' })
  descricao: string;

  @Column({ type: 'jsonb', nullable: true })
  anexos: string[] | null;

  @Column({ type: 'enum', enum: StatusOcorrencia, default: StatusOcorrencia.ABERTA })
  status: StatusOcorrencia;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
