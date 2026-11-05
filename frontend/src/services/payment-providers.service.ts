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
  // Só a Efí exige — certificado mTLS (.p12 em base64) e a chave Pix da conta.
  certificado?: string | null;
  chavePix?: string | null;
  // P0-07 / CAP-14 — validade (min) do Pix gerado por este gateway; null = padrão do servidor (15).
  pixExpiracaoMinutos?: number | null;
  // MEN-08 — tarifa do boleto (R$) repassada à parcela da mensalidade; null = sem custo.
  custoBoleto?: number | null;
}

function mapGateway(raw: any): Gateway {
  return {
    id: raw.id, tenantId: raw.tenantId, nome: raw.nome, fornecedor: raw.fornecedor, ambiente: raw.ambiente,
    publicKey: raw.publicKey, secretKey: raw.secretKey, accessToken: raw.accessToken, webhookSecret: raw.webhookSecret,
    urlCallback: raw.urlCallback, descricao: raw.descricao, servicos: raw.servicos ?? [], status: raw.status,
    ultimoTeste: raw.ultimoTeste, criadoEm: raw.createdAt,
    certificado: raw.certificado ?? null, chavePix: raw.chavePix ?? null,
    pixExpiracaoMinutos: raw.pixExpiracaoMinutos ?? null,
    custoBoleto: raw.custoBoleto != null ? Number(raw.custoBoleto) : null,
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
  async testar(id: string): Promise<{ gateway: Gateway; teste: { valid: boolean; message: string } }> {
    const { data } = await api.post(`/payment-providers/gateways/${id}/testar`);
    return {
      gateway: mapGateway(data.data),
      teste: data.teste ?? { valid: data.data?.status === "ATIVO", message: "" },
    };
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/payment-providers/gateways/${id}`);
  },
};

// Payment Routing Engine (Fase 1 — diretriz oficial): nunca decide o gateway
// só pelo método de pagamento — o mesmo PIX pode apontar pra gateways
// diferentes conforme o contexto (corrida, royalty, assinatura...). Uma
// regra é (tenant, contexto, método) → até 4 gateways em cadeia de
// prioridade (failover automático se o 1º falhar).
export type ContextoNegocio = "CORRIDA" | "SERVICO" | "ASSINATURA" | "ROYALTY" | "MENSALIDADE" | "OUTROS";
export type MetodoPagamento = "PIX" | "BOLETO" | "CARTAO_CREDITO" | "CARTAO_DEBITO" | "TRANSFERENCIA";

export const CONTEXTOS_NEGOCIO: { value: ContextoNegocio; label: string }[] = [
  { value: "CORRIDA", label: "Corrida" },
  { value: "SERVICO", label: "Serviço" },
  { value: "ASSINATURA", label: "Assinatura" },
  { value: "ROYALTY", label: "Royalty" },
  { value: "MENSALIDADE", label: "Mensalidade" },
  { value: "OUTROS", label: "Outros" },
];

export const METODOS_PAGAMENTO: { value: MetodoPagamento; label: string }[] = [
  { value: "PIX", label: "PIX" },
  { value: "BOLETO", label: "Boleto" },
  { value: "CARTAO_CREDITO", label: "Cartão de Crédito" },
  { value: "CARTAO_DEBITO", label: "Cartão de Débito" },
  { value: "TRANSFERENCIA", label: "Transferência" },
];

// CAP-13 / MEN-09 — espelho de METODOS_POR_CONTEXTO do backend
// (payment-router.service.ts): corrida só cartão e Pix (boleto nunca na
// corrida, D3); mensalidade do motorista boleto e Pix. Contexto ausente =
// sem restrição. O servidor recusa o que estiver fora daqui.
export const METODOS_POR_CONTEXTO: Partial<Record<ContextoNegocio, MetodoPagamento[]>> = {
  CORRIDA: ["CARTAO_CREDITO", "CARTAO_DEBITO", "PIX"],
  MENSALIDADE: ["BOLETO", "PIX"],
};

export function metodosDoContexto(contexto: ContextoNegocio): { value: MetodoPagamento; label: string }[] {
  const permitidos = METODOS_POR_CONTEXTO[contexto];
  return permitidos ? METODOS_PAGAMENTO.filter((m) => permitidos.includes(m.value)) : METODOS_PAGAMENTO;
}

export interface RegraRoteamento {
  id: string;
  tenantId: string | null;
  contexto: ContextoNegocio;
  metodoPagamento: MetodoPagamento;
  gatewayPrioridade1: string | null;
  gatewayPrioridade2: string | null;
  gatewayPrioridade3: string | null;
  gatewayPrioridade4: string | null;
  ativo: boolean;
}

export interface UpsertRegraRoteamento {
  contexto: ContextoNegocio;
  metodoPagamento: MetodoPagamento;
  gatewayPrioridade1?: string | null;
  gatewayPrioridade2?: string | null;
  gatewayPrioridade3?: string | null;
  gatewayPrioridade4?: string | null;
  ativo?: boolean;
}

export const roteamentoFinanceiroService = {
  async list(tenantId?: string): Promise<RegraRoteamento[]> {
    const { data } = await api.get("/payment-providers/routing", { params: { tenantId } });
    return data.data;
  },
  async upsert(payload: UpsertRegraRoteamento, tenantId?: string): Promise<RegraRoteamento> {
    const { data } = await api.post("/payment-providers/routing", payload, { params: { tenantId } });
    return data.data;
  },
  async remove(id: string): Promise<void> {
    await api.delete(`/payment-providers/routing/${id}`);
  },
};
