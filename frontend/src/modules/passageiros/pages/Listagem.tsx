import React, { useCallback, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarDays, ChevronLeft, ChevronRight, Edit3, Eye, History, KeyRound, Mail, MapPin, MoreHorizontal, Phone, Plus, Search, ShieldX, Tag,
  Trash2, Users,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import { PAPEIS_DETALHE_PESSOA } from "../../../components/PerfilPessoa";
import { AlternarVisualizacao, AvatarPessoa, CardPessoa, InfoLinha, SeloAoVivo, useNovosCadastros, useVisualizacao } from "../../../components/ListaPessoas";
import { FilterBar, FilterField } from "../../../components/ui/filter-bar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import {
  bloquearPassageiro, listarPassageiros, Passageiro, PassageiroStatus, removerPassageiro,
} from "../../../services/passageiros.service";
import { disciplinaPassageirosService } from "../../../services/passageiros-mock.service";
import {
  PassageirosPageHeader, PassageirosTopNav, PassageiroStatusBadge, StarRating, MotivoDialog,
} from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useToast } from "../../../components/ui/toast";
import { useCarregamento } from "../../../hooks/useCarregamento";

const STATUS_FILTROS: { value: PassageiroStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "INATIVO", label: "Inativo" },
  { value: "BLOQUEADO", label: "Bloqueado" },
];

// Cor do card por situação — mesma família de cores do PassageiroStatusBadge.
const COR_STATUS: Partial<Record<PassageiroStatus, string>> = { ATIVO: "#00C896", PENDENTE: "#3C82FF", BLOQUEADO: "#EF4444" };
const corDoStatus = (s: PassageiroStatus) => COR_STATUS[s] ?? "#737373";

const POR_PAGINA = { lista: 10, cards: 6 } as const;

