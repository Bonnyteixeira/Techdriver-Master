// Arquitetura multi-gateway oficial: Tenant → Regras → Payment Router →
// Gateway (nunca Tenant → Gateway direto). Substitui o antigo gatewaysService/
// roteamentoFinanceiroService de plataforma-integracoes-mock.service.ts (que
// guardava tudo num blob JSON único em `settings`, sempre global/Matriz) por
// chamadas reais a backend/src/payment-providers — agora por tenant, cada
// franquia pode ter seus próprios gateways, reaproveitado tanto em Plataforma
// & Integrações (Matriz) quanto no wizard de cadastro de franquia.
import api from "./api";

export type AmbienteGateway = "Sandbox" | "Produção";
export type StatusGateway = "ATIVO" | "INATIVO" | "ERRO";
export const SERVICOS_GATEWAY = ["PIX", "Cartão", "Boleto", "Assinatura", "Parcelamento", "Split", "Link de Pagamento"] as const;
export type ServicoGateway = typeof SERVICOS_GATEWAY[number];

export interface CatalogoProvedor {
  code: string;
  nome: string;
  implementado: boolean;
}

export interface Gateway {
  id: string;
  tenantId: string | null;
  nome: string;
  fornecedor: string;
  ambiente: AmbienteGateway;
  publicKey: string | null;
  secretKey: string | null;
  accessToken: string | null;
  webhookSecret: string | null;
  urlCallback: string | null;
  descricao: string | null;
  servicos: string[];
  status: StatusGateway;
  ultimoTeste: string | null;
  criadoEm: string;
}

function mapGateway(raw: any): Gateway {
  return {
    id: raw.id, tenantId: raw.tenantId, nome: raw.nome, fornecedor: raw.fornecedor, ambiente: raw.ambiente,
    publicKey: raw.publicKey, secretKey: raw.secretKey, accessToken: raw.accessToken, webhookSecret: raw.webhookSecret,
    urlCallback: raw.urlCallback, descricao: raw.descricao, servicos: raw.servicos ?? [], status: raw.status,
    ultimoTeste: raw.ultimoTeste, criadoEm: raw.createdAt,
  };
}

export async function catalogoProvedores(): Promise<CatalogoProvedor[]> {
  const { data } = await api.get("/payment-providers/catalog");
  return data.data;
}

export const gatewaysService = {
  async list(tenantId?: string): Promise<Gateway[]> {
    const { data } = await api.get("/payment-providers/gateways", { params: { tenantId } });
    return (data.data as any[]).map(mapGateway);
  },
  async create(payload: Omit<Gateway, "id" | "tenantId" | "criadoEm" | "ultimoTeste" | "status">, tenantId?: string): Promise<Gateway> {
    const { data } = await api.post("/payment-providers/gateways", payload, { params: { tenantId } });
    return mapGateway(data.data);
  },
  async update(id: string, payload: Partial<Gateway>): Promise<Gateway> {
    const { data } = await api.patch(`/payment-providers/gateways/${id}`, payload);
    return mapGateway(data.data);
  },
  async testar(id: string): Promise<Gateway> {
    const { data } = await api.post(`/payment-providers/gateways/${id}/testar`);
    return mapGateway(data.data);
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/payment-providers/gateways/${id}`);
  },
};

export interface RoteamentoFinanceiro {
  cobrancaFranquias: string | null;
  assinaturasMotoristas: string | null;
  pix: string | null;
  cartaoCredito: string | null;
  parcelamento: string | null;
  boleto: string | null;
  diarias: string | null;
  pagamentosFuturos: string | null;
}

export const roteamentoFinanceiroService = {
  async get(tenantId?: string): Promise<RoteamentoFinanceiro> {
    const { data } = await api.get("/payment-providers/routing", { params: { tenantId } });
    return data.data;
  },
  async update(payload: Partial<RoteamentoFinanceiro>, tenantId?: string): Promise<RoteamentoFinanceiro> {
    const { data } = await api.put("/payment-providers/routing", payload, { params: { tenantId } });
    return data.data;
  },
};
