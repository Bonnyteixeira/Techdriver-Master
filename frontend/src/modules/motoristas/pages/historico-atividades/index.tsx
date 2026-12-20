import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle, BadgeCheck, Bot, CalendarDays, Clock, Eye, FileText, Layers, ListFilter, MapPin, RefreshCw,
  Search, Smartphone, UserCog, UserPlus, Wallet, X,
} from "lucide-react";
import { MotoristasPageHeader, MotoristasTopNav } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { FilterBar, FilterField } from "../../../../components/ui/filter-bar";
import { PaginacaoServidor } from "../../../../components/ui/paginacao-servidor";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useCarregamento } from "../../../../hooks/useCarregamento";
import {
  atividadesMotoristasService, AtividadeMotorista, GrupoAtividade, PaginaAtividades,
} from "../../../../services/motoristas-atividades.service";

// Histórico de Atividades — feed da rede inteira (várias cidades × milhares de
// motoristas). Tudo é filtrado e paginado no servidor, sempre dentro de uma
// janela de tempo: por padrão só os últimos 7 dias; períodos maiores (até 1
// ano) são escolhidos explicitamente.

const GRUPOS: Record<GrupoAtividade, { label: string; icon: React.ReactNode; cor: string }> = {
  CADASTRO: { label: "Cadastro", icon: <UserPlus size={14} />, cor: "#3C82FF" },
  DOCUMENTOS: { label: "Documentos", icon: <FileText size={14} />, cor: "#38BDF8" },
  STATUS: { label: "Status", icon: <BadgeCheck size={14} />, cor: "#F59E0B" },
  DADOS: { label: "Dados e perfil", icon: <UserCog size={14} />, cor: "#A3A3A3" },
  CATEGORIAS: { label: "Categorias", icon: <Layers size={14} />, cor: "#A78BFA" },
  FINANCEIRO: { label: "Financeiro", icon: <Wallet size={14} />, cor: "#34D399" },
  OUTROS: { label: "Outros", icon: <ListFilter size={14} />, cor: "#737373" },
  ACESSOS: { label: "Acessos a documentos", icon: <Eye size={14} />, cor: "#737373" },
};
const ORDEM_CHIPS: GrupoAtividade[] = ["CADASTRO", "DOCUMENTOS", "STATUS", "DADOS", "CATEGORIAS", "FINANCEIRO", "OUTROS"];

// Ações com tom de alerta dentro do grupo (ex.: Status inclui aprovação e bloqueio).
const ACOES_ALERTA = new Set(["BLOQUEIO", "SUSPENSAO", "ADVERTENCIA", "REPROVACAO", "REPROVACAO_CADASTRO", "MOTORISTA_BLOQUEIO_DIVIDA", "PROGRESSAO_CATEGORIA_REMOVIDA"]);
const ACOES_POSITIVAS = new Set(["DRIVER_APPROVED", "DRIVER_ACTIVATED", "APROVACAO", "PROGRESSAO_CATEGORIA_CONCEDIDA", "CADASTRO_COMPLETADO_APP"]);

type Periodo = "HOJE" | "7D" | "30D" | "90D" | "PERSONALIZADO";
const PERIODOS: { id: Periodo; label: string }[] = [
  { id: "HOJE", label: "Hoje" },
  { id: "7D", label: "Últimos 7 dias" },
  { id: "30D", label: "Últimos 30 dias" },
  { id: "90D", label: "Últimos 90 dias" },
  { id: "PERSONALIZADO", label: "Personalizado" },
];
const DIAS_PERIODO: Record<Exclude<Periodo, "PERSONALIZADO">, number> = { HOJE: 1, "7D": 7, "30D": 30, "90D": 90 };
const MAX_DIAS = 366;

const PAPEIS: Record<string, string> = {
  MASTER_ADMIN: "Matriz", SUPER_ADMIN: "Matriz", SUPPORT_ADMIN: "Suporte Matriz", FINANCIAL_ADMIN: "Financeiro Matriz",
  AUDITOR_ADMIN: "Auditoria", TENANT_ADMIN: "Franquia", MANAGER: "Gerente", FRANCHISEE: "Franqueado", ATTENDANT: "Atendimento",
};

const inicioDoDia = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const fimDoDia = (d: Date) => { const x = new Date(d); x.setHours(23, 59, 59, 999); return x; };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const deYmd = (s: string) => { const [a, m, d] = s.split("-").map(Number); return new Date(a, m - 1, d); };

function rotuloDia(iso: string): string {
  const d = inicioDoDia(new Date(iso));
  const hoje = inicioDoDia(new Date());
  const diff = Math.round((hoje.getTime() - d.getTime()) / 86_400_000);
  if (diff === 0) return "Hoje";
  if (diff === 1) return "Ontem";
  const txt = d.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long", ...(d.getFullYear() !== hoje.getFullYear() ? { year: "numeric" } : {}) });
  return txt.charAt(0).toUpperCase() + txt.slice(1);
}

