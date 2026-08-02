import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, ClipboardCheck, Edit3, Eye, KeyRound, MoreHorizontal, Plus, Search, ShieldX, Trash2, UserRound } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import {
  bloquearMotorista, listarMotoristas, Motorista, MotoristaStatus, removerMotorista, suspenderMotorista,
} from "../../../services/motoristas.service";
import { categoriasHabilitadasService, CategoriasHabilitadas } from "../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotoristaStatusBadge, StarRating, MotivoDialog } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useToast } from "../../../components/ui/toast";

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

const PAGE_SIZE = 10;

function situacaoDocumental(m: Motorista): typeof SITUACAO_DOC_FILTROS[number] {
  if (!m.cnhExpiry) return "Não informada";
  const hoje = new Date();
  const vencimento = new Date(m.cnhExpiry);
  const em30dias = new Date();
  em30dias.setDate(hoje.getDate() + 30);
  if (vencimento < hoje) return "Vencida";
  if (vencimento <= em30dias) return "Vencendo";
  return "Válida";
}

const MotoristasListagem: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const rede = useRedeVisao();
  const tenantId = rede.tenantId;

  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [categorias, setCategorias] = useState<CategoriasHabilitadas[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState("");
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<MotoristaStatus | "TODOS">("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState<typeof CATEGORIA_FILTROS[number]>("Todas");
  const [situacaoFiltro, setSituacaoFiltro] = useState<typeof SITUACAO_DOC_FILTROS[number]>("Todas");
  const [pagina, setPagina] = useState(1);

  const [acaoMotorista, setAcaoMotorista] = useState<Motorista | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      listarMotoristas({ tenantId, limit: 200 }),
      categoriasHabilitadasService.list(tenantId),
    ])
      .then(([res, cats]) => {
        setMotoristas(res.data);
        setCategorias(cats);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId]);

  const categoriaPorMotorista = useMemo(() => {
    const map = new Map<string, CategoriasHabilitadas>();
    categorias.forEach((c) => map.set(c.motoristaId, c));
    return map;
  }, [categorias]);

  const CATEGORIA_KEY: Record<string, keyof Omit<CategoriasHabilitadas, "motoristaId">> = {
    "Moto": "moto", "Econômico": "economico", "Executivo": "executivo", "SUV": "suv", "Táxi": "taxi",
  };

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

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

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

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader
        title="Motoristas"
        subtitle="Gerencie o cadastro completo dos motoristas da rede."
        actions={
          <button onClick={() => navigate("/motoristas/novo")} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">
            <Plus size={16} /> Novo Motorista
          </button>
        }
      />
      <MotoristasTopNav />
      <RedeVisaoBar />

      {/* FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-56">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Nome, CPF ou Telefone</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2 pl-8 pr-3 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input value={cidadeFiltro} onChange={(e) => { setCidadeFiltro(e.target.value); setPagina(1); }} placeholder="Cidade" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2 pl-8 pr-3 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-full space-y-1.5 sm:w-36">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value as typeof categoriaFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {CATEGORIA_FILTROS.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-44">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Situação Documental</label>
            <select value={situacaoFiltro} onChange={(e) => { setSituacaoFiltro(e.target.value as typeof situacaoFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {SITUACAO_DOC_FILTROS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* TABELA */}
      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Foto</th>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">CPF</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Cidade</th>
              <th className="px-4 py-3">Avaliação</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">Carregando motoristas...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-400">Nenhum motorista encontrado.</td></tr>
            ) : (
              pageItems.map((m) => (
                <tr key={m.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2 align-middle">
                    {m.profilePhotoUrl ? (
                      <img src={m.profilePhotoUrl} alt={m.name} className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={16} /></div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{m.name}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{m.cpf}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{m.phone ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{m.city ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><StarRating value={m.rating} /></td>
                  <td className="px-4 py-2.5 align-middle"><MotoristaStatusBadge status={m.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(m.createdAt).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <DropdownMenu>
                      <DropdownMenuTrigger disabled={processando} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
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
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} motoristas</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>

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
