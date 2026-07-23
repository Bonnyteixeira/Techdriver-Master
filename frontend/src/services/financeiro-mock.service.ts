// Diárias e forma de pagamento de assinatura agora são reais (ver
// billing-plans.service.ts — DriverDailyPayment/DriverSubscription no backend).
// O que resta aqui é só a configuração do módulo Financeiro, que segue o mesmo
// padrão já usado em Motoristas/Passageiros/Veículos/Corridas: sem endpoint
// próprio, persistida em localStorage.

// Mantido só pelo tipo — controladoria-mock.service.ts ainda usa esse shape
// para montar as receitas/despesas automáticas a partir de DiariaPagamento
// real (billing-plans.service.ts), mapeado em modules/controladoria/hooks.ts.
export type StatusDiaria = "PAGA" | "PENDENTE";

export interface DiariaPagamento {
  id: string;
  motoristaId: string;
  motoristaNome: string;
  tenantId: string;
  data: string;
  valor: number;
  status: StatusDiaria;
}

export interface ConfiguracoesFinanceiro {
  parcelamentoMaximoAssinatura: 1 | 2 | 3 | 4;
  controleJurosAssinatura: boolean;
  pixObrigatorioDiarias: boolean;
  liberacaoAutomaticaDiarias: boolean;
  royaltiesControleAutomatico: boolean;
  royaltiesFechamentoMensal: boolean;
  exportacaoPdf: boolean;
  exportacaoExcel: boolean;
  exportacaoCsv: boolean;
}

const DEFAULT_CONFIG: ConfiguracoesFinanceiro = {
  parcelamentoMaximoAssinatura: 4,
  controleJurosAssinatura: false,
  pixObrigatorioDiarias: true,
  liberacaoAutomaticaDiarias: true,
  royaltiesControleAutomatico: true,
  royaltiesFechamentoMensal: true,
  exportacaoPdf: true,
  exportacaoExcel: true,
  exportacaoCsv: true,
};

const CONFIG_KEY = "techdriver-financeiro-configuracoes";
const delay = () => new Promise((resolve) => setTimeout(resolve, 100));

export const configuracoesFinanceiroService = {
  async get(): Promise<ConfiguracoesFinanceiro> {
    await delay();
    const raw = localStorage.getItem(CONFIG_KEY);
    if (!raw) {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(DEFAULT_CONFIG));
      return DEFAULT_CONFIG;
    }
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesFinanceiro;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesFinanceiro>): Promise<ConfiguracoesFinanceiro> {
    await delay();
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    localStorage.setItem(CONFIG_KEY, JSON.stringify(atualizado));
    return atualizado;
  },
};
