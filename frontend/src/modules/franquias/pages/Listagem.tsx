import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus, Search, Eye, Pencil, Lock, Ban, RefreshCw, Trash2, Loader2,
  LayoutGrid, List as ListIcon, ArrowUp, ArrowDown, ChevronsUpDown,
  MapPin, Mail, Phone, Building2, Store, Sparkles,
  CheckCircle2, Clock3, ShieldOff, XCircle, MoreHorizontal,
  ChevronLeft, ChevronRight,
} from "lucide-react";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "../../../components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../components/ui/table";
import { listFranchises, activateTenant, suspendTenant, blockTenant, deleteTenant } from "../../../services/franchisees.service";
import type { Tenant, TenantStatus, TenantType } from "../../../services/franchisees.service";
import { fmtDateTime } from "../../../lib/utils";
import { CardGlow } from "../../../components/ui/card-glow";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { marcarOperacoesVistas, recarregarOperacoesAguardando } from "../../../hooks/useOperacoesAguardando";

const ACCENT = "#3C82FF";

/* ─────────────────────────── Configuração visual ─────────────────────────── */

type StatusUI = { label: string; badge: "success" | "warning" | "destructive" | "outline" | "secondary"; dot: string; icon: React.ReactNode };

const STATUS_UI: Record<TenantStatus, StatusUI> = {
  ATIVO:      { label: "Ativa",       badge: "success",     dot: "#22C55E", icon: <CheckCircle2 size={13} /> },
  PENDENTE:   { label: "Pendente",    badge: "warning",     dot: "#EAB308", icon: <Clock3 size={13} /> },
  EM_ANALISE: { label: "Em Análise",  badge: "warning",     dot: "#F59E0B", icon: <Clock3 size={13} /> },
  SUSPENSO:   { label: "Suspensa",    badge: "destructive", dot: "#EF4444", icon: <ShieldOff size={13} /> },
  BLOQUEADO:  { label: "Bloqueada",   badge: "outline",     dot: "#A3A3A3", icon: <Ban size={13} /> },
  ENCERRADO:  { label: "Encerrada",   badge: "secondary",   dot: "#737373", icon: <XCircle size={13} /> },
};

const TIPO_LABEL: Record<TenantType, string> = {
  PROPRIA: "Unidade Própria",
  FRANQUIA: "Franquia",
  WHITE_LABEL: "White Label",
};
const TIPO_ICON: Record<TenantType, React.ReactNode> = {
  PROPRIA: <Building2 size={12} />,
  FRANQUIA: <Store size={12} />,
  WHITE_LABEL: <Sparkles size={12} />,
};

type GrupoStatus = "TODAS" | "ATIVO" | "PENDENTES" | "RESTRITAS";
const GRUPO_MATCH: Record<GrupoStatus, (s: TenantStatus) => boolean> = {
  TODAS: () => true,
  ATIVO: (s) => s === "ATIVO",
  PENDENTES: (s) => s === "PENDENTE" || s === "EM_ANALISE",
  RESTRITAS: (s) => s === "SUSPENSO" || s === "BLOQUEADO" || s === "ENCERRADO",
};

type SortField = "name" | "city" | "status" | "createdAt";
const STATUS_ORDEM: Record<TenantStatus, number> = { ATIVO: 0, EM_ANALISE: 1, PENDENTE: 2, SUSPENSO: 3, BLOQUEADO: 4, ENCERRADO: 5 };

// Mesmo padrão de paginação client-side já usado em motoristas/passageiros/veículos
// (PAGE_SIZE + paginaSegura clampando quando o filtro reduz a lista).
const PAGE_SIZE = 15;

/* ─────────────────────────────── Helpers ────────────────────────────────── */

function tempoRelativo(iso: string): string {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  if (dias < 30) return `há ${dias} dias`;
  const meses = Math.floor(dias / 30);
  if (meses < 12) return `há ${meses} ${meses === 1 ? "mês" : "meses"}`;
  const anos = Math.floor(dias / 365);
  return `há ${anos} ${anos === 1 ? "ano" : "anos"}`;
}

const VIEW_KEY = "franquias:listagem:view";
function lerView(): "tabela" | "cards" {
  try {
    const v = localStorage.getItem(VIEW_KEY);
    return v === "cards" ? "cards" : "tabela";
  } catch {
    return "tabela";
  }
}

