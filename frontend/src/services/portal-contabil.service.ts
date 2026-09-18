// GATE 7.2 — camada de API do Portal Contábil (o escritório de contabilidade).
// Todo endpoint exige `tenantId` (a franquia selecionada no contexto). O backend
// NUNCA confia nesse id: valida a cadeia escritório→relação ATIVA→grant→permissão
// a cada request. Aqui é só transporte.
import api from "./api";

const base = "/accounting/portal";

export interface FranquiaPortal {
  tenantId: string;
  nome: string;
  cidade: string | null;
  estado: string | null;
  permissoes: Record<string, Record<string, boolean>>;
}

export interface DreLinha { conta: string; valor: number; grupo?: string; origem?: string }
export interface DrePortal {
  periodo: string; regime: string;
  receitaBruta: number; deducoes: number; impostos: number; estornos: number;
  receitaLiquida: number; custos: number; despesas: number;
  resultadoOperacional: number; ebitda: number; margemOperacional: number;
  linhas: DreLinha[];
}

export interface SolicitacaoPortal {
  id: string; assunto: string; descricao: string; periodo: string | null;
  prioridade: string; status: string; criadoEm: string;
  historico: Array<{ em: string; autorTipo: string; texto: string; statusApos: string }>;
}

export interface PacotePortal {
  id: string; periodo: string; regime: string; versao: number;
  conteudoHash: string; status: string; criadoEm: string;
  conteudo?: Record<string, unknown>; integro?: boolean;
}

export interface ExportacaoPortal {
  id: string; modulo: string; formato: string; status: string;
  linhas: number | null; conteudoHash: string | null; criadoEm: string;
}

const unwrap = <T,>(p: Promise<{ data: unknown }>): Promise<T> =>
  p.then((r) => {
    const b = r.data as { data?: T } & Record<string, unknown>;
    return (b.data ?? b) as T;
  });

export const portalContabilService = {
  minhasFranquias: (q?: string) =>
    unwrap<FranquiaPortal[]>(api.get(`${base}/franquias`, { params: { q, limit: 200 } })),

  periodos: (tenantId: string) =>
    unwrap<Array<{ ano: number; mes: number; status: string; fechado_em: string | null }>>(
      api.get(`${base}/periodos`, { params: { tenantId } })),

  dre: (tenantId: string, ano: number, mes: number, regime = "competencia") =>
    unwrap<DrePortal>(api.get(`${base}/controladoria/dre`, { params: { tenantId, ano, mes, regime } })),
  fluxoCaixa: (tenantId: string, ano: number, mes: number) =>
    unwrap<Record<string, number>>(api.get(`${base}/controladoria/fluxo-caixa`, { params: { tenantId, ano, mes } })),
  indicadores: (tenantId: string, ano: number, mes: number, regime = "competencia") =>
    unwrap<Record<string, unknown>>(api.get(`${base}/controladoria/indicadores`, { params: { tenantId, ano, mes, regime } })),
  reconciliacao: (tenantId: string, ano: number, mes: number) =>
    unwrap<{ diferenca: number; ok: boolean; oficial: number; portal: number }>(
      api.get(`${base}/controladoria/reconciliacao`, { params: { tenantId, ano, mes } })),

  documentos: (tenantId: string) =>
    unwrap<Array<{ id: string; nome: string; categoria: string; tipoArquivo: string; tamanhoBytes: number; status: string; criadoEm: string }>>(
      api.get(`${base}/documentos`, { params: { tenantId, limit: 500 } })),
  baixarDocumento: (tenantId: string, id: string) =>
    unwrap<{ nome: string; tipoArquivo: string; arquivo: string }>(
      api.get(`${base}/documentos/${id}/download`, { params: { tenantId } })),

  solicitacoes: (tenantId: string, status?: string) =>
    unwrap<SolicitacaoPortal[]>(api.get(`${base}/solicitacoes`, { params: { tenantId, status, limit: 200 } })),
  criarSolicitacao: (tenantId: string, body: { assunto: string; descricao: string; periodo?: string; prioridade?: string }) =>
    unwrap<SolicitacaoPortal>(api.post(`${base}/solicitacoes`, body, { params: { tenantId } })),
  comentarSolicitacao: (tenantId: string, id: string, body: { texto: string; concluir?: boolean }) =>
    unwrap<SolicitacaoPortal>(api.post(`${base}/solicitacoes/${id}/comentar`, body, { params: { tenantId } })),
  cancelarSolicitacao: (tenantId: string, id: string) =>
    unwrap<SolicitacaoPortal>(api.post(`${base}/solicitacoes/${id}/cancelar`, {}, { params: { tenantId } })),

  pacotes: (tenantId: string, periodo?: string) =>
    unwrap<PacotePortal[]>(api.get(`${base}/pacotes`, { params: { tenantId, periodo } })),
  obterPacote: (tenantId: string, id: string) =>
    unwrap<PacotePortal>(api.get(`${base}/pacotes/${id}`, { params: { tenantId } })),
  gerarPacote: (tenantId: string, ano: number, mes: number, regime = "competencia") =>
    unwrap<PacotePortal & { jaExistente?: boolean }>(api.post(`${base}/pacotes`, { ano, mes, regime }, { params: { tenantId } })),

  exportacoes: (tenantId: string) =>
    unwrap<ExportacaoPortal[]>(api.get(`${base}/exportacoes`, { params: { tenantId } })),
  criarExportacao: (tenantId: string, body: { modulo: string; formato?: string; filtros?: Record<string, unknown> }) =>
    unwrap<ExportacaoPortal>(api.post(`${base}/exportacoes`, body, { params: { tenantId } })),
  baixarExportacao: (tenantId: string, id: string) =>
    unwrap<{ modulo: string; formato: string; arquivo: string; conteudoHash: string }>(
      api.get(`${base}/exportacoes/${id}/download`, { params: { tenantId } })),

  auditoria: (tenantId: string) =>
    unwrap<Array<{ id: string; action: string; resource_id: string; created_at: string; metadata: Record<string, unknown> }>>(
      api.get(`${base}/auditoria`, { params: { tenantId, limit: 200 } })),

  // aceite de convite (o CONTADOR chega aqui por um link com ?token=)
  previewConvite: (token: string) =>
    unwrap<{ id: string; franquia: string | null; cidade: string | null; cnpj: string; permissoes: unknown; expiraEm: string }>(
      api.get(`${base}/convites/${token}`)),
  aceitarConvite: (token: string, dados?: { razaoSocial?: string; nomeFantasia?: string; nome?: string }) =>
    unwrap<{ tenantId: string; firmId: string }>(api.post(`${base}/convites/aceitar`, { token, ...dados })),
};
