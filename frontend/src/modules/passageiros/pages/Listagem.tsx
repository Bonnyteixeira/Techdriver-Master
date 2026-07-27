import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight, Edit3, Eye, KeyRound, MoreHorizontal, Plus, Search, ShieldX, Trash2, UserRound } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import {
  bloquearPassageiro, listarPassageiros, Passageiro, PassageiroStatus, removerPassageiro,
} from "../../../services/passageiros.service";
import { disciplinaPassageirosService } from "../../../services/passageiros-mock.service";
import {
  PassageirosPageHeader, PassageirosTopNav, PassageiroStatusBadge, MotivoDialog,
} from "../components/shared";
import VisualizarPassageiroModal from "../components/VisualizarPassageiroModal";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useToast } from "../../../components/ui/toast";

const STATUS_FILTROS: { value: PassageiroStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "INATIVO", label: "Inativo" },
  { value: "BLOQUEADO", label: "Bloqueado" },
];

const PAGE_SIZE = 10;

const PassageirosListagem: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const rede = useRedeVisao();

  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState("");
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [statusFiltro, setStatusFiltro] = useState<PassageiroStatus | "TODOS">("TODOS");
  const [dataFiltro, setDataFiltro] = useState("");
  const [pagina, setPagina] = useState(1);

  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);
  const [acaoPassageiro, setAcaoPassageiro] = useState<Passageiro | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  const load = () => {
    setLoading(true);
    listarPassageiros({ tenantId: rede.tenantId, limit: 200 }).then((res) => setPassageiros(res.data)).finally(() => setLoading(false));
  };

  useEffect(load, [rede.tenantId]);

  const filtrados = useMemo(() => {
    return passageiros.filter((p) => {
      const texto = `${p.name} ${p.cpf ?? ""} ${p.phone ?? ""} ${p.email}`.toLowerCase();
      if (busca && !texto.includes(busca.toLowerCase())) return false;
      if (cidadeFiltro && !(p.city ?? "").toLowerCase().includes(cidadeFiltro.toLowerCase())) return false;
      if (statusFiltro !== "TODOS" && p.status !== statusFiltro) return false;
      if (dataFiltro && new Date(p.createdAt).toISOString().slice(0, 10) !== dataFiltro) return false;
      return true;
    });
  }, [passageiros, busca, cidadeFiltro, statusFiltro, dataFiltro]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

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

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader
        title="Passageiros"
        subtitle="Gerencie o cadastro completo dos passageiros da rede."
        actions={<button onClick={() => navigate("/passageiros/novo")} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Passageiro</button>}
      />
      <PassageirosTopNav />
      <RedeVisaoBar />

      {/* FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-56">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Nome, CPF, Telefone ou E-mail</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2 pl-8 pr-3 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Cidade</label>
            <input value={cidadeFiltro} onChange={(e) => { setCidadeFiltro(e.target.value); setPagina(1); }} placeholder="Cidade" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Data Cadastro</label>
            <input type="date" value={dataFiltro} onChange={(e) => { setDataFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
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
              <th className="px-4 py-3">E-mail</th>
              <th className="px-4 py-3">Cidade</th>
              <th className="px-4 py-3">Última Corrida</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-500">Carregando passageiros...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-400">Nenhum passageiro encontrado.</td></tr>
            ) : pageItems.map((p) => {
              const ultimaCorrida = p.lastRideAt ?? null;
              return (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2 align-middle">
                    {p.profilePhotoUrl ? (
                      <img src={p.profilePhotoUrl} alt={p.name} className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-neutral-800 text-neutral-500"><UserRound size={16} /></div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{p.name}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.cpf ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.phone ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.email}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{p.city ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{ultimaCorrida ? new Date(ultimaCorrida).toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><PassageiroStatusBadge status={p.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(p.createdAt).toLocaleDateString("pt-BR")}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <DropdownMenu>
                      <DropdownMenuTrigger disabled={processando} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                        <MoreHorizontal size={16} />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" sideOffset={8}>
                        <DropdownMenuItem onClick={() => setVisualizandoId(p.id)}><Eye size={16} /> Visualizar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => navigate(`/passageiros/${p.id}/editar`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleReenviarCredenciais(p)}><KeyRound size={16} /> Reenviar Credenciais</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => abrirAcao(p, "SUSPENDER")}><ShieldX size={16} /> Suspender</DropdownMenuItem>
                        <DropdownMenuItem onClick={() => abrirAcao(p, "BLOQUEAR")}><ShieldX size={16} /> Bloquear</DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem className="text-rose-400" onClick={() => void handleExcluir(p)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} passageiros</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>

      <VisualizarPassageiroModal passageiroId={visualizandoId} onClose={() => setVisualizandoId(null)} />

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
