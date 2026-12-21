import api from "./api";

// Serviços Personalizados — modelo simples (2026-12). A franquia cria o
// serviço com PREÇO FIXO; o passageiro escolhe no app e o valor soma na
// corrida; o motorista ativa no cadastro ou em "Meus serviços" (o servidor
// avisa os motoristas quando um serviço passa a valer).

export type StatusServico = "ATIVO" | "INATIVO" | "ARQUIVADO";

export interface ServicoPersonalizado {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string;
  status: StatusServico;
  /** Preço fixo em reais somado à corrida. */
  valor: number;
  /** Motoristas que aceitaram oferecer (vínculo ativo). */
  motoristasAceitaram: number;
  /** Corridas finalizadas com o serviço nos últimos 30 dias. */
  corridas30d: number;
  /** Valor cobrado pelo serviço nos últimos 30 dias (R$). */
  receita30d: number;
  ultimoUso: string | null;
}

export interface ServicoForm {
  nome: string;
  descricao: string;
  icone: string;
  cor: string;
  valor: number;
  ativo: boolean;
}

interface ServicoApi {
  id: string;
  tenantId: string;
  nome: string;
  descricao: string | null;
  icone: string;
  cor: string;
  status: StatusServico;
  config?: { precificacao?: { valor?: number | string } } | null;
  motoristasAceitaram?: number;
  corridas30d?: number;
  receita30d?: number;
  ultimoUso?: string | null;
}

const mapear = (s: ServicoApi): ServicoPersonalizado => ({
  id: s.id,
  tenantId: s.tenantId,
  nome: s.nome,
  descricao: s.descricao ?? null,
  icone: s.icone,
  cor: s.cor,
  status: s.status,
  valor: Number(s.config?.precificacao?.valor ?? 0),
  motoristasAceitaram: s.motoristasAceitaram ?? 0,
  corridas30d: s.corridas30d ?? 0,
  receita30d: Number(s.receita30d ?? 0),
  ultimoUso: s.ultimoUso ?? null,
});

export function mensagemErro(error: unknown, padrao: string): string {
  const msg = (error as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) || padrao;
}

export const servicosService = {
  /** Serviços da franquia (arquivados ficam de fora — "excluir" arquiva). */
  async listar(tenantId?: string): Promise<ServicoPersonalizado[]> {
    const { data } = await api.get("/custom-services", { params: { tenantId } });
    return ((data.data ?? []) as ServicoApi[]).map(mapear).filter((s) => s.status !== "ARQUIVADO");
  },

  async criar(tenantId: string, f: ServicoForm): Promise<ServicoPersonalizado> {
    const { data } = await api.post(`/custom-services/${tenantId}`, {
      nome: f.nome.trim(),
      descricao: f.descricao.trim() || undefined,
      icone: f.icone,
      cor: f.cor,
      valor: f.valor,
      status: f.ativo ? "ATIVO" : "INATIVO",
    });
    return mapear(data.data);
  },

  async atualizar(id: string, f: ServicoForm): Promise<ServicoPersonalizado> {
    const { data } = await api.patch(`/custom-services/${id}`, {
      nome: f.nome.trim(),
      descricao: f.descricao.trim(),
      icone: f.icone,
      cor: f.cor,
      valor: f.valor,
      status: f.ativo ? "ATIVO" : "INATIVO",
    });
    return mapear(data.data);
  },

  async definirStatus(id: string, status: StatusServico): Promise<void> {
    await api.patch(`/custom-services/${id}/status`, { status });
  },
};

export const ICONES_SERVICO = ["Wifi", "PawPrint", "Snowflake", "BatteryCharging", "Luggage", "Baby", "ShoppingCart", "ShoppingBasket", "Accessibility", "Languages", "Briefcase", "Crown", "Bike", "MapPin", "Sparkles", "Gift"] as const;
export const CORES_SERVICO = ["#0055FF", "#8B5CF6", "#10B981", "#F59E0B", "#EF4444", "#EC4899", "#06B6D4", "#84CC16"] as const;

export const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

/* ─── Dashboard ──────────────────────────────────────────────────────────── */

export interface DashboardServicos {
  de: string;
  ate: string;
  granularidade: "dia" | "semana" | "mes";
  visao: "REDE" | "FRANQUIA";
  receita: number;
  receitaMotoristas: number;
  receitaFranquia: number;
  corridasComServico: number;
  servicosVendidos: number;
  ticketMedio: number;
  corridasFinalizadas: number;
  percentualCorridas: number;
  variacaoReceita: number | null;
  variacaoCorridas: number | null;
  motoristasAtivos: number;
  motoristasComServico: number;
  adesaoMotoristas: number;
  serie: Array<{ inicio: string; corridas: number; receita: number; porServico: Record<string, number> }>;
  porServico: Array<{ id: string; nome: string; icone: string; cor: string; status: string; franquia: string; valor: number; usos: number; receita: number; motoristas: number }>;
  porFranquia: Array<{
    posicao: number; id: string; nome: string; status: string; corridas: number; servicosVendidos: number; receita: number;
    ticketMedio: number; variacaoReceita: number | null; participacao: number; servicosAtivos: number; motoristasAtivos: number; adesaoMotoristas: number;
  }>;
}

export async function carregarDashboard(params: { tenantId?: string; de: string; ate: string }): Promise<DashboardServicos> {
  const { data } = await api.get("/custom-services/dashboard", { params });
  return data.data as DashboardServicos;
}