const iniciais = (nome: string | null) => (nome ?? "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?";

const Avatar: React.FC<{ nome: string | null; foto: string | null }> = ({ nome, foto }) => {
  const [erro, setErro] = useState(false);
  return foto && !erro ? (
    <img src={foto} alt="" onError={() => setErro(true)} className="h-5 w-5 rounded-full object-cover ring-1 ring-neutral-700" />
  ) : (
    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-neutral-800 text-[9px] font-bold text-neutral-300 ring-1 ring-neutral-700">{iniciais(nome)}</span>
  );
};

const Autor: React.FC<{ ator: AtividadeMotorista["ator"] }> = ({ ator }) => {
  if (ator.tipo === "SISTEMA") return <span className="inline-flex items-center gap-1"><Bot size={12} /> Automático</span>;
  if (ator.tipo === "MOTORISTA") return <span className="inline-flex items-center gap-1"><Smartphone size={12} /> Pelo motorista no app</span>;
  return (
    <span className="inline-flex items-center gap-1">
      <UserCog size={12} /> {ator.nome ?? "Usuário do painel"}
      {ator.papel && <span className="text-neutral-600">· {PAPEIS[ator.papel] ?? ator.papel}</span>}
    </span>
  );
};

const ItemAtividade: React.FC<{ a: AtividadeMotorista; mostrarCidade: boolean }> = ({ a, mostrarCidade }) => {
  const g = GRUPOS[a.grupo] ?? GRUPOS.OUTROS;
  const cor = ACOES_ALERTA.has(a.tipo) ? "#F87171" : ACOES_POSITIVAS.has(a.tipo) ? "#34D399" : g.cor;
  const hora = new Date(a.data).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return (
    <li className="group relative flex gap-3 rounded-xl px-3 py-3 transition-colors hover:bg-neutral-800/40">
      <span
        className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
        style={{ backgroundColor: `${cor}1A`, color: cor, boxShadow: `inset 0 0 0 1px ${cor}33` }}
      >
        {ACOES_ALERTA.has(a.tipo) ? <AlertTriangle size={15} /> : g.icon}
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          <p className="text-sm font-semibold text-white">{a.rotulo}</p>
          <time dateTime={a.data} title={new Date(a.data).toLocaleString("pt-BR")} className="text-xs tabular-nums text-neutral-500">{hora}</time>
        </div>
        {a.descricao && a.descricao !== a.rotulo && <p className="mt-0.5 text-sm text-neutral-400">{a.descricao}</p>}
        {a.motivo && (
          <p className="mt-1.5 rounded-lg border-l-2 border-neutral-600 bg-neutral-800/50 px-2.5 py-1.5 text-xs text-neutral-300">
            <span className="text-neutral-500">Motivo:</span> {a.motivo}
          </p>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-neutral-500">
          {a.motoristaId && a.motoristaNome ? (
            <Link to={`/motoristas/${a.motoristaId}`} className="inline-flex items-center gap-1.5 font-medium text-neutral-300 hover:text-[#3C82FF]">
              <Avatar nome={a.motoristaNome} foto={a.motoristaFoto} />
              {a.motoristaNome}
            </Link>
          ) : a.motoristaId ? (
            // Cadastro já excluído: o evento continua no histórico, sem link para uma ficha que não existe.
            <span className="inline-flex items-center gap-1.5 italic text-neutral-500" title="Este cadastro foi excluído">
              <Avatar nome={null} foto={null} />
              Motorista excluído
            </span>
          ) : null}
          {mostrarCidade && a.cidade && (
            <span className="inline-flex items-center gap-1 rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[11px] text-neutral-400">
              <MapPin size={11} /> {a.cidade}
            </span>
          )}
          <Autor ator={a.ator} />
        </div>
      </div>
    </li>
  );
};

const Esqueleto: React.FC = () => (
  <ul className="space-y-1 p-2" aria-hidden>
    {Array.from({ length: 6 }).map((_, i) => (
      <li key={i} className="flex animate-pulse gap-3 px-3 py-3">
        <span className="h-9 w-9 rounded-xl bg-neutral-800" />
        <div className="flex-1 space-y-2 py-0.5">
          <div className="h-3.5 w-1/3 rounded bg-neutral-800" />
          <div className="h-3 w-2/3 rounded bg-neutral-800/70" />
          <div className="h-3 w-1/4 rounded bg-neutral-800/50" />
        </div>
      </li>
    ))}
  </ul>
);

const HistoricoAtividades: React.FC = () => {
  const rede = useRedeVisao();
  const visaoRede = !rede.tenantId;

  const [hoje] = useState(() => ymd(new Date()));
  const [periodo, setPeriodo] = useState<Periodo>("7D");
  const [deCustom, setDeCustom] = useState(() => ymd(new Date(Date.now() - 6 * 86_400_000)));
  const [ateCustom, setAteCustom] = useState(() => ymd(new Date()));
  const [buscaTexto, setBuscaTexto] = useState("");
  const [busca, setBusca] = useState("");
  const [grupo, setGrupo] = useState<GrupoAtividade | undefined>(undefined);
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(25);
  const [resultado, setResultado] = useState<PaginaAtividades | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // Busca com debounce: só consulta o servidor 400 ms depois da última tecla.
  useEffect(() => {
    const t = setTimeout(() => { setBusca(buscaTexto.trim()); setPagina(1); }, 400);
    return () => clearTimeout(t);
  }, [buscaTexto]);

  // Janela em datas de calendário (estáveis no dia) — o "até agora" fica com o
  // servidor, então a chave do carregamento não muda a cada render.
  const janela = useMemo((): { de?: string; ate?: string; invalida?: string } => {
    if (periodo !== "PERSONALIZADO") {
      const dias = DIAS_PERIODO[periodo];
      const de = deYmd(hoje); de.setDate(de.getDate() - (dias - 1));
      return { de: inicioDoDia(de).toISOString() };
    }
    if (!deCustom || !ateCustom) return { invalida: "Informe as duas datas." };
    const de = inicioDoDia(deYmd(deCustom));
    const ate = fimDoDia(deYmd(ateCustom));
    if (de > ate) return { invalida: "A data inicial precisa ser anterior à final." };
    if (ate.getTime() - de.getTime() > MAX_DIAS * 86_400_000) return { invalida: "O período máximo é de 1 ano." };
    return { de: de.toISOString(), ate: ate.toISOString() };
  }, [periodo, deCustom, ateCustom, hoje]);

  const { loading, recarregar } = useCarregamento((ativo) => {
    if (janela.invalida) return;
    return atividadesMotoristasService
      .listar({ tenantId: rede.tenantId, grupo, busca, de: janela.de, ate: janela.ate, page: pagina, limit: porPagina })
      .then((r) => { if (ativo()) { setResultado(r); setErro(null); } })
      .catch((e) => { if (ativo()) setErro(e?.response?.data?.message ?? "Não foi possível carregar o histórico."); });
  }, [rede.tenantId, grupo, busca, janela.de, janela.ate, janela.invalida, pagina, porPagina]);

  const mudar = <T,>(setter: (v: T) => void) => (v: T) => { setter(v); setPagina(1); };
  const temFiltro = periodo !== "7D" || !!busca || !!grupo;
  const limpar = () => { setPeriodo("7D"); setBuscaTexto(""); setBusca(""); setGrupo(undefined); setPagina(1); };

  const dias = useMemo(() => {
    const out: { chave: string; rotulo: string; itens: AtividadeMotorista[] }[] = [];
    for (const a of resultado?.data ?? []) {
      const chave = ymd(new Date(a.data));
      const ultimo = out[out.length - 1];
      if (ultimo?.chave === chave) ultimo.itens.push(a);
      else out.push({ chave, rotulo: rotuloDia(a.data), itens: [a] });
    }
    return out;
  }, [resultado]);

  const porGrupo = resultado?.resumo.porGrupo;
  const total = resultado?.meta.total ?? 0;
  const proximoPeriodo: Periodo | null = periodo === "HOJE" ? "7D" : periodo === "7D" ? "30D" : periodo === "30D" ? "90D" : null;

  const chip = (id: GrupoAtividade | undefined, label: string, qtd: number | undefined, icon?: React.ReactNode) => {
    const sel = grupo === id;
    return (
      <button
        key={id ?? "TUDO"}
        type="button"
        onClick={() => mudar(setGrupo)(id)}
        aria-pressed={sel}
        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
          sel ? "border-[#3C82FF] bg-[#3C82FF]/15 text-white" : "border-neutral-800 bg-neutral-900 text-neutral-400 hover:border-neutral-700 hover:text-neutral-200"
        }`}
      >
        {icon}
        {label}
        {qtd !== undefined && <span className={`tabular-nums ${sel ? "text-blue-200" : "text-neutral-500"}`}>{qtd.toLocaleString("pt-BR")}</span>}
      </button>
    );
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Histórico de Atividades"
        subtitle="O que aconteceu com os motoristas: cadastros, documentos, status, dados e categorias."
        back
        actions={
          <button
            type="button"
            onClick={() => void recarregar()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-neutral-200 transition hover:border-neutral-600 disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} /> Atualizar
          </button>
        }
      />
      <MotoristasTopNav />
      <RedeVisaoBar />

      <FilterBar columns={periodo === "PERSONALIZADO" ? 4 : 2} active={temFiltro} onClear={limpar}>
        <FilterField label="Período" icon={<Clock size={13} />}>
          <select value={periodo} onChange={(e) => mudar(setPeriodo)(e.target.value as Periodo)}>
            {PERIODOS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </FilterField>
        {periodo === "PERSONALIZADO" && (
          <>
            <FilterField label="De" icon={<CalendarDays size={13} />} chevron={false}>
              <input type="date" value={deCustom} max={ateCustom} onChange={(e) => mudar(setDeCustom)(e.target.value)} />
            </FilterField>
            <FilterField label="Até" icon={<CalendarDays size={13} />} chevron={false}>
              <input type="date" value={ateCustom} min={deCustom} max={ymd(new Date())} onChange={(e) => mudar(setAteCustom)(e.target.value)} />
            </FilterField>
          </>
        )}
        <FilterField label="Motorista" icon={<Search size={13} />} chevron={false}>
          <input
            type="search"
            value={buscaTexto}
            onChange={(e) => setBuscaTexto(e.target.value)}
            placeholder="Nome, e-mail ou telefone"
            maxLength={100}
          />
        </FilterField>
      </FilterBar>

      <div className="flex flex-wrap items-center gap-2">
        {chip(undefined, "Tudo", resultado?.resumo.totalPadrao)}
        {ORDEM_CHIPS.filter((g) => g !== "OUTROS" || (porGrupo?.OUTROS ?? 0) > 0 || grupo === "OUTROS").map((g) =>
          chip(g, GRUPOS[g].label, porGrupo?.[g], GRUPOS[g].icon))}
        <span className="mx-1 hidden h-5 w-px bg-neutral-800 sm:block" />
        {chip("ACESSOS", GRUPOS.ACESSOS.label, porGrupo?.ACESSOS, GRUPOS.ACESSOS.icon)}
      </div>

      <section className="overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-900">
        {janela.invalida ? (
          <p className="flex items-center justify-center gap-2 py-12 text-sm text-amber-300"><AlertTriangle size={15} /> {janela.invalida}</p>
        ) : erro ? (
          <div className="flex flex-col items-center gap-3 py-12 text-sm text-red-300">
            <p className="flex items-center gap-2"><AlertTriangle size={15} /> {erro}</p>
            <button type="button" onClick={() => void recarregar()} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:border-neutral-600">Tentar de novo</button>
          </div>
        ) : !resultado && loading ? (
          <Esqueleto />
        ) : total === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-neutral-800 text-neutral-500"><Clock size={20} /></span>
            <p className="text-sm font-semibold text-neutral-200">Nenhuma atividade neste período</p>
            <p className="max-w-sm text-xs text-neutral-500">
              {busca || grupo ? "Tente outro motorista ou outro tipo de evento." : "Nada foi registrado para os motoristas no período selecionado."}
            </p>
            <div className="flex gap-2">
              {proximoPeriodo && (
                <button type="button" onClick={() => mudar(setPeriodo)(proximoPeriodo)} className="rounded-lg border border-neutral-700 px-3 py-1.5 text-xs font-semibold text-neutral-200 hover:border-[#3C82FF]">
                  Ver {PERIODOS.find((p) => p.id === proximoPeriodo)?.label.toLowerCase()}
                </button>
              )}
              {temFiltro && (
                <button type="button" onClick={limpar} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold text-blue-400 hover:text-blue-300">
                  <X size={12} /> Limpar filtros
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className={`transition-opacity ${loading ? "opacity-60" : ""}`}>
            {dias.map((d) => (
              <div key={d.chave}>
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-neutral-800/80 bg-neutral-900/95 px-5 py-2 backdrop-blur">
                  <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-neutral-400">{d.rotulo}</h3>
                  <span className="text-[11px] tabular-nums text-neutral-600">{d.itens.length} {d.itens.length === 1 ? "evento" : "eventos"}</span>
                </div>
                <ul className="space-y-0.5 p-2">
                  {d.itens.map((a) => <ItemAtividade key={a.id} a={a} mostrarCidade={visaoRede} />)}
                </ul>
              </div>
            ))}
            <PaginacaoServidor
              pagina={pagina}
              total={total}
              porPagina={porPagina}
              onPagina={(p) => { setPagina(p); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              onPorPagina={mudar(setPorPagina)}
              rotulo={total === 1 ? "evento" : "eventos"}
              carregando={loading}
            />
          </div>
        )}
      </section>
    </div>
  );
};

export default HistoricoAtividades;
