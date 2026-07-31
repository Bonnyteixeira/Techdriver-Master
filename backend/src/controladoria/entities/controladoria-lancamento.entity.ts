import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum TipoLancamentoControladoria {
  RECEITA = 'RECEITA',
  DESPESA = 'DESPESA',
}

export enum StatusDespesaControladoria {
  PAGO = 'PAGO',
  PENDENTE = 'PENDENTE',
  VENCIDO = 'VENCIDO',
  CANCELADO = 'CANCELADO',
}

export enum FormaPagamentoDespesaControladoria {
  PIX = 'PIX',
  BOLETO = 'BOLETO',
  CARTAO = 'CARTAO',
  TRANSFERENCIA = 'TRANSFERENCIA',
  DINHEIRO = 'DINHEIRO',
}

export enum PeriodicidadeDespesaControladoria {
  MENSAL = 'MENSAL',
  SEMANAL = 'SEMANAL',
  ANUAL = 'ANUAL',
}

// P8 (hardening) — módulo Controladoria: "Receitas Manuais" e "Despesas" eram
// dois CRUDs quase idênticos, ambos em localStorage (achado da auditoria).
// Modelados numa única tabela com discriminador `tipo` — campos exclusivos de
// despesa (fornecedor/formaPagamento/documentoFiscal/vencimento/status/
// anexo/recorrência) ficam nullable e simplesmente não são usados quando
// tipo=RECEITA, evitando duas tabelas quase gêmeas.
@Entity('controladoria_lancamentos')
export class ControladoriaLancamento {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'enum', enum: TipoLancamentoControladoria })
  tipo: TipoLancamentoControladoria;

  @Column()
  descricao: string;

  @Column()
  categoria: string;

  @Column({ name: 'centro_custo_id', nullable: true })
  centroCustoId: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2 })
  valor: number;

  // Data de referência do lançamento — data da receita, ou vencimento/competência da despesa.
  @Column({ type: 'date' })
  data: string;

  @Column({ type: 'text', nullable: true })
  observacao: string | null;

  // ─── Campos exclusivos de despesa (tipo=DESPESA) ───────────────────────
  @Column({ nullable: true })
  fornecedor: string | null;

  @Column({ name: 'forma_pagamento', type: 'enum', enum: FormaPagamentoDespesaControladoria, nullable: true })
  formaPagamento: FormaPagamentoDespesaControladoria | null;

  @Column({ name: 'documento_fiscal', nullable: true })
  documentoFiscal: string | null;

  @Column({ type: 'date', nullable: true })
  competencia: string | null;

  @Column({ type: 'date', nullable: true })
  vencimento: string | null;

  @Column({ name: 'data_pagamento', type: 'date', nullable: true })
  dataPagamento: string | null;

  @Column({ type: 'enum', enum: StatusDespesaControladoria, nullable: true })
  status: StatusDespesaControladoria | null;

  @Column({ name: 'anexo_base64', type: 'text', nullable: true })
  anexoBase64: string | null;

  @Column({ name: 'anexo_nome', nullable: true })
  anexoNome: string | null;

  @Column({ default: false })
  recorrente: boolean;

  @Column({ type: 'enum', enum: PeriodicidadeDespesaControladoria, nullable: true })
  periodicidade: PeriodicidadeDespesaControladoria | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
