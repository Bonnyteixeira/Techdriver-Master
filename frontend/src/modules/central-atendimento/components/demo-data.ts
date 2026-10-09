// ─────────────────────────────────────────────────────────────────────────────
// DADOS DE DEMONSTRAÇÃO — somente para visualização/aprovação do layout.
//
// Com `DEMO_ATIVO = true` as subpáginas da Central de Atendimento exibem estes
// dados no lugar da API e bloqueiam as ações que gravariam no backend (os ids
// aqui não existem no banco). Cada tela mostra o selo "Dados de demonstração".
//
// Depois de aprovar o visual: trocar para `false` (ou apagar este arquivo e as
// referências a ele) — nenhuma outra parte do sistema consome estes dados.
// ─────────────────────────────────────────────────────────────────────────────
import type { Atendimento, ClienteFrequente, DashboardCentral, PeriodoDashboard, CanalAtendimento } from "../../../services/central-atendimento.service";
import type { CorridaAgendada, StatusAgendamento } from "../../../services/corridas-mock.service";
import type { CorridaStatus } from "../../../services/corridas.service";

export const DEMO_ATIVO = true;

/** Gerador pseudoaleatório determinístico — o visual fica estável entre recarregamentos. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const pick = <T,>(r: () => number, arr: readonly T[]): T => arr[Math.floor(r() * arr.length)];
const uid = (prefix: string, i: number) => `${prefix}${i.toString(16).padStart(4, "0")}-demo-0000-0000-${(i * 7919).toString(16).padStart(12, "0")}`;

const NOMES = [
  "Mariana Costa", "Ricardo Almeida", "Juliana Ferreira", "Carlos Eduardo Lima", "Fernanda Rocha", "Paulo Henrique Souza",
  "Beatriz Martins", "Lucas Oliveira", "Aline Barbosa", "Gustavo Ribeiro", "Patrícia Gomes", "Rafael Teixeira",
  "Camila Duarte", "Thiago Moreira", "Vanessa Cardoso", "André Nogueira", "Larissa Pinto", "Eduardo Campos",
  "Sônia Mendes", "Roberto Vieira", "Tatiane Freitas", "Marcelo Araújo",
];
const MOTORISTAS = ["José Antônio", "Valdir Santos", "Cristiano Melo", "Adriana Lopes", "Fábio Nunes", "Rogério Dias", "Elaine Prado", "Márcio Batista"];
const OPERADORES = ["Ana Paula", "Bruno Silva", "Cláudia Reis"];
export const DEMO_CATEGORIAS = ["Econômico", "Conforto", "Executivo", "Mulher Motorista", "Pet"] as const;
const ENDERECOS = [
  "Av. Paulista, 1578 - Bela Vista", "Rua Augusta, 2200 - Jardins", "Shopping Ibirapuera - Moema", "Aeroporto de Congonhas - Campo Belo",
  "Rua Oscar Freire, 900 - Pinheiros", "Terminal Rodoviário Tietê - Santana", "Hospital Sírio-Libanês - Bela Vista",
  "Av. Brigadeiro Faria Lima, 3477 - Itaim Bibi", "Estação da Luz - Luz", "Parque Villa-Lobos - Alto de Pinheiros",
  "Rua Haddock Lobo, 595 - Cerqueira César", "Av. Rebouças, 3970 - Pinheiros",
];
const telefone = (r: () => number) => `(11) 9${Math.floor(8000 + r() * 1999)}-${Math.floor(1000 + r() * 8999)}`;

/** Motorista (nome) da corrida demo — a tela resolve pelo corridaId. */
export const DEMO_MOTORISTA_POR_CORRIDA = new Map<string, string>();
/** Categoria (nome) por categoriaId demo. */
export const DEMO_CATEGORIA_POR_ID = new Map<string, string>(DEMO_CATEGORIAS.map((c, i) => [uid("cat", i), c]));

const STATUS_ATIVOS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const PESO_ATIVOS = [2, 4, 3, 5, 3, 7];

function statusAtivo(r: () => number): CorridaStatus {
  const total = PESO_ATIVOS.reduce((a, b) => a + b, 0);
  let x = r() * total;
  for (let i = 0; i < STATUS_ATIVOS.length; i++) { x -= PESO_ATIVOS[i]; if (x <= 0) return STATUS_ATIVOS[i]; }
  return "EM_ANDAMENTO";
}

