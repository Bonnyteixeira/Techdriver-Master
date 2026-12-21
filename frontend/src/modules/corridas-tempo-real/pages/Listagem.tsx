import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, AlertOctagon, Calendar, CalendarClock, Car, Clock, Download, ExternalLink, Eye, Layers, Loader2, MapPin, MoreHorizontal, Radio, Route, Search, User } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { listarCorridas, Corrida, CorridaStatus, PagamentoMetodo } from "../../../services/corridas.service";
import { serviceCategoriesService, ServiceCategory } from "../../../services/service-categories.service";
import { CorridasPageHeader, CorridasTopNav, CorridaStatusBadge, STATUS_LABEL } from "../components/shared";
import { FilterBar, FilterField } from "../../../components/ui/filter-bar";
import { TableCard } from "../../../components/ui/panel";
import { PaginacaoServidor } from "../../../components/ui/paginacao-servidor";
import { useToast } from "../../../components/ui/toast";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import VisualizarCorridaModal from "../components/VisualizarCorridaModal";
import { useCarregamento } from "../../../hooks/useCarregamento";

/* Corridas — listagem do painel. Busca, filtros e paginação rodam NO
   SERVIDOR (GET /corridas), que também devolve os nomes de passageiro,
   motorista e categoria — antes a tela baixava só as 200 mais recentes e
   filtrava no navegador, então corrida mais antiga "sumia". Cada linha mostra
   o trajeto inteiro (origem e destino em duas linhas), sem rolagem lateral. */

const STATUS_FILTROS: { value: CorridaStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  ...(Object.keys(STATUS_LABEL) as CorridaStatus[]).map((s) => ({ value: s, label: STATUS_LABEL[s] })),
];

const PAGAMENTO_LABEL: Record<PagamentoMetodo, string> = {
  PIX: "Pix", CARTAO_CREDITO: "Cartão de crédito", CARTAO_DEBITO: "Cartão de débito", CARTEIRA_DIGITAL: "Carteira digital", DINHEIRO: "Dinheiro",
};

// Corrida ainda acontecendo — só para essas faz sentido abrir o Tempo Real.
const EM_CURSO: CorridaStatus[] = ["BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];

const brl = (v: number | null | undefined) => (v == null ? "—" : Number(v).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }));
const codigo = (id: string) => id.slice(0, 8).toUpperCase();
const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
// "aaaa-mm-dd" do input → instante ISO no fuso de quem consulta.
const inicioDoDia = (d: string) => (d ? new Date(`${d}T00:00:00`).toISOString() : undefined);
const fimDoDia = (d: string) => (d ? new Date(`${d}T23:59:59.999`).toISOString() : undefined);

const mensagemErro = (e: unknown) => {
  const msg = (e as { response?: { data?: { message?: string | string[] } } })?.response?.data?.message;
  return (Array.isArray(msg) ? msg[0] : msg) ?? "Não foi possível carregar as corridas.";
};

/** Texto digitado só vira filtro depois de uma pausa (não consulta a cada tecla). */
function useValorComPausa(valor: string, ms = 400) {
  const [atrasado, setAtrasado] = useState(valor);
  useEffect(() => {
    const t = setTimeout(() => setAtrasado(valor), ms);
    return () => clearTimeout(t);
  }, [valor, ms]);
  return atrasado;
}