// Dia do cadastro no fuso local (antes usava toISOString, em UTC: um cadastro
// feito às 22h no Brasil "caía" no dia seguinte do filtro de data).
const diaLocal = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const PassageirosListagem: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  // Detalhes (GET /passageiros/:id) só para papéis de gestão — FRANCHISEE só lista (regra do backend).
  const podeVerDetalhes = PAPEIS_DETALHE_PESSOA.includes(String(user?.role ?? ""));
  const { toast } = useToast();
  const rede = useRedeVisao();
  const [visualizacao, setVisualizacao] = useVisualizacao();

  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [novos, setNovos] = useState<Set<string>>(new Set());

  const [busca, setBusca] = useState("");
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<PassageiroStatus | "TODOS">("TODOS");
  const [dataFiltro, setDataFiltro] = useState("");
  const [pagina, setPagina] = useState(1);

  const [acaoPassageiro, setAcaoPassageiro] = useState<Passageiro | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  // Só a busca mais recente é aplicada (troca de franquia com busca lenta em
  // andamento não deixa a resposta antiga sobrescrever a lista nova).
  const ultimaBusca = useRef(0);
  const buscar = useCallback(() => {
    const seq = ++ultimaBusca.current;
    return listarPassageiros({ tenantId: rede.tenantId, limit: 200 }).then((res) => {
      if (seq !== ultimaBusca.current) return null;
      setPassageiros(res.data); return res.data;
    });
  }, [rede.tenantId]);
  const { loading } = useCarregamento(() => buscar(), [buscar]);

  // Novo cadastro (app, painel ou Central de Atendimento): relê em segundo plano —
  // a API reaplica escopo de franquia/RBAC — e destaca os que entraram nesta tela.
  const { conectado } = useNovosCadastros("PASSAGEIRO", (ids) => {
    void buscar().then((lista) => {
      if (!lista) return;
      const visiveis = ids.filter((id) => lista.some((p) => p.id === id));
      if (!visiveis.length) return;
      setNovos((s) => new Set([...s, ...visiveis]));
      setTimeout(() => setNovos((s) => { const n = new Set(s); visiveis.forEach((id) => n.delete(id)); return n; }), 10000);
      toast({ variant: "success", title: visiveis.length === 1 ? "Novo passageiro cadastrado" : `${visiveis.length} novos passageiros cadastrados`, description: "A lista foi atualizada automaticamente." });
    });
  });

  const filtrados = useMemo(() => {
    return passageiros.filter((p) => {
      const texto = `${p.name} ${p.cpf ?? ""} ${p.phone ?? ""} ${p.email ?? ""}`.toLowerCase();
      if (busca && !texto.includes(busca.toLowerCase())) return false;
      if (cidadeFiltro && !(p.city ?? "").toLowerCase().includes(cidadeFiltro.toLowerCase())) return false;
      if (statusFiltro !== "TODOS" && p.status !== statusFiltro) return false;
      if (dataFiltro && diaLocal(p.createdAt) !== dataFiltro) return false;
      return true;
    });
  }, [passageiros, busca, cidadeFiltro, statusFiltro, dataFiltro]);

  const porPagina = POR_PAGINA[visualizacao];
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);

  const temFiltro = !!busca || !!cidadeFiltro || statusFiltro !== "TODOS" || !!dataFiltro;
  const limparFiltros = () => { setBusca(""); setCidadeFiltro(""); setStatusFiltro("TODOS"); setDataFiltro(""); setPagina(1); };
  const comPagina1 = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPagina(1); };

  const handleReenviarCredenciais = (p: Passageiro) => {
    toast({ variant: "success", title: "Credenciais reenviadas", description: `Enviadas para ${p.name} (${p.email}).` });
  };

  const handleExcluir = async (p: Passageiro) => {
    if (!window.confirm(`Deseja excluir o passageiro "${p.name}"? Esta ação não pode ser desfeita.`)) return;
    setProcessando(true);
    try {
      await removerPassageiro(p.id);
      setPassageiros((prev) => prev.filter((x) => x.id !== p.id));
      toast({ variant: "success", title: "Passageiro excluído", description: `${p.name} foi removido.` });
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Não foi possível excluir o passageiro." });
    } finally {
      setProcessando(false);
    }
  };

  const abrirAcao = (p: Passageiro, tipo: "BLOQUEAR" | "SUSPENDER") => {
    setAcaoPassageiro(p);
    setTipoAcao(tipo);
  };

  const confirmarAcao = async (motivo: string) => {
    if (!acaoPassageiro || !tipoAcao) return;
    const alvo = acaoPassageiro;
    if (tipoAcao === "BLOQUEAR") {
      const atualizado = await bloquearPassageiro(alvo.id, motivo).catch(() => null);
      if (atualizado) {
        setPassageiros((prev) => prev.map((p) => (p.id === atualizado.id ? atualizado : p)));
        toast({ variant: "success", title: "Passageiro bloqueado", description: `${alvo.name} — motivo registrado.` });
      } else {
        toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível bloquear o passageiro." });
      }
    } else {
      // Suspensão temporária: registra a ação disciplinar, que já aplica o
      // status real do cadastro (PassageiroStatus.INATIVO).
      const ok = await disciplinaPassageirosService.create({
        passageiroId: alvo.id, tipo: "SUSPENSAO",
        motivo, observacoes: "", dataInicial: new Date().toISOString().slice(0, 10), dataFinal: null,
      }).then(() => true).catch(() => false);
      if (ok) {
        setPassageiros((prev) => prev.map((p) => (p.id === alvo.id ? { ...p, status: "INATIVO" as PassageiroStatus, blockReason: motivo } : p)));
        toast({ variant: "success", title: "Passageiro suspenso", description: `${alvo.name} — registrado em Bloqueios e Suspensões.` });
      } else {
        toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível registrar a suspensão." });
      }
    }
  };

  const abrir = (p: Passageiro) => (podeVerDetalhes ? () => navigate(`/passageiros/${p.id}`) : undefined);

  const menuAcoes = (p: Passageiro) => (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={processando} aria-label={`Ações de ${p.name}`} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
        <MoreHorizontal size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8}>
        <DropdownMenuItem onClick={() => navigate(`/passageiros/${p.id}`)}><Eye size={16} /> Visualizar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/passageiros/${p.id}/editar`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
        <DropdownMenuItem onClick={() => handleReenviarCredenciais(p)}><KeyRound size={16} /> Reenviar Credenciais</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => abrirAcao(p, "SUSPENDER")}><ShieldX size={16} /> Suspender</DropdownMenuItem>
        <DropdownMenuItem onClick={() => abrirAcao(p, "BLOQUEAR")}><ShieldX size={16} /> Bloquear</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-rose-400" onClick={() => void handleExcluir(p)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const nome = (p: Passageiro) =>
    podeVerDetalhes
      ? <Link to={`/passageiros/${p.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-[#00C896] hover:underline">{p.name}</Link>
      : p.name;

  return (
    <div className="space-y-5 p-6 text-white">
      <PassageirosPageHeader
        title="Passageiros"
        subtitle="Gerencie o cadastro completo dos passageiros da rede."
        actions={
          <>
            <SeloAoVivo conectado={conectado} />
            <button onClick={() => navigate("/passageiros/novo")} className="inline-flex items-center gap-2 rounded-xl border border-[#0047DD] bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white shadow-[0_0_18px_-6px_#3C82FF] transition hover:bg-[#1A6BFF]">
              <Plus size={16} /> Novo Passageiro
            </button>
          </>
        }
      />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {/* FILTROS — todos na mesma linha (quebram só em telas menores) */}
      <FilterBar
        columns={4}
        accent="#00C896"
        active={temFiltro}
        onClear={limparFiltros}
        extra={<AlternarVisualizacao valor={visualizacao} onChange={(v) => { setVisualizacao(v); setPagina(1); }} />}
      >
        <FilterField label="Buscar" icon={<Search size={12} />} chevron={false}>
          <input value={busca} onChange={(e) => comPagina1(setBusca)(e.target.value)} placeholder="Nome, CPF, e-mail" />
        </FilterField>
        <FilterField label="Cidade" icon={<MapPin size={12} />} chevron={false}>
          <input value={cidadeFiltro} onChange={(e) => comPagina1(setCidadeFiltro)(e.target.value)} placeholder="Cidade" />
        </FilterField>
        <FilterField label="Status" icon={<Tag size={12} />}>
          <select value={statusFiltro} onChange={(e) => comPagina1(setStatusFiltro)(e.target.value as typeof statusFiltro)}>
            {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Data de cadastro" icon={<CalendarDays size={12} />} chevron={false}>
          <input type="date" value={dataFiltro} onChange={(e) => comPagina1(setDataFiltro)(e.target.value)} />
        </FilterField>
      </FilterBar>

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span className="flex items-center gap-1.5"><Users size={13} /> {filtrados.length} {filtrados.length === 1 ? "passageiro" : "passageiros"}{temFiltro ? ` de ${passageiros.length}` : ""}</span>
        {podeVerDetalhes && <span>Clique num passageiro para ver os detalhes</span>}
      </div>

      {loading ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-10 text-center text-sm text-neutral-500">Carregando passageiros...</div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-800 px-4 py-12 text-center text-sm text-neutral-400">
          Nenhum passageiro encontrado.
          {temFiltro && <button onClick={limparFiltros} className="ml-1 font-semibold text-[#3C82FF] hover:underline">Limpar filtros</button>}
        </div>
      ) : visualizacao === "cards" ? (
        /* CARDS */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {pageItems.map((p) => {
            const cor = corDoStatus(p.status);
            return (
              <CardPessoa
                key={p.id}
                cor={cor}
                novo={novos.has(p.id)}
                onAbrir={abrir(p)}
                rotuloAbrir={`Ver detalhes de ${p.name}`}
                acoes={menuAcoes(p)}
                topo={
                  <>
                    <AvatarPessoa url={p.profilePhotoUrl} nome={p.name} cor={cor} tamanho="lg" />
                    <div className="min-w-0 space-y-1">
                      <p className="line-clamp-2 break-words font-semibold leading-snug text-white">{nome(p)}</p>
                      <div className="flex flex-wrap items-center gap-2"><PassageiroStatusBadge status={p.status} /><StarRating value={p.rating} /></div>
                    </div>
                  </>
                }
                corpo={
                  <>
                    <InfoLinha icone={<Phone size={13} />} valor={p.phone} />
                    <InfoLinha icone={<Mail size={13} />} valor={p.email} />
                    <InfoLinha icone={<MapPin size={13} />} valor={p.city ? `${p.city}${p.state ? `/${p.state}` : ""}` : null} />
                  </>
                }
                rodape={
                  <>
                    <span className="flex items-center gap-1"><CalendarDays size={12} /> {new Date(p.createdAt).toLocaleDateString("pt-BR")}</span>
                    <span className="flex items-center gap-1"><History size={12} /> {p.totalRides} {p.totalRides === 1 ? "corrida" : "corridas"}</span>
                  </>
                }
              />
            );
          })}
        </div>
      ) : (
        /* LISTA */
        <div className="relative overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950 shadow-[0_16px_40px_-30px_#00C896]">
          <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px bg-gradient-to-r from-transparent via-[#00C896] to-transparent" />
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Passageiro</th>
                <th className="px-4 py-3">CPF</th>
                <th className="px-4 py-3">Telefone</th>
                <th className="px-4 py-3">Cidade</th>
                <th className="px-4 py-3">Última Corrida</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Cadastro</th>
                <th className="px-4 py-3"><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((p) => (
                <tr
                  key={p.id}
                  onClick={abrir(p)}
                  title={podeVerDetalhes ? "Ver detalhes do passageiro" : undefined}
                  className={`${podeVerDetalhes ? "cursor-pointer " : ""}border-b border-neutral-800 transition hover:bg-[#00C896]/[0.05] ${novos.has(p.id) ? "bg-emerald-500/10" : ""}`}
                >
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex items-center gap-3">
                      <span className="h-8 w-[3px] shrink-0 rounded-full" style={{ background: corDoStatus(p.status) }} aria-hidden="true" />
                      <AvatarPessoa url={p.profilePhotoUrl} nome={p.name} cor={corDoStatus(p.status)} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">
                          {nome(p)}
                          {novos.has(p.id) && <span className="ml-2 rounded-full bg-emerald-500 px-1.5 py-0.5 text-[9px] font-bold text-black">NOVO</span>}
                        </p>
                        <p className="truncate text-xs text-neutral-500">{p.email ?? "—"}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.cpf ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.phone ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.city ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.lastRideAt ? new Date(p.lastRideAt).toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><PassageiroStatusBadge status={p.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(p.createdAt).toLocaleDateString("pt-BR")}</td>
                  {/* Ações: o clique (inclusive no menu, que é portal) não abre os detalhes da linha. */}
                  <td className="px-4 py-2.5 align-middle" onClick={(e) => e.stopPropagation()}>{menuAcoes(p)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && filtrados.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
          <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} passageiros</span>
          <div className="flex gap-1.5">
            <button aria-label="Página anterior" onClick={() => setPagina((x) => Math.max(1, x - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
            <button aria-label="Próxima página" onClick={() => setPagina((x) => Math.min(totalPaginas, x + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
          </div>
        </div>
      )}

      <MotivoDialog
        open={!!acaoPassageiro}
        onOpenChange={(open) => { if (!open) { setAcaoPassageiro(null); setTipoAcao(null); } }}
        title={tipoAcao === "BLOQUEAR" ? `Bloquear ${acaoPassageiro?.name ?? ""}` : `Suspender ${acaoPassageiro?.name ?? ""}`}
        description="Informe o motivo — o passageiro poderá visualizar esta justificativa no aplicativo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Passageiro" : "Suspender Passageiro"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default PassageirosListagem;