/** Atendimentos: os 24 primeiros estão em andamento (últimas 2h); o resto é histórico dos últimos 90 dias. */
export const DEMO_ATENDIMENTOS: Atendimento[] = (() => {
  const r = rng(42);
  const agora = Date.now();
  const lista: Atendimento[] = [];
  for (let i = 0; i < 140; i++) {
    const emAndamento = i < 24;
    const categoriaIdx = Math.floor(r() ** 1.6 * DEMO_CATEGORIAS.length);
    const corridaId = uid("c0", i);
    const criadoEm = new Date(agora - (emAndamento ? r() * 2 * 3600e3 : (2 + r() ** 1.4 * 90 * 24) * 3600e3)).toISOString();
    const finalStatus: CorridaStatus = emAndamento ? statusAtivo(r) : r() < 0.86 ? "FINALIZADA" : "CANCELADA";
    const estimado = Math.round((14 + r() * 58 + categoriaIdx * 9) * 100) / 100;
    const variacao = finalStatus === "FINALIZADA" ? (r() < 0.55 ? 0 : Math.round((r() - 0.4) * 9 * 100) / 100) : 0;
    const canal: CanalAtendimento = r() < 0.62 ? "TELEFONE" : "WHATSAPP";
    if (finalStatus !== "SOLICITADA" && finalStatus !== "BUSCANDO_MOTORISTA") DEMO_MOTORISTA_POR_CORRIDA.set(corridaId, pick(r, MOTORISTAS));
    lista.push({
      id: uid("a0", i),
      tenantId: "demo",
      corridaId,
      tipoDestino: "CORRIDA",
      operadorUserId: "demo",
      canal,
      clienteNome: pick(r, NOMES),
      clienteTelefone: telefone(r),
      passageiroId: null,
      categoriaId: uid("cat", categoriaIdx),
      valorEstimado: estimado,
      observacoes: null,
      status: finalStatus === "CANCELADA" ? "CANCELADO" : "ATIVO",
      cancelamentoMotivo: null,
      criadoEm,
      operadorNome: pick(r, OPERADORES),
      corridaStatus: finalStatus,
      valorFaturado: finalStatus === "FINALIZADA" ? Math.round((estimado + variacao) * 100) / 100 : null,
    });
  }
  return lista.sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
})();

