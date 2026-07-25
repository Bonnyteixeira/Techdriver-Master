import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Car, ChevronLeft, ChevronRight, Edit3, Eye, MoreHorizontal, Plus, Search, ShieldX, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { bloquearVeiculo, listarVeiculos, removerVeiculo, Veiculo, VeiculoCategoria, VeiculoStatus } from "../../../services/veiculos.service";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { disciplinaVeiculoService } from "../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, VeiculoStatusBadge, MotivoDialog } from "../components/shared";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import VisualizarVeiculoModal from "../components/VisualizarVeiculoModal";
import { useToast } from "../../../components/ui/toast";
import GlobalHelp from "../../../components/help/GlobalHelp";

const STATUS_FILTROS: { value: VeiculoStatus | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "ATIVO", label: "Ativo" },
  { value: "INATIVO", label: "Inativo" },
  { value: "EM_MANUTENCAO", label: "Em Manutenção" },
  { value: "BLOQUEADO", label: "Bloqueado" },
];

const CATEGORIA_FILTROS: { value: VeiculoCategoria | "TODAS"; label: string }[] = [
  { value: "TODAS", label: "Todas" },
  { value: "ECONOMICO", label: "Econômico" },
  { value: "CONFORTO", label: "Conforto" },
  { value: "PREMIUM", label: "Premium" },
  { value: "SUV", label: "SUV" },
  { value: "VAN", label: "Van" },
  { value: "MOTO", label: "Moto" },
];

const PAGE_SIZE = 10;