const CorridasListagem: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const { toast } = useToast();

  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);

  const [buscaDigitada, setBuscaDigitada] = useState("");
  const [enderecoDigitado, setEnderecoDigitado] = useState("");
  const busca = useValorComPausa(buscaDigitada.trim());
  const endereco = useValorComPausa(enderecoDigitado.trim());
  const [categoriaId, setCategoriaId] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<CorridaStatus | "TODOS">("TODOS");
  const [dataInicial, setDataInicial] = useState("");
  const [dataFinal, setDataFinal] = useState("");
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(25);
  const [exportando, setExportando] = useState(false);

  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  // Qualquer mudança de filtro volta para a página 1.
  const filtros = { tenantId: rede.tenantId, busca: busca || undefined, endereco: endereco || undefined, categoriaId: categoriaId || undefined, status: statusFiltro === "TODOS" ? undefined : statusFiltro, dataInicial: inicioDoDia(dataInicial), dataFinal: fimDoDia(dataFinal) };
  const chaveFiltros = JSON.stringify(filtros);
  const [chaveAnterior, setChaveAnterior] = useState(chaveFiltros);
  if (chaveAnterior !== chaveFiltros) { setChaveAnterior(chaveFiltros); setPagina(1); }

  useCarregamento((ativo) =>
    serviceCategoriesService.list(rede.tenantId)
      .then((c) => { if (ativo()) setCategorias(c); })
      .catch(() => { if (ativo()) setCategorias([]); }),
  [rede.tenantId]);

  const { loading } = useCarregamento((ativo) =>
    listarCorridas({ ...filtros, page: pagina, limit: porPagina })
      .then((r) => { if (!ativo()) return; setCorridas(r.data); setTotal(r.meta.total); setErro(null); })
      .catch((e) => { if (!ativo()) return; setCorridas([]); setTotal(0); setErro(mensagemErro(e)); }),
  [chaveFiltros, pagina, porPagina]);

  const filtroAtivo = !!buscaDigitada || !!enderecoDigitado || !!categoriaId || statusFiltro !== "TODOS" || !!dataInicial || !!dataFinal;
  const limpar = () => { setBuscaDigitada(""); setEnderecoDigitado(""); setCategoriaId(""); setStatusFiltro("TODOS"); setDataInicial(""); setDataFinal(""); };

  // Exporta TODAS as corridas do filtro atual (não só a página), em lotes de 100.
  const handleExportar = async () => {
    setExportando(true);
    try {
      const todas: Corrida[] = [];
      const LIMITE = 5000;
      for (let p = 1; todas.length < LIMITE; p++) {
        const r = await listarCorridas({ ...filtros, page: p, limit: 100 });
        todas.push(...r.data);
        if (p >= r.meta.totalPages || r.data.length === 0) break;
      }
      const header = ["Código", "Data", "Passageiro", "Motorista", "Categoria", "Origem", "Destino", "Distância (km)", "Duração (min)", "Valor", "Pagamento", "Status"];
      const rows = todas.map((c) => [
        codigo(c.id), new Date(c.createdAt).toLocaleString("pt-BR"),
        c.passageiroNome ?? "—", c.motoristaNome ?? "—", c.categoriaNome ?? "—",
        c.origemEndereco, c.destinoEndereco,
        c.distanciaKm != null ? Number(c.distanciaKm).toFixed(1) : "—",
        c.duracaoMinutos ?? "—",
        c.valorTotal != null ? Number(c.valorTotal).toFixed(2).replace(".", ",") : "—",
        c.pagamentoMetodo ? PAGAMENTO_LABEL[c.pagamentoMetodo] : "—",
        STATUS_LABEL[c.status],
      ]);
      // Prefixo ' neutraliza fórmula (CSV injection) em célula que começa com = + - @.
      const celula = (v: unknown) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
      const csv = [header, ...rows].map((row) => row.map(celula).join(";")).join("\n");
      const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8;" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `corridas-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      if (todas.length >= LIMITE) toast({ variant: "warning", title: `Exportadas as ${LIMITE.toLocaleString("pt-BR")} mais recentes`, description: "Use os filtros de período para exportar o restante." });
    } catch (e) {
      toast({ variant: "destructive", title: "Falha ao exportar", description: mensagemErro(e) });
    } finally {
      setExportando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader
        title="Corridas"
        subtitle="Consulte todas as corridas realizadas na rede."
        actions={
          <button onClick={() => void handleExportar()} disabled={exportando || total === 0} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:opacity-50">
            {exportando ? <Loader2 size={15} className="animate-spin" /> : <Download size={15} />} Exportar
          </button>
        }
      />
      <CorridasTopNav />
      <RedeVisaoBar />

      {/* FILTROS */}
      <FilterBar columns={4} accent="#3C82FF" active={filtroAtivo} onClear={limpar}>
        <FilterField label="Código, Passageiro ou Motorista" icon={<Search size={13} />} chevron={false}>
          <input value={buscaDigitada} maxLength={100} onChange={(e) => setBuscaDigitada(e.target.value)} placeholder="Buscar..." />
        </FilterField>
        <FilterField label="Cidade / Endereço" icon={<MapPin size={13} />} chevron={false}>
          <input value={enderecoDigitado} maxLength={100} onChange={(e) => setEnderecoDigitado(e.target.value)} placeholder="Cidade, bairro ou rua" />
        </FilterField>
        <FilterField label="Categoria" icon={<Layers size={13} />}>
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Todas</option>
            {categorias.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </FilterField>
        <FilterField label="Status" icon={<Activity size={13} />}>
          <select value={statusFiltro} onChange={(e) => setStatusFiltro(e.target.value as typeof statusFiltro)}>
            {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Data Inicial" icon={<Calendar size={13} />} chevron={false}>
          <input type="date" value={dataInicial} max={dataFinal || undefined} onChange={(e) => setDataInicial(e.target.value)} />
        </FilterField>
        <FilterField label="Data Final" icon={<CalendarClock size={13} />} chevron={false}>
          <input type="date" value={dataFinal} min={dataInicial || undefined} onChange={(e) => setDataFinal(e.target.value)} />
        </FilterField>
      </FilterBar>

      {/* LISTA */}
      <TableCard>
        {/* Cabeçalho (telas largas) — mesmas colunas da grade das linhas */}
        <div className="hidden grid-cols-[140px_minmax(0,1fr)_210px_130px_150px_40px] gap-4 border-b border-neutral-800 bg-neutral-900 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-400 lg:grid">
          <span>Corrida</span>
          <span>Trajeto</span>
          <span>Passageiro / Motorista</span>
          <span className="text-right">Valor</span>
          <span>Status</span>
          <span className="sr-only">Ações</span>
        </div>

        <div aria-busy={loading} className={loading && corridas.length > 0 ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {loading && corridas.length === 0 ? (
            <p className="flex items-center justify-center gap-2 px-4 py-12 text-sm text-neutral-500"><Loader2 size={15} className="animate-spin" /> Carregando corridas...</p>
          ) : erro ? (
            <p className="px-4 py-12 text-center text-sm text-red-400">{erro}</p>
          ) : corridas.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-neutral-400">{filtroAtivo ? "Nenhuma corrida encontrada com esses filtros." : "Nenhuma corrida registrada ainda."}</p>
          ) : (
            <ul>
              {corridas.map((c) => (
                <li
                  key={c.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setVisualizandoId(c.id)}
                  onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setVisualizandoId(c.id); } }}
                  aria-label={`Corrida ${codigo(c.id)} — abrir resumo`}
                  className="grid cursor-pointer grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-3 border-b border-neutral-800 px-4 py-3 transition last:border-0 hover:bg-neutral-900/60 focus-visible:bg-neutral-900/60 focus-visible:outline-none lg:grid-cols-[140px_minmax(0,1fr)_210px_130px_150px_40px] lg:items-center"
                >
                  {/* Corrida: código, data e categoria */}
                  <div className="min-w-0">
                    <p className="font-mono text-xs font-semibold text-white">{codigo(c.id)}</p>
                    <p className="mt-0.5 text-xs tabular-nums text-neutral-500">{dataHora(c.createdAt)}</p>
                    {c.categoriaNome && <span className="mt-1 inline-block max-w-full truncate rounded-md border border-neutral-700 bg-neutral-900 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-300">{c.categoriaNome}</span>}
                  </div>

                  {/* Status (celular: ao lado do código) */}
                  <div className="justify-self-end lg:hidden"><CorridaStatusBadge status={c.status} /></div>

                  {/* Trajeto completo */}
                  <div className="col-span-2 min-w-0 lg:col-span-1">
                    <p className="flex items-start gap-2 text-sm text-neutral-200">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
                      <span className="line-clamp-2 break-words" title={c.origemEndereco}><span className="sr-only">Origem: </span>{c.origemEndereco}</span>
                    </p>
                    <p className="mt-1 flex items-start gap-2 text-sm text-neutral-400">
                      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-sm bg-red-400" aria-hidden="true" />
                      <span className="line-clamp-2 break-words" title={c.destinoEndereco}><span className="sr-only">Destino: </span>{c.destinoEndereco}</span>
                    </p>
                    {(c.distanciaKm != null || c.duracaoMinutos != null) && (
                      <p className="mt-1 flex gap-3 pl-4 text-[11px] tabular-nums text-neutral-500">
                        {c.distanciaKm != null && <span className="inline-flex items-center gap-1"><Route size={11} /> {Number(c.distanciaKm).toFixed(1)} km</span>}
                        {c.duracaoMinutos != null && <span className="inline-flex items-center gap-1"><Clock size={11} /> {c.duracaoMinutos} min</span>}
                      </p>
                    )}
                  </div>

                  {/* Pessoas */}
                  <div className="min-w-0 space-y-1 text-sm">
                    <p className="flex items-center gap-1.5 text-neutral-200" title="Passageiro">
                      <User size={13} className="shrink-0 text-neutral-500" /><span className="truncate">{c.passageiroNome ?? "—"}</span>
                    </p>
                    <p className="flex items-center gap-1.5 text-neutral-400" title="Motorista">
                      <Car size={13} className="shrink-0 text-neutral-500" />
                      {c.motoristaNome ? <span className="truncate">{c.motoristaNome}</span> : <span className="italic text-neutral-600">Sem motorista</span>}
                    </p>
                  </div>

                  {/* Valor e pagamento */}
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums text-white">{brl(c.valorTotal)}</p>
                    {c.pagamentoMetodo && <p className="mt-0.5 text-[11px] text-neutral-500">{PAGAMENTO_LABEL[c.pagamentoMetodo]}</p>}
                  </div>

                  {/* Status (telas largas) */}
                  <div className="hidden lg:block"><CorridaStatusBadge status={c.status} /></div>

                  {/* Ações — não dispara o clique da linha */}
                  <div className="col-span-2 flex justify-end lg:col-span-1" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                    <DropdownMenu>
                      <DropdownMenuTrigger aria-label={`Ações da corrida ${codigo(c.id)}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                        <MoreHorizontal size={16} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => setVisualizandoId(c.id)}><Eye size={16} /> Resumo rápido</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate(`/corridas-tempo-real/corrida/${c.id}`)}><ExternalLink size={16} /> Detalhes completos</DropdownMenuItem>
                        {EM_CURSO.includes(c.status) && <DropdownMenuItem onClick={() => navigate("/corridas-tempo-real/ao-vivo")}><Radio size={16} /> Acompanhar em tempo real</DropdownMenuItem>}
                        <DropdownMenuItem onClick={() => navigate("/corridas-tempo-real/ocorrencias")}><AlertOctagon size={16} /> Ver Ocorrências</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {!erro && total > 0 && (
          <PaginacaoServidor
            pagina={pagina}
            total={total}
            porPagina={porPagina}
            onPagina={setPagina}
            onPorPagina={(n) => { setPorPagina(n); setPagina(1); }}
            rotulo="corridas"
            carregando={loading}
          />
        )}
      </TableCard>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CorridasListagem;