/* ───────────────────────────── Componentes ──────────────────────────────── */

/**
 * Marcador GPS "gota" — mesma forma da logomarca TechDriver (ver Sidebar) e do
 * pino de localização do Google Maps: teardrop + furo circular. Toda franquia usa
 * este marcador; a cor da gota é a `primaryColor` da unidade (identidade de marca
 * preservada, como um pino customizado no mapa).
 */
const GpsPin: React.FC<{ size: number; color: string }> = ({ size, color }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0 drop-shadow-sm" aria-hidden="true">
    <path
      d="M12 2C7.58 2 4 5.58 4 10c0 4.42 8 12 8 12s8-7.58 8-12c0-4.42-3.58-8-8-8z"
      fill={color}
    />
    <circle cx="12" cy="10" r="3" fill="#e5e7eb" />
  </svg>
);

const AvatarFranquia: React.FC<{ tenant: Tenant; size?: number }> = ({ tenant, size = 44 }) => {
  const cor = tenant.primaryColor || "#0055FF";
  return (
    <span className="flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <GpsPin size={Math.round(size * 0.9)} color={cor} />
    </span>
  );
};

const StatusPill: React.FC<{ status: TenantStatus }> = ({ status }) => {
  const ui = STATUS_UI[status];
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-700/70 bg-neutral-800/50 px-2 py-0.5 text-xs font-semibold text-neutral-200">
      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ui.dot, boxShadow: `0 0 6px ${ui.dot}` }} />
      {ui.label}
    </span>
  );
};