/** Corridas agendadas nos próximos 10 dias (+ algumas já finalizadas/canceladas). */
export const DEMO_AGENDADAS: CorridaAgendada[] = (() => {
  const r = rng(7);
  const hoje = new Date();
  const lista: CorridaAgendada[] = [];
  for (let i = 0; i < 26; i++) {
    const offset = i < 22 ? Math.floor(r() * 10) : -1 - Math.floor(r() * 3);
    const d = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + offset);
    const status: StatusAgendamento = offset < 0 ? (r() < 0.7 ? "FINALIZADA" : "CANCELADA") : offset === 0 && r() < 0.35 ? "EM_EXECUCAO" : r() < 0.55 ? "CONFIRMADA" : "AGENDADA";
    const confirmada = status === "CONFIRMADA" || status === "EM_EXECUCAO" || status === "FINALIZADA";
    lista.push({
      id: uid("ag", i),
      data: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`,
      hora: `${String(6 + Math.floor(r() * 16)).padStart(2, "0")}:${pick(r, ["00", "15", "30", "45"])}`,
      passageiroId: "demo",
      passageiroNome: pick(r, NOMES),
      origem: pick(r, ENDERECOS),
      destino: pick(r, ENDERECOS),
      categoria: DEMO_CATEGORIAS[Math.floor(r() ** 1.5 * DEMO_CATEGORIAS.length)],
      status,
      motoristaNome: confirmada ? pick(r, MOTORISTAS) : null,
      criadoEm: new Date(hoje.getTime() - r() * 7 * 864e5).toISOString(),
    });
  }
  return lista.sort((a, b) => `${a.data}${a.hora}`.localeCompare(`${b.data}${b.hora}`));
})();

export const DEMO_CLIENTES: ClienteFrequente[] = (() => {
  const r = rng(99);
  return NOMES.slice(0, 18).map((nome, i) => {
    const qtd = Math.max(1, Math.round(48 * r() ** 2.2));
    return {
      id: uid("cf", i),
      tenantId: "demo",
      nome,
      telefone: telefone(r),
      whatsapp: r() < 0.7 ? telefone(r) : null,
      enderecoPrincipal: pick(r, ENDERECOS),
      enderecoSecundario: r() < 0.4 ? pick(r, ENDERECOS) : null,
      observacoes: null,
      passageiroId: null,
      ativo: true,
      createdAt: new Date(Date.now() - (30 + r() * 300) * 864e5).toISOString(),
      qtdCorridas: qtd,
      ultimoAtendimento: new Date(Date.now() - r() ** 2 * 60 * 864e5).toISOString(),
    };
  }).sort((a, b) => b.qtdCorridas - a.qtdCorridas);
})();

const DIAS_PERIODO: Record<PeriodoDashboard, number> = { "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90, "12 Meses": 365 };

/** Agregado no mesmo formato do GET /central-atendimento/dashboard, calculado sobre DEMO_ATENDIMENTOS. */
export function demoDashboard(periodo: PeriodoDashboard): DashboardCentral {
  const dias = DIAS_PERIODO[periodo];
  const desde = Date.now() - dias * 864e5;
  const noPeriodo = DEMO_ATENDIMENTOS.filter((a) => new Date(a.criadoEm).getTime() >= desde);
  const conta = (...s: CorridaStatus[]) => noPeriodo.filter((a) => a.corridaStatus && s.includes(a.corridaStatus)).length;
  const porCanal = (["TELEFONE", "WHATSAPP"] as CanalAtendimento[]).map((canal) => ({ canal, total: noPeriodo.filter((a) => a.canal === canal).length }));
  const porCategoria = DEMO_CATEGORIAS.map((categoria, i) => ({ categoriaId: uid("cat", i), categoria, total: noPeriodo.filter((a) => a.categoriaId === uid("cat", i)).length })).filter((c) => c.total > 0);

  // Série derivada dos próprios atendimentos demo — o total da curva bate com os indicadores.
  const buckets = periodo === "Hoje" ? 12 : periodo === "12 Meses" ? 12 : Math.min(dias, 30);
  const passoMs = (dias * 864e5) / buckets;
  const serie = Array.from({ length: buckets }, (_, i) => {
    const ini = desde + i * passoMs;
    const fim = ini + passoMs;
    const meio = new Date(ini + passoMs / 2);
    const label = periodo === "Hoje" ? `${String(meio.getHours()).padStart(2, "0")}h`
      : periodo === "12 Meses" ? meio.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")
      : meio.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    return { label, value: noPeriodo.filter((a) => { const t = new Date(a.criadoEm).getTime(); return t >= ini && t < fim; }).length };
  });

  return {
    periodo,
    indicadores: {
      atendimentosHoje: DEMO_ATENDIMENTOS.filter((a) => new Date(a.criadoEm).getTime() >= Date.now() - 864e5).length,
      corridasSolicitadas: conta("SOLICITADA", "BUSCANDO_MOTORISTA"),
      corridasEmAndamento: conta("MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"),
      corridasFinalizadas: conta("FINALIZADA"),
      corridasAgendadas: DEMO_AGENDADAS.filter((a) => a.status === "AGENDADA" || a.status === "CONFIRMADA").length,
      clientesFrequentes: DEMO_CLIENTES.length,
      tempoMedioMinutos: 2.4,
    },
    serie,
    solicitacoesPorCanal: porCanal,
    corridasPorCategoria: porCategoria,
  };
}

/** Listagem paginada no mesmo formato do GET /central-atendimento/atendimentos. */
export function demoListarAtendimentos(p: { clienteNome?: string; clienteTelefone?: string; dataInicial?: string; page?: number; limit?: number }) {
  const filtrados = DEMO_ATENDIMENTOS.filter((a) => {
    if (p.clienteNome && !a.clienteNome.toLowerCase().includes(p.clienteNome.toLowerCase())) return false;
    if (p.clienteTelefone && !a.clienteTelefone.replace(/\D/g, "").includes(p.clienteTelefone.replace(/\D/g, ""))) return false;
    if (p.dataInicial && a.criadoEm < p.dataInicial) return false;
    return true;
  });
  const page = p.page ?? 1;
  const limit = p.limit ?? 15;
  return {
    data: filtrados.slice((page - 1) * limit, page * limit),
    meta: { total: filtrados.length, page, limit, totalPages: Math.max(1, Math.ceil(filtrados.length / limit)) },
  };
}
