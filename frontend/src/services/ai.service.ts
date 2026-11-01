// IA & Análise — real (backend/src/ai). getInsights() agrega direto do banco
// (corridas/motoristas) e gera recomendações por regra de negócio determinística
// (taxa de cancelamento, % de motoristas ativos, avaliação média) — não é uma
// LLM/chat, é a "IA operacional" descrita no PRD: ferramenta analítica sobre dados
// reais da própria plataforma, sempre auditável (RN-IA-001/002, ver GET /ai/logs).
import api from "./api";

export interface AiInsights {
  corridas: {
    total: number;
    receitaTotal: number;
    ticketMedio: number;
    taxaCancelamento: number;
  };
  motoristas: {
    total: number;
    ativos: number;
    /** null = nenhuma avaliação ainda (franquia nova). */
    avaliacaoMedia: number | null;
  };
  ia: {
    analisesFraude: number;
    analisesPrecificacao: number;
  };
  insights: string[];
  generatedAt: string;
}

export async function getAiInsights(tenantId?: string): Promise<AiInsights> {
  const { data } = await api.get("/ai/insights", { params: tenantId ? { tenantId } : undefined });
  return data.data;
}
