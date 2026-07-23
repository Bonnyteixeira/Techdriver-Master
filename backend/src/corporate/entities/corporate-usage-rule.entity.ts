import { Entity, Column, PrimaryColumn } from 'typeorm';

export interface CorporatePermissoesUtilizacao {
  urbanas: boolean;
  intermunicipais: boolean;
  aeroporto: boolean;
  executivo: boolean;
  black: boolean;
  personalizados: boolean;
}

export interface CorporateRestricoesUtilizacao {
  horarioInicio: string;
  horarioFim: string;
  diasSemana: number[];
  limiteFinanceiroMensal: number;
}

export const PERMISSOES_PADRAO: CorporatePermissoesUtilizacao = {
  urbanas: true, intermunicipais: false, aeroporto: true, executivo: false, black: false, personalizados: false,
};
export const RESTRICOES_PADRAO: CorporateRestricoesUtilizacao = {
  horarioInicio: '06:00', horarioFim: '22:00', diasSemana: [1, 2, 3, 4, 5], limiteFinanceiroMensal: 5000,
};

// Uma linha por empresa (PK = empresa_id) — regras de uso da mobilidade corporativa.
@Entity('corporate_usage_rules')
export class CorporateUsageRule {
  @PrimaryColumn({ name: 'empresa_id' })
  empresaId: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'jsonb' })
  permissoes: CorporatePermissoesUtilizacao;

  @Column({ type: 'jsonb' })
  restricoes: CorporateRestricoesUtilizacao;
}
