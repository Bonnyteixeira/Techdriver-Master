import React, { useCallback, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Edit3, Eye, FileBadge, KeyRound, Layers, MapPin, MoreHorizontal, Phone, Plus,
  Search, ShieldX, Tag, Trash2, Users,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { PAPEIS_DETALHE_PESSOA } from "../../../components/PerfilPessoa";
import { AlternarVisualizacao, AvatarPessoa, CardPessoa, InfoLinha, SeloAoVivo, useNovosCadastros, useVisualizacao } from "../../../components/ListaPessoas";
import { FilterBar, FilterField } from "../../../components/ui/filter-bar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import {
  bloquearMotorista, listarMotoristas, Motorista, MotoristaStatus, removerMotorista, suspenderMotorista,
} from "../../../services/motoristas.service";
import { categoriasHabilitadasService, CategoriasHabilitadas } from "../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, StarRating, MotivoDialog } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useToast } from "../../../components/ui/toast";
import { useCarregamento } from "../../../hooks/useCarregamento";

const STATUS_FILTROS: { value: MotoristaStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "EM_ANALISE", label: "Em Análise" },
  { value: "SUSPENSO", label: "Suspenso" },
  { value: "BLOQUEADO", label: "Bloqueado" },
  { value: "INATIVO", label: "Inativo" },
];

const CATEGORIA_FILTROS = ["Todas", "Moto", "Econômico", "Executivo", "SUV", "Táxi"] as const;
const SITUACAO_DOC_FILTROS = ["Todas", "Válida", "Vencendo", "Vencida", "Não informada"] as const;
const CATEGORIA_KEY: Record<string, keyof Omit<CategoriasHabilitadas, "motoristaId">> = {
  "Moto": "moto", "Econômico": "economico", "Executivo": "executivo", "SUV": "suv", "Táxi": "taxi",
};

// Cor do card por situação — mesma família de cores do MotoristaStatusBadge.
const COR_STATUS: Partial<Record<MotoristaStatus, string>> = {
  ATIVO: "#00C896", EM_ANALISE: "#3C82FF", DOCUMENTACAO_PENDENTE: "#F97316", AGUARDANDO_CORRECAO: "#A855F7",
  SUSPENSO: "#F59E0B", BLOQUEADO: "#EF4444", REPROVADO: "#EF4444",
};
const corDoStatus = (s: MotoristaStatus) => COR_STATUS[s] ?? "#737373";

// No máximo 6 por página nos dois modos (decisão de produto).
const POR_PAGINA = { lista: 6, cards: 6 } as const;

// Datas de vencimento da CNH chegam como "AAAA-MM-DD"; compara no fuso local
// (new Date("AAAA-MM-DD") é meia-noite UTC e vencia um dia antes no Brasil).
const hojeISO = () => { const h = new Date(); return `${h.getFullYear()}-${String(h.getMonth() + 1).padStart(2, "0")}-${String(h.getDate()).padStart(2, "0")}`; };
function situacaoDocumental(m: Motorista): typeof SITUACAO_DOC_FILTROS[number] {
  if (!m.cnhExpiry) return "Não informada";
  const venc = m.cnhExpiry.slice(0, 10);
  const em30 = new Date(); em30.setDate(em30.getDate() + 30);
  const em30ISO = `${em30.getFullYear()}-${String(em30.getMonth() + 1).padStart(2, "0")}-${String(em30.getDate()).padStart(2, "0")}`;
  if (venc < hojeISO()) return "Vencida";
  if (venc <= em30ISO) return "Vencendo";
  return "Válida";
}
const COR_SITUACAO: Record<string, string> = { "Válida": "text-emerald-400", "Vencendo": "text-amber-300", "Vencida": "text-rose-400", "Não informada": "text-neutral-500" };