const ListagemFranquias: React.FC = () => {
  const navigate = useNavigate();

  const [franquias, setFranquias] = useState<Tenant[]>([]);
  const [total, setTotal] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [franquiaParaExcluir, setFranquiaParaExcluir] = useState<Tenant | null>(null);
  const [processando, setProcessando] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [grupo, setGrupo] = useState<GrupoStatus>("TODAS");
  const [tipoFiltro, setTipoFiltro] = useState<TenantType | "TODOS">("TODOS");
  const [sort, setSort] = useState<{ field: SortField; dir: "asc" | "desc" }>({ field: "createdAt", dir: "desc" });
  const [view, setView] = useState<"tabela" | "cards">(lerView);
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    try { localStorage.setItem(VIEW_KEY, view); } catch { /* ignore */ }
  }, [view]);

  // Alerta do botão Franquias (Sidebar): o que já está nesta tela
  // deixa de pulsar como "novo"; a contagem acompanha ativação/exclusão na hora.
  useEffect(() => {
    void recarregarOperacoesAguardando().then(marcarOperacoesVistas);
  }, [franquias]);

  const { loading, recarregar: carregar } = useCarregamento(async () => {
    setErro(null);
    try {
      const result = await listFranchises({ page: 1, limit: 200 });
      setFranquias(result.data);
      setTotal(result.meta?.total ?? result.data.length);
    } catch {
      setErro("Não foi possível carregar as franquias. Verifique sua conexão com o servidor.");
    }
  }, []);

  const confirmarExclusao = async () => {
    if (!franquiaParaExcluir) return;
    setProcessando(franquiaParaExcluir.id);
    try {
      await deleteTenant(franquiaParaExcluir.id);
      setFranquias((current) => current.filter((f) => f.id !== franquiaParaExcluir.id));
      setTotal((t) => t - 1);
    } finally {
      setProcessando(null);
      setFranquiaParaExcluir(null);
    }
  };

  const ativar = async (id: string) => {
    setProcessando(id);
    try {
      const atualizada = await activateTenant(id);
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const suspender = async (id: string) => {
    const reason = window.prompt("Motivo da suspensão:");
    if (reason === null || reason.trim() === "") return;
    setProcessando(id);
    try {
      const atualizada = await suspendTenant(id, reason.trim());
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const bloquear = async (id: string) => {
    const reason = window.prompt("Motivo do bloqueio:");
    if (reason === null || reason.trim() === "") return;
    setProcessando(id);
    try {
      const atualizada = await blockTenant(id, reason.trim());
      setFranquias((current) => current.map((f) => (f.id === id ? atualizada : f)));
    } finally {
      setProcessando(null);
    }
  };

  const totals = useMemo(() => {
    const conta = (g: GrupoStatus) => franquias.filter((f) => GRUPO_MATCH[g](f.status)).length;
    return { todas: total || franquias.length, ativos: conta("ATIVO"), pendentes: conta("PENDENTES"), restritas: conta("RESTRITAS") };
  }, [franquias, total]);

  const listaVisivel = useMemo(() => {
    const termo = search.trim().toLowerCase();
    const filtrada = franquias.filter((f) => {
      if (!GRUPO_MATCH[grupo](f.status)) return false;
      if (tipoFiltro !== "TODOS" && f.tenantType !== tipoFiltro) return false;
      if (!termo) return true;
      return (
        f.name.toLowerCase().includes(termo) ||
        (f.legalName ?? "").toLowerCase().includes(termo) ||
        (f.city ?? "").toLowerCase().includes(termo) ||
        (f.state ?? "").toLowerCase().includes(termo) ||
        (f.contactEmail ?? "").toLowerCase().includes(termo)
      );
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...filtrada].sort((a, b) => {
      switch (sort.field) {
        case "name": return a.name.localeCompare(b.name, "pt-BR") * dir;
        case "city": return (a.city ?? "").localeCompare(b.city ?? "", "pt-BR") * dir;
        case "status": return (STATUS_ORDEM[a.status] - STATUS_ORDEM[b.status]) * dir;
        default: return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
      }
    });
  }, [franquias, search, grupo, tipoFiltro, sort]);

  // Sem efeito dedicado pra resetar a página no filtro (mesmo padrão de
  // motoristas/passageiros/veículos) — paginaSegura já clampa sozinha quando
  // o conjunto filtrado encolhe.
  const totalPaginas = Math.max(1, Math.ceil(listaVisivel.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const paginaItens = useMemo(
    () => listaVisivel.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE),
    [listaVisivel, paginaSegura],
  );

  const alternarSort = (field: SortField) =>
    setSort((s) => (s.field === field ? { field, dir: s.dir === "asc" ? "desc" : "asc" } : { field, dir: field === "createdAt" ? "desc" : "asc" }));

  const sortIcon = (field: SortField) =>
    sort.field !== field ? <ChevronsUpDown size={12} className="text-neutral-600" />
      : sort.dir === "asc" ? <ArrowUp size={12} className="text-blue-400" /> : <ArrowDown size={12} className="text-blue-400" />;

  const temFiltro = search.trim() !== "" || grupo !== "TODAS" || tipoFiltro !== "TODOS";
  const limparFiltros = () => { setSearch(""); setGrupo("TODAS"); setTipoFiltro("TODOS"); };

  /* Menu de ações — reutilizado na tabela e nos cards */
  const MenuAcoes: React.FC<{ f: Tenant; align?: "start" | "end" }> = ({ f, align = "end" }) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          disabled={processando === f.id}
          onClick={(e) => e.stopPropagation()}
          className="gap-1.5"
        >
          {processando === f.id ? <Loader2 size={14} className="animate-spin" /> : <><MoreHorizontal size={14} /> Ações</>}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem onClick={() => navigate(`/franquias/${f.id}`)}>
          <Eye size={16} /> Visualizar
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/franquias/${f.id}?tab=modulos`)}>
          <Pencil size={16} /> Editar Módulos
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {f.status !== "ATIVO" && (
          <DropdownMenuItem onClick={() => void ativar(f.id)}>
            <RefreshCw size={16} /> Ativar
          </DropdownMenuItem>
        )}
        {f.status === "ATIVO" && (
          <DropdownMenuItem onClick={() => void suspender(f.id)}>
            <Lock size={16} /> Suspender
          </DropdownMenuItem>
        )}
        {f.status !== "BLOQUEADO" && (
          <DropdownMenuItem onClick={() => void bloquear(f.id)}>
            <Ban size={16} /> Bloquear
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => setFranquiaParaExcluir(f)} className="text-red-400 focus:text-red-300">
          <Trash2 size={16} /> Excluir
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const KPIS: { grupo: GrupoStatus; label: string; value: number; cor: string; icon: React.ReactNode }[] = [
    { grupo: "TODAS", label: "Total de Franquias", value: totals.todas, cor: "#3C82FF", icon: <Building2 size={15} /> },
    { grupo: "ATIVO", label: "Franquias Ativas", value: totals.ativos, cor: "#22C55E", icon: <CheckCircle2 size={15} /> },
    { grupo: "PENDENTES", label: "Pendentes / Em Análise", value: totals.pendentes, cor: "#EAB308", icon: <Clock3 size={15} /> },
    { grupo: "RESTRITAS", label: "Suspensas / Bloqueadas", value: totals.restritas, cor: "#EF4444", icon: <ShieldOff size={15} /> },
  ];

  return (
    <div className="space-y-6 px-6 pb-6 pt-2 text-white">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className="mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"
            style={{ backgroundColor: `${ACCENT}1A`, color: ACCENT, boxShadow: `0 0 16px ${ACCENT}33` }}
          >
            <Store size={20} />
          </span>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-neutral-400">Módulo Franquias</p>
            <h1 className="text-2xl font-bold tracking-tight">Gestão de Franquias</h1>
            <p className="mt-1 max-w-2xl text-sm text-neutral-400">
              Controle centralizado de operações e ativação de novas franquias em ambiente multi-tenant.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" title="Atualizar" onClick={() => void carregar()} disabled={loading}>
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          </Button>
          <Button variant="default" onClick={() => navigate("/franquias/novo")}>
            <Plus size={16} /> Nova Franquia
          </Button>
        </div>
      </div>

      {erro && (
        <div className="rounded-xl border border-red-800/40 bg-red-950/20 p-4 text-sm text-red-300">
          {erro} <button className="font-semibold underline" onClick={() => void carregar()}>Tentar novamente</button>
        </div>
      )}

      {/* KPIs — clicáveis, funcionam como filtro de status */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {KPIS.map((k) => {
          const ativo = grupo === k.grupo;
          return (
            <button
              key={k.grupo}
              onClick={() => setGrupo(ativo && k.grupo !== "TODAS" ? "TODAS" : k.grupo)}
              className={`group relative overflow-hidden rounded-xl border p-3 text-left shadow-lg transition-all duration-200 hover:-translate-y-0.5 ${
                ativo ? "border-neutral-600 bg-neutral-800/60" : "border-neutral-800 bg-neutral-900 hover:border-neutral-700"
              }`}
              aria-pressed={ativo}
            >
              <span
                className="pointer-events-none absolute -right-5 -top-6 h-16 w-16 rounded-full blur-2xl transition-opacity duration-300"
                style={{ background: k.cor, opacity: ativo ? 0.5 : 0.22 }}
              />
              <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${k.cor}, transparent)` }} />
              <span className="absolute inset-y-0 left-0 w-1 transition-opacity" style={{ backgroundColor: k.cor, opacity: ativo ? 1 : 0.25 }} />
              <div className="relative flex items-center gap-2 pl-1.5">
                <span
                  className="flex h-7 w-7 items-center justify-center rounded-lg transition-transform duration-200 group-hover:scale-110"
                  style={{ backgroundColor: `${k.cor}1A`, color: k.cor, filter: `drop-shadow(0 0 6px ${k.cor}55)` }}
                >
                  {k.icon}
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-bold leading-none">{k.value}</p>
                  <p className="mt-1 truncate text-[11px] leading-tight text-neutral-400">{k.label}</p>
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Painel da lista */}
      <div
        className="relative overflow-hidden rounded-xl border border-neutral-800/80 bg-gradient-to-b from-neutral-900 to-neutral-950"
        style={{ boxShadow: `0 16px 40px -28px ${ACCENT}55` }}
      >
        <CardGlow accent={ACCENT} />
        <div className="relative">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-neutral-800 p-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:max-w-xs">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar por nome, cidade, UF ou e-mail"
                className="w-full rounded-lg border border-neutral-700 bg-neutral-950 py-2 pl-9 pr-3 text-sm text-white shadow-sm transition-colors placeholder:text-neutral-500 focus:border-transparent focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            {/* Filtro por tipo de unidade */}
            <div className="flex shrink-0 overflow-hidden rounded-lg border border-neutral-700">
              {([["TODOS", "Todas"], ["FRANQUIA", "Franquia"], ["PROPRIA", "Própria"], ["WHITE_LABEL", "White Label"]] as const).map(([v, label]) => (
                <button
                  key={v}
                  onClick={() => setTipoFiltro(v as TenantType | "TODOS")}
                  className={`px-2.5 py-1.5 text-xs font-semibold transition ${
                    tipoFiltro === v ? "bg-blue-600 text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {temFiltro && (
              <Button variant="ghost" size="sm" onClick={limparFiltros}>Limpar filtros</Button>
            )}
            <span className="hidden text-xs text-neutral-500 sm:inline">
              {listaVisivel.length} de {franquias.length}
            </span>
            <div className="flex overflow-hidden rounded-lg border border-neutral-700">
              <button
                onClick={() => setView("tabela")}
                title="Ver como tabela"
                aria-pressed={view === "tabela"}
                className={`px-2 py-1.5 transition ${view === "tabela" ? "bg-blue-600 text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <ListIcon size={15} />
              </button>
              <button
                onClick={() => setView("cards")}
                title="Ver como cards"
                aria-pressed={view === "cards"}
                className={`px-2 py-1.5 transition ${view === "cards" ? "bg-blue-600 text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <LayoutGrid size={15} />
              </button>
            </div>
          </div>
        </div>

        {/* Conteúdo */}
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-neutral-400">
            <Loader2 size={16} className="animate-spin" /> Carregando franquias...
          </div>
        ) : listaVisivel.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800 text-neutral-500">
              <Store size={22} />
            </span>
            <p className="text-sm font-semibold text-neutral-300">Nenhuma franquia encontrada</p>
            <p className="max-w-sm text-xs text-neutral-500">
              {temFiltro ? "Ajuste a busca ou os filtros aplicados." : "Cadastre a primeira franquia para começar a operar novas cidades."}
            </p>
            {temFiltro
              ? <Button variant="secondary" size="sm" onClick={limparFiltros} className="mt-1">Limpar filtros</Button>
              : <Button variant="default" size="sm" onClick={() => navigate("/franquias/novo")} className="mt-1"><Plus size={14} /> Nova Franquia</Button>}
          </div>
        ) : view === "tabela" ? (
          <div className="overflow-x-auto">
            <Table className="min-w-full [&_td]:px-5 [&_td]:py-4 [&_th]:px-5 [&_th]:py-4">
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <button onClick={() => alternarSort("name")} className="flex items-center gap-1.5 uppercase hover:text-neutral-200">
                      Franquia {sortIcon("name")}
                    </button>
                  </TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>
                    <button onClick={() => alternarSort("city")} className="flex items-center gap-1.5 uppercase hover:text-neutral-200">
                      Localização {sortIcon("city")}
                    </button>
                  </TableHead>
                  <TableHead>Contato</TableHead>
                  <TableHead>
                    <button onClick={() => alternarSort("status")} className="flex items-center gap-1.5 uppercase hover:text-neutral-200">
                      Status {sortIcon("status")}
                    </button>
                  </TableHead>
                  <TableHead>
                    <button onClick={() => alternarSort("createdAt")} className="flex items-center gap-1.5 uppercase hover:text-neutral-200">
                      Cadastro {sortIcon("createdAt")}
                    </button>
                  </TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginaItens.map((f) => (
                  <TableRow
                    key={f.id}
                    className="cursor-pointer"
                    onClick={() => navigate(`/franquias/${f.id}`)}
                  >
                    <TableCell>
                      <div className="flex items-center gap-4">
                        <AvatarFranquia tenant={f} />
                        <div className="min-w-0 space-y-1">
                          <p className="truncate font-semibold leading-tight text-white">{f.name}</p>
                          <p className="truncate text-xs leading-tight text-neutral-500">{f.legalName || f.slug}</p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <span className="inline-flex items-center gap-1.5 rounded-md border border-neutral-700 bg-neutral-800/40 px-1.5 py-0.5 text-xs text-neutral-300">
                        {TIPO_ICON[f.tenantType]} {TIPO_LABEL[f.tenantType]}
                      </span>
                    </TableCell>
                    <TableCell>
                      {f.city || f.state ? (
                        <span className="inline-flex items-center gap-1.5 text-sm text-neutral-200">
                          <MapPin size={13} className="text-neutral-500" />
                          {f.city ?? "—"}{f.state ? ` — ${f.state}` : ""}
                        </span>
                      ) : <span className="text-neutral-600">—</span>}
                    </TableCell>
                    <TableCell>
                      <div className="min-w-0 space-y-1.5">
                        <p className="flex items-center gap-1.5 truncate text-xs text-neutral-300">
                          <Mail size={12} className="shrink-0 text-neutral-500" /> {f.contactEmail}
                        </p>
                        {f.contactPhone && (
                          <p className="flex items-center gap-1.5 truncate text-xs text-neutral-500">
                            <Phone size={12} className="shrink-0" /> {f.contactPhone}
                          </p>
                        )}
                      </div>
                    </TableCell>
                    <TableCell><StatusPill status={f.status} /></TableCell>
                    <TableCell>
                      <span className="text-sm text-neutral-300" title={fmtDateTime(f.createdAt)}>{tempoRelativo(f.createdAt)}</span>
                    </TableCell>
                    <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                      <MenuAcoes f={f} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className="grid gap-4 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {paginaItens.map((f) => {
              const cor = f.primaryColor || "#0055FF";
              return (
                <div
                  key={f.id}
                  onClick={() => navigate(`/franquias/${f.id}`)}
                  className="group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950/40 shadow-lg transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-600 hover:bg-neutral-900"
                  style={{ boxShadow: `0 16px 40px -30px ${cor}88` }}
                >
                  <span className="h-1 w-full" style={{ background: `linear-gradient(90deg, ${cor}, ${cor}44)` }} />
                  <span
                    className="pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-35"
                    style={{ background: cor }}
                  />
                  <div className="relative flex items-start gap-4 p-5">
                    <AvatarFranquia tenant={f} size={48} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <p className="truncate font-semibold leading-tight text-white">{f.name}</p>
                      <p className="truncate text-xs leading-tight text-neutral-500">{f.legalName || f.slug}</p>
                      <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                        <Badge variant={STATUS_UI[f.status].badge} className="gap-1">{STATUS_UI[f.status].icon}{STATUS_UI[f.status].label}</Badge>
                        <span className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-1.5 py-0.5 text-[11px] text-neutral-400">
                          {TIPO_ICON[f.tenantType]} {TIPO_LABEL[f.tenantType]}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="relative space-y-2 px-5 pb-4 text-xs text-neutral-400">
                    <p className="flex items-center gap-2">
                      <MapPin size={13} className="shrink-0 text-neutral-500" />
                      {f.city || f.state ? `${f.city ?? "—"}${f.state ? ` — ${f.state}` : ""}` : "Localização não informada"}
                    </p>
                    <p className="flex items-center gap-2 truncate">
                      <Mail size={13} className="shrink-0 text-neutral-500" /> {f.contactEmail}
                    </p>
                    {f.contactPhone && (
                      <p className="flex items-center gap-2 truncate">
                        <Phone size={13} className="shrink-0 text-neutral-500" /> {f.contactPhone}
                      </p>
                    )}
                  </div>
                  <div className="relative mt-auto flex items-center justify-between border-t border-neutral-800 px-5 py-3" onClick={(e) => e.stopPropagation()}>
                    <span className="text-[11px] text-neutral-500" title={fmtDateTime(f.createdAt)}>Cadastro {tempoRelativo(f.createdAt)}</span>
                    <MenuAcoes f={f} align="end" />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Paginação — no final da lista, mesmo padrão de motoristas/passageiros/veículos */}
        {!loading && listaVisivel.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {listaVisivel.length} franquias</span>
            <div className="flex gap-1.5">
              <button
                onClick={() => setPagina((p) => Math.max(1, p - 1))}
                disabled={paginaSegura === 1}
                title="Página anterior"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"
              >
                <ChevronLeft size={14} />
              </button>
              <button
                onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
                disabled={paginaSegura === totalPaginas}
                title="Próxima página"
                className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"
              >
                <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
        </div>
      </div>

      <Dialog open={!!franquiaParaExcluir} onOpenChange={(open) => { if (!open) setFranquiaParaExcluir(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir franquia</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir <span className="font-semibold text-white">{franquiaParaExcluir?.name}</span>? Essa ação encerra a operação (soft delete) e não pode ser desfeita pela interface.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setFranquiaParaExcluir(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => void confirmarExclusao()}>
              <Trash2 size={16} /> Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ListagemFranquias;