const VeiculosListagem: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const rede = useRedeVisao();

  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [loading, setLoading] = useState(true);

  const [busca, setBusca] = useState("");
  const [anoFiltro, setAnoFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [statusFiltro, setStatusFiltro] = useState<VeiculoStatus | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);

  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);
  const [acaoVeiculo, setAcaoVeiculo] = useState<Veiculo | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  const load = () => {
    setLoading(true);
    Promise.all([
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([resV, resM]) => { setVeiculos(resV.data); setMotoristas(resM.data); }).finally(() => setLoading(false));
  };

  useEffect(load, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);

  const filtrados = useMemo(() => {
    return veiculos.filter((v) => {
      const texto = `${v.placa} ${v.marca} ${v.modelo}`.toLowerCase();
      if (busca && !texto.includes(busca.toLowerCase())) return false;
      if (anoFiltro && String(v.ano) !== anoFiltro) return false;
      if (categoriaFiltro !== "TODAS" && v.categoria !== categoriaFiltro) return false;
      if (statusFiltro !== "TODOS" && v.status !== statusFiltro) return false;
      return true;
    });
  }, [veiculos, busca, anoFiltro, categoriaFiltro, statusFiltro]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const handleExcluir = async (v: Veiculo) => {
    if (!window.confirm(`Deseja excluir o veículo "${v.placa}"? Esta ação não pode ser desfeita.`)) return;
    setProcessando(true);
    try {
      await removerVeiculo(v.id);
      setVeiculos((prev) => prev.filter((x) => x.id !== v.id));
      toast({ variant: "success", title: "Veículo excluído", description: `${v.placa} foi removido.` });
    } catch {
      toast({ variant: "destructive", title: "Erro ao excluir", description: "Não foi possível excluir o veículo." });
    } finally {
      setProcessando(false);
    }
  };

  const abrirAcao = (v: Veiculo, tipo: "BLOQUEAR" | "SUSPENDER") => {
    setAcaoVeiculo(v);
    setTipoAcao(tipo);
  };

  const confirmarAcao = async (motivo: string) => {
    if (!acaoVeiculo || !tipoAcao) return;
    const alvo = acaoVeiculo;
    if (tipoAcao === "BLOQUEAR") {
      const atualizado = await bloquearVeiculo(alvo.id, motivo).catch(() => null);
      if (atualizado) {
        setVeiculos((prev) => prev.map((v) => (v.id === atualizado.id ? atualizado : v)));
        toast({ variant: "success", title: "Veículo bloqueado", description: `${alvo.placa} — motivo registrado.` });
      } else {
        toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível bloquear o veículo." });
      }
    } else {
      const ok = await disciplinaVeiculoService.create({
        veiculoId: alvo.id, veiculoPlaca: alvo.placa, tipo: "SUSPENSAO",
        motivo, observacoes: "", dataInicial: new Date().toISOString().slice(0, 10), dataFinal: null,
      }).then(() => true).catch(() => false);
      if (ok) {
        toast({ variant: "success", title: "Veículo suspenso", description: `${alvo.placa} — registrado em Bloqueios e Suspensões.` });
      } else {
        toast({ variant: "destructive", title: "Ação não concluída", description: "Não foi possível registrar a suspensão." });
      }
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader
        title="Veículos"
        subtitle="Gerencie o cadastro completo da frota da rede."
        actions={<button onClick={() => navigate("/veiculos/novo")} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Veículo</button>}
      />
      <VeiculosTopNav />
      <RedeVisaoBar />

      {/* FILTROS */}
      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-wrap items-end gap-2.5">
          <div className="w-full space-y-1.5 sm:w-56">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Placa, Marca ou Modelo</label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
              <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 py-2 pl-8 pr-3 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <div className="w-full space-y-1.5 sm:w-28">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Ano</label>
            <input value={anoFiltro} onChange={(e) => { setAnoFiltro(e.target.value.replace(/\D/g, "").slice(0, 4)); setPagina(1); }} placeholder="2024" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="block text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value as typeof categoriaFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {CATEGORIA_FILTROS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </div>
          <div className="w-full space-y-1.5 sm:w-40">
            <label className="flex items-center gap-1.5 text-xs uppercase tracking-[0.15em] text-neutral-400">
              Status
              <GlobalHelp helpKey="veiculos.status" />
            </label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-center text-sm text-white outline-none focus:border-blue-500">
              {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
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
              <th className="px-4 py-3">Placa</th>
              <th className="px-4 py-3">Marca</th>
              <th className="px-4 py-3">Modelo</th>
              <th className="px-4 py-3">Ano</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Cadastro</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-500">Carregando veículos...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-400">Nenhum veículo encontrado.</td></tr>
            ) : pageItems.map((v) => (
              <tr key={v.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2 align-middle">
                  {v.fotoUrl ? (
                    <img src={v.fotoUrl} alt={v.placa} className="h-9 w-14 rounded-md object-cover" />
                  ) : (
                    <div className="flex h-9 w-14 items-center justify-center rounded-md bg-neutral-800 text-neutral-500"><Car size={16} /></div>
                  )}
                </td>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{v.placa}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.marca}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.modelo}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.ano}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{CATEGORIA_FILTROS.find((c) => c.value === v.categoria)?.label}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.motoristaId ? motoristaPorId.get(v.motoristaId)?.name ?? "—" : "—"}</td>
                <td className="px-4 py-2.5 align-middle"><VeiculoStatusBadge status={v.status} /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(v.createdAt).toLocaleDateString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle">
                  <DropdownMenu>
                    <DropdownMenuTrigger disabled={processando} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                      <MoreHorizontal size={16} />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" sideOffset={8}>
                      <DropdownMenuItem onClick={() => setVisualizandoId(v.id)}><Eye size={16} /> Visualizar</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => navigate(`/veiculos/${v.id}/editar`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem onClick={() => abrirAcao(v, "SUSPENDER")}><ShieldX size={16} /> Suspender</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => abrirAcao(v, "BLOQUEAR")}><ShieldX size={16} /> Bloquear</DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem className="text-rose-400" onClick={() => void handleExcluir(v)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} veículos</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
            </div>
          </div>
        )}
      </div>

      <VisualizarVeiculoModal veiculoId={visualizandoId} onClose={() => setVisualizandoId(null)} />

      <MotivoDialog
        open={!!acaoVeiculo}
        onOpenChange={(open) => { if (!open) { setAcaoVeiculo(null); setTipoAcao(null); } }}
        title={tipoAcao === "BLOQUEAR" ? `Bloquear ${acaoVeiculo?.placa ?? ""}` : `Suspender ${acaoVeiculo?.placa ?? ""}`}
        description="Informe o motivo desta ação sobre o veículo."
        confirmLabel={tipoAcao === "BLOQUEAR" ? "Bloquear Veículo" : "Suspender Veículo"}
        destructive
        onConfirm={confirmarAcao}
      />
    </div>
  );
};

export default VeiculosListagem;