const MotoristasListagem: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Detalhes (GET /motoristas/:id) só para papéis de gestão — FRANCHISEE só lista (regra do backend).
  const podeVerDetalhes = PAPEIS_DETALHE_PESSOA.includes(String(user?.role ?? ""));
  const { toast } = useToast();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;
  const [visualizacao, setVisualizacao] = useVisualizacao();

  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [categorias, setCategorias] = useState<CategoriasHabilitadas[]>([]);
  const [novos, setNovos] = useState<Set<string>>(new Set());

  const [busca, setBusca] = useState("");
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<MotoristaStatus | "TODOS">("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState<typeof CATEGORIA_FILTROS[number]>("Todas");
  const [situacaoFiltro, setSituacaoFiltro] = useState<typeof SITUACAO_DOC_FILTROS[number]>("Todas");
  const [pagina, setPagina] = useState(1);

  const [acaoMotorista, setAcaoMotorista] = useState<Motorista | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  // Só a busca mais recente é aplicada: trocando de franquia com uma busca lenta
  // em andamento (ex.: "Toda a Rede"), a resposta antiga chegava por último e
  // sobrescrevia a lista nova (mostrava 0 ou motoristas de outra franquia).
  const ultimaBusca = useRef(0);
  const buscar = useCallback(() => {
    const seq = ++ultimaBusca.current;
    return Promise.all([
      listarMotoristas({ tenantId, limit: 200 }),
      categoriasHabilitadasService.list(tenantId),
    ]).then(([res, cats]) => {
      if (seq !== ultimaBusca.current) return null;
      setMotoristas(res.data); setCategorias(cats); return res.data;
    });
  }, [tenantId]);

  const { loading } = useCarregamento(() => buscar(), [buscar]);

  // Novo cadastro (painel, app ou Central): relê a lista em segundo plano — a API
  // reaplica escopo de franquia/RBAC — e destaca os que entraram nesta tela.
  const { conectado } = useNovosCadastros("MOTORISTA", (ids) => {
    void buscar().then((lista) => {
      if (!lista) return;
      const visiveis = ids.filter((id) => lista.some((m) => m.id === id));
      if (!visiveis.length) return; // cadastro de outra franquia que não está nesta visão
      setNovos((s) => new Set([...s, ...visiveis]));
      setTimeout(() => setNovos((s) => { const n = new Set(s); visiveis.forEach((id) => n.delete(id)); return n; }), 10000);
      toast({ variant: "success", title: visiveis.length === 1 ? "Novo motorista cadastrado" : `${visiveis.length} novos motoristas cadastrados`, description: "A lista foi atualizada automaticamente." });
    });
  });

  const categoriaPorMotorista = useMemo(() => {
    const map = new Map<string, CategoriasHabilitadas>();
    categorias.forEach((c) => map.set(c.motoristaId, c));
    return map;
  }, [categorias]);

  const filtrados = useMemo(() => {
    return motoristas.filter((m) => {
      const texto = `${m.name} ${m.cpf} ${m.phone ?? ""} ${m.city ?? ""}`.toLowerCase();
      if (busca && !texto.includes(busca.toLowerCase())) return false;
      if (cidadeFiltro && !(m.city ?? "").toLowerCase().includes(cidadeFiltro.toLowerCase())) return false;
      if (statusFiltro !== "TODOS" && m.status !== statusFiltro) return false;
      if (categoriaFiltro !== "Todas") {
        const cat = categoriaPorMotorista.get(m.id);
        if (!cat || !cat[CATEGORIA_KEY[categoriaFiltro]]) return false;
      }
      if (situacaoFiltro !== "Todas" && situacaoDocumental(m) !== situacaoFiltro) return false;
      return true;
    });
  }, [motoristas, busca, cidadeFiltro, statusFiltro, categoriaFiltro, situacaoFiltro, categoriaPorMotorista]);

  const porPagina = POR_PAGINA[visualizacao];
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);

  const temFiltro = !!busca || !!cidadeFiltro || statusFiltro !== "TODOS" || categoriaFiltro !== "Todas" || situacaoFiltro !== "Todas";
  const limparFiltros = () => { setBusca(""); setCidadeFiltro(""); setStatusFiltro("TODOS"); setCategoriaFiltro("Todas"); setSituacaoFiltro("Todas"); setPagina(1); };
  const comPagina1 = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPagina(1); };

  const categoriasDe = (id: string) => {
    const c = categoriaPorMotorista.get(id);
    if (!c) return null;
    return Object.entries(CATEGORIA_KEY).filter(([, k]) => c[k]).map(([rot]) => rot).join(", ") || null;
  };

  const handleReenviarCredenciais = (m: Motorista) => {
    toast({ variant: "success", title: "Credenciais reenviadas", description: `Enviadas para ${m.name} (${m.email}).` });
  };

  const handleExcluir = async (m: Motorista) => {
    if (!window.confirm(`Deseja excluir o motorista "${m.name}"? Esta ação não pode ser desfeita.`)) return;
    setProcessando(true);
    try {
      await removerMotorista(m.id);
      setMotoristas((prev) => prev.filter((x) => x.id !== m.id));
      toast({ variant: "success", title: "Motorista excluído", description: `${m.name} foi removido.` });
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Não foi possível excluir o motorista." });
    } finally {
      setProcessando(false);
    }
  };

  const abrirAcao = (m: Motorista, tipo: "BLOQUEAR" | "SUSPENDER") => {
    setAcaoMotorista(m);
    setTipoAcao(tipo);
  };

  const confirmarAcao = async (motivo: string) => {
    if (!acaoMotorista || !tipoAcao) return;
    const alvo = acaoMotorista;
    const atualizado = tipoAcao === "BLOQUEAR"
      ? await bloquearMotorista(alvo.id, motivo).catch(() => null)
      : await suspenderMotorista(alvo.id, motivo).catch(() => null);
    if (atualizado) {
      setMotoristas((prev) => prev.map((m) => (m.id === atualizado.id ? atualizado : m)));
      toast({ variant: "success", title: tipoAcao === "BLOQUEAR" ? "Motorista bloqueado" : "Motorista suspenso", description: `${alvo.name} — motivo registrado.` });
    } else {
      toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível atualizar o status do motorista." });
    }
  };

  const abrir = (m: Motorista) => (podeVerDetalhes ? () => navigate(`/motoristas/${m.id}`) : undefined);

  const menuAcoes = (m: Motorista) => (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={processando} aria-label={`Ações de ${m.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
        <MoreHorizontal size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8}>
        <DropdownMenuItem onClick={() => navigate(`/motoristas/${m.id}`)}><Eye size={16} /> Visualizar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/motoristas/aprovacoes/${m.id}`)}><ClipboardCheck size={16} /> Analisar Cadastro</DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/motoristas/${m.id}/editar`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleReenviarCredenciais(m)}><KeyRound size={16} /> Reenviar Credenciais</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => abrirAcao(m, "SUSPENDER")}><ShieldX size={16} /> Suspender</DropdownMenuItem>
        <DropdownMenuItem onClick={() => abrirAcao(m, "BLOQUEAR")}><ShieldX size={16} /> Bloquear</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-rose-400" onClick={() => void handleExcluir(m)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const nome = (m: Motorista) =>
    podeVerDetalhes
      ? <Link to={`/motoristas/${m.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-[#3C82FF] hover:underline">{m.name}</Link>
      : m.name;

  return (
    <div className="space-y-5 p-6 text-white">
      <MotoristasPageHeader
        title="Motoristas"
        subtitle="Gerencie o cadastro completo dos motoristas da rede."
        actions={
          <>
            <SeloAoVivo conectado={conectado} />
            <button onClick={() => navigate("/motoristas/novo")} className="inline-flex items-center gap-2 rounded-xl border border-[#0047DD] bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF]">
              <Plus size={16} /> Novo Motorista
            </button>
          </>
        }
      />
      <MotoristasTopNav />
      <RedeVisaoBar />

      {/* FILTROS — todos na mesma linha (quebram só em telas menores) */}
      <FilterBar
        columns={5}
        accent="#3C82FF"
        active={temFiltro}
        onClear={limparFiltros}
        extra={<AlternarVisualizacao valor={visualizacao} onChange={(v) => { setVisualizacao(v); setPagina(1); }} />}
      >
        <FilterField label="Buscar" icon={<Search size={12} />} chevron={false}>
          <input value={busca} onChange={(e) => comPagina1(setBusca)(e.target.value)} placeholder="Nome, CPF, telefone" />
        </FilterField>
        <FilterField label="Cidade" icon={<MapPin size={12} />} chevron={false}>
          <input value={cidadeFiltro} onChange={(e) => comPagina1(setCidadeFiltro)(e.target.value)} placeholder="Cidade" />
        </FilterField>
        <FilterField label="Categoria" icon={<Layers size={12} />}>
          <select value={categoriaFiltro} onChange={(e) => comPagina1(setCategoriaFiltro)(e.target.value as typeof categoriaFiltro)}>
            {CATEGORIA_FILTROS.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </FilterField>
        <FilterField label="Status" icon={<Tag size={12} />}>
          <select value={statusFiltro} onChange={(e) => comPagina1(setStatusFiltro)(e.target.value as typeof statusFiltro)}>
            {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Situação da CNH" icon={<FileBadge size={12} />}>
          <select value={situacaoFiltro} onChange={(e) => comPagina1(setSituacaoFiltro)(e.target.value as typeof situacaoFiltro)}>
            {SITUACAO_DOC_FILTROS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </FilterField>
      </FilterBar>

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span className="flex items-center gap-1.5"><Users size={13} /> {filtrados.length} {filtrados.length === 1 ? "motorista" : "motoristas"}{temFiltro ? ` de ${motoristas.length}` : ""}</span>
        {podeVerDetalhes && <span>Clique num motorista para ver os detalhes</span>}
      </div>

      {loading ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-10 text-center text-sm text-neutral-500">Carregando motoristas...</div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-800 px-4 py-12 text-center text-sm text-neutral-400">
          Nenhum motorista encontrado.
          {temFiltro && <button onClick={limparFiltros} className="ml-1 font-semibold text-[#3C82FF] hover:underline">Limpar filtros</button>}
        </div>
      ) : visualizacao === "cards" ? (
        /* CARDS */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {pageItems.map((m) => {
            const cor = corDoStatus(m.status);
            const sit = situacaoDocumental(m);
            return (
              <CardPessoa
                key={m.id}
                cor={cor}
                novo={novos.has(m.id)}
                onAbrir={abrir(m)}
                rotuloAbrir={`Ver detalhes de ${m.name}`}
                acoes={menuAcoes(m)}
                topo={
                  <>
                    <AvatarPessoa url={m.profilePhotoUrl} nome={m.name} cor={cor} tamanho="lg" />
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 break-words font-semibold leading-snug text-white">{nome(m)}</p>
                      <div className="flex flex-wrap items-center gap-2"><MotoristaStatusBadge status={m.status} /><StarRating value={m.rating} /></div>
                    </div>
                  </>
                }
                corpo={
                  <>
                    <InfoLinha icone={<Phone size={13} />} valor={m.phone} />
                    <InfoLinha icone={<MapPin size={13} />} valor={m.city ? `${m.city}${m.state ? `/${m.state}` : ""}` : null} />
                    <InfoLinha icone={<Layers size={13} />} valor={categoriasDe(m.id)} />
                  </>
                }
                rodape={
                  <>
                    <span className="flex items-center gap-1"><CalendarDays size={12} /> {new Date(m.createdAt).toLocaleDateString("pt-BR")}</span>
                    <span className={`flex items-center gap-1 font-semibold ${COR_SITUACAO[sit]}`}><FileBadge size={12} /> CNH {sit.toLowerCase()}</span>
                  </>
                }
              />
            );
          })}
        </div>
      ) : (
        /* LISTA */
        <div className="relative overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950 shadow-[0_16px_40px_-30px_#3C82FF]">
          <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-[#3C82FF] to-transparent" />
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Motorista</th>
                <th className="px-4 py-3">CPF</th>
                <th className="px-4 py-3">Telefone</th>
                <th className="px-4 py-3">Cidade</th>
                <th className="px-4 py-3">Avaliação</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">CNH</th>
                <th className="px-4 py-3">Cadastro</th>
                <th className="px-4 py-3"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((m) => {
                const sit = situacaoDocumental(m);
                return (
                  <tr
                    key={m.id}
                    onClick={abrir(m)}
                    title={podeVerDetalhes ? "Ver detalhes do motorista" : undefined}
                    className={`${podeVerDetalhes ? "cursor-pointer " : ""}border-b border-neutral-800 transition hover:bg-[#0055FF]/[0.06] ${novos.has(m.id) ? "bg-emerald-500/10" : ""}`}
                  >
                    <td className="px-4 py-2.5 align-middle">
                      <div className="flex items-center gap-3">
                        <span className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: corDoStatus(m.status) }} aria-hidden="true" />
                        <AvatarPessoa url={m.profilePhotoUrl} nome={m.name} cor={corDoStatus(m.status)} />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">
                            {nome(m)}
                            {novos.has(m.id) && <span className="ml-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-black">NOVO</span>}
                          </p>
                          <p className="truncate text-xs text-neutral-500">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{m.cpf}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{m.phone ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-300">{m.city ?? "—"}</td>
                    <td className="px-4 py-2.5 align-middle"><StarRating value={m.rating} /></td>
                    <td className="px-4 py-2.5 align-middle"><MotoristaStatusBadge status={m.status} /></td>
                    <td className={`px-4 py-2.5 align-middle text-xs font-semibold ${COR_SITUACAO[sit]}`}>{sit}</td>
                    <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(m.createdAt).toLocaleDateString("pt-BR")}</td>
                    {/* Ações: o clique (inclusive no menu, que é portal) não abre os detalhes da linha. */}
                    <td className="px-4 py-2.5 align-middle" onClick={(e) => e.stopPropagation()}>{menuAcoes(m)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtrados.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
          <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} motoristas</span>
          <div className="flex gap-1.5">
            <button aria-label="Página anterior" onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
            <button aria-label="Próxima página" onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
          </div>
        </div>
      )}

      <MotivoDialog
        open={!!acaoMotorista}
        onOpenChange={(open) => { if (!open) { setAcaoMotorista(null); setTipoAcao(null); } }}
        title={tipoAcao === "BLOQUEAR" ? `Bloquear ${acaoMotorista?.name ?? ""}` : `Suspender ${acaoMotorista?.name ?? ""}`}
        description="Informe o motivo — o motorista poderá visualizar esta justificativa no aplicativo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Motorista" : "Suspender Motorista"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default MotoristasListagem;
