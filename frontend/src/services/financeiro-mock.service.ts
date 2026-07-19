// Dados auxiliares do módulo Financeiro que ainda não têm suporte no backend.
// Receitas, Assinaturas (planos/vínculos), Comissões, Royalties, Repasses e
// Extrato são 100% reais (payments, wallets, billing-plans, franchisees).
// O que falta:
//  - Diárias: o modelo de cobrança DAILY_FEE existe (DriverBillingPlan), mas não
//    há uma entidade que registre cada pagamento de diária individualmente —
//    por isso é gerado de forma determinística (mesmo motorista = mesmo
//    histórico, sem dado aleatório a cada render).
//  - Forma de pagamento/parcelas de uma assinatura: DriverSubscription não tem
//    esses campos — também determinístico, derivado do id da assinatura.
//  - Configurações do módulo: sem endpoint próprio — localStorage, mesmo
//    padrão já usado em Motoristas/Passageiros/Veículos/Corridas.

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

function hashSeed(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return h;
}

/** Histórico determinístico de diárias dos últimos `dias` dias para cada motorista informado. */
export function gerarDiarias(
  motoristas: { id: string; name: string; tenantId: string }[],
  valorDiaria = 25,
  dias = 14
): DiariaPagamento[] {
  const hoje = new Date();
  const registros: DiariaPagamento[] = [];
  for (const m of motoristas) {
    const seed = hashSeed(m.id);
    for (let i = 0; i < dias; i++) {
      // nem todo motorista paga diária todos os dias (~78% de cobertura, determinístico)
      const diaSeed = (seed + i * 131) % 100;
      if (diaSeed < 22) continue;
      const data = new Date(hoje); data.setDate(hoje.getDate() - i);
      const pendente = i === 0 && diaSeed % 5 === 0;
      registros.push({
        id: `diaria-${m.id}-${i}`,
        motoristaId: m.id,
        motoristaNome: m.name,
        tenantId: m.tenantId,
        data: data.toISOString(),
        valor: valorDiaria,
        status: pendente ? "PENDENTE" : "PAGA",
      });
    }
  }
  return registros.sort((a, b) => new Date(b.data).getTime() - new Date(a.data).getTime());
}

export type FormaPagamentoAssinatura = "A_VISTA" | "DEBITO" | "CREDITO" | "PARCELADO";

export function detalhePagamentoAssinatura(subscriptionId: string): { forma: FormaPagamentoAssinatura; parcelas: 1 | 2 | 3 | 4 } {
  const seed = hashSeed(subscriptionId);
  const formas: FormaPagamentoAssinatura[] = ["A_VISTA", "DEBITO", "CREDITO", "PARCELADO"];
  const forma = formas[seed % formas.length];
  const parcelas = (forma === "PARCELADO" ? (1 + (seed % 4)) : 1) as 1 | 2 | 3 | 4;
  return { forma, parcelas };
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
