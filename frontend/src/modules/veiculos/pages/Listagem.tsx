import React, { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calendar, Car, ChevronLeft, ChevronRight, Edit3, Eye, Layers, MoreHorizontal, Plus, Search, ShieldCheck, ShieldX, Trash2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { bloquearVeiculo, listarVeiculos, removerVeiculo, Veiculo, VeiculoCategoria, VeiculoStatus } from "../../../services/veiculos.service";
import { listarMotoristas, Motorista } from "../../../services/motoristas.service";
import { disciplinaVeiculoService } from "../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, VeiculoStatusBadge, MotivoDialog, TableCard, PlacaVeiculo } from "../components/shared";
import { FilterBar, FilterField } from "../../../components/ui/filter-bar";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { useToast } from "../../../components/ui/toast";
import { useCarregamento } from "../../../hooks/useCarregamento";
import { AlternarVisualizacao, useVisualizacao } from "../../../components/ListaPessoas";
import { CardVeiculo } from "../components/CardVeiculo";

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

// Mesmo padrão de Motoristas: abre em Cards; no máximo 6 por página nos dois modos.
const POR_PAGINA = { lista: 6, cards: 6 } as const;
const rotuloCategoria = (c: VeiculoCategoria) => CATEGORIA_FILTROS.find((x) => x.value === c)?.label ?? c;

/** Foto principal na tabela; sem foto ou imagem que não carrega → ícone (nunca a imagem quebrada). */
const Miniatura: React.FC<{ url?: string | null; placa: string }> = ({ url, placa }) => {
  const [falhou, setFalhou] = useState(false);
  if (url && !falhou) {
    return <img src={url} alt={placa} onError={() => setFalhou(true)} className="h-9 w-14 rounded-md object-cover ring-1 ring-transparent transition group-hover:ring-[#3C82FF]/60" />;
  }
  return <div className="flex h-9 w-14 items-center justify-center rounded-md bg-neutral-800 text-neutral-500"><Car size={16} /></div>;
};

const VeiculosListagem: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const rede = useRedeVisao();

  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);

  const [busca, setBusca] = useState("");
  const [anoFiltro, setAnoFiltro] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState<VeiculoCategoria | "TODAS">("TODAS");
  const [statusFiltro, setStatusFiltro] = useState<VeiculoStatus | "TODOS">("TODOS");
  const [pagina, setPagina] = useState(1);
  const [visualizacao, setVisualizacao] = useVisualizacao();

  const [acaoVeiculo, setAcaoVeiculo] = useState<Veiculo | null>(null);
  const [tipoAcao, setTipoAcao] = useState<"BLOQUEAR" | "SUSPENDER" | null>(null);
  const [processando, setProcessando] = useState(false);

  const { loading } = useCarregamento(() => {
    return Promise.all([
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
    ]).then(([resV, resM]) => { setVeiculos(resV.data); setMotoristas(resM.data); });
  }, [rede.tenantId]);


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

  const porPagina = POR_PAGINA[visualizacao];
  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * porPagina, paginaSegura * porPagina);
  const filtroAtivo = !!busca || !!anoFiltro || categoriaFiltro !== "TODAS" || statusFiltro !== "TODOS";
  const limparFiltros = () => { setBusca(""); setAnoFiltro(""); setCategoriaFiltro("TODAS"); setStatusFiltro("TODOS"); setPagina(1); };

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

  /** Menu de ações — o mesmo na linha da tabela e no card. */
  const menuAcoes = (v: Veiculo, classeGatilho = "h-9 w-9 border-neutral-700 bg-neutral-900") => (
    <DropdownMenu>
      <DropdownMenuTrigger disabled={processando} aria-label={`Ações do veículo ${v.placa}`} className={`inline-flex items-center justify-center rounded-lg border text-neutral-300 transition hover:border-[#0055FF] hover:text-white ${classeGatilho}`}>
        <MoreHorizontal size={16} />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" sideOffset={8}>
        <DropdownMenuItem onClick={() => navigate(`/veiculos/${v.id}`)}><Eye size={16} /> Ver detalhes</DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate(`/veiculos/${v.id}/editar`)}><Edit3 size={16} /> Editar</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => abrirAcao(v, "SUSPENDER")}><ShieldX size={16} /> Suspender</DropdownMenuItem>
        <DropdownMenuItem onClick={() => abrirAcao(v, "BLOQUEAR")}><ShieldX size={16} /> Bloquear</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem className="text-rose-400" onClick={() => void handleExcluir(v)}><Trash2 size={16} /> Excluir</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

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
      <FilterBar
        columns={4}
        accent="#3C82FF"
        active={filtroAtivo}
        onClear={limparFiltros}
        extra={<AlternarVisualizacao valor={visualizacao} onChange={(modo) => { setVisualizacao(modo); setPagina(1); }} />}
      >
        <FilterField label="Placa, Marca ou Modelo" icon={<Search size={13} />} chevron={false}>
          <input value={busca} onChange={(e) => { setBusca(e.target.value); setPagina(1); }} placeholder="Buscar..." />
        </FilterField>
        <FilterField label="Ano" icon={<Calendar size={13} />} chevron={false}>
          <input value={anoFiltro} onChange={(e) => { setAnoFiltro(e.target.value.replace(/\D/g, "").slice(0, 4)); setPagina(1); }} placeholder="2024" inputMode="numeric" />
        </FilterField>
        <FilterField label="Categoria" icon={<Layers size={13} />}>
          <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value as typeof categoriaFiltro); setPagina(1); }}>
            {CATEGORIA_FILTROS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </FilterField>
        <FilterField label="Status" icon={<ShieldCheck size={13} />}>
          <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }}>
            {STATUS_FILTROS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
        </FilterField>
      </FilterBar>

      <div className="flex items-center justify-between text-xs text-neutral-500">
        <span className="flex items-center gap-1.5"><Car size={13} /> {filtrados.length} {filtrados.length === 1 ? "veículo" : "veículos"}{filtroAtivo ? ` de ${veiculos.length}` : ""}</span>
        <span className="hidden sm:inline">Clique num veículo para ver os detalhes</span>
      </div>

      {loading ? (
        <div className="rounded-xl border border-neutral-800 bg-neutral-950 px-4 py-10 text-center text-sm text-neutral-500">Carregando veículos...</div>
      ) : pageItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-neutral-800 px-4 py-12 text-center text-sm text-neutral-400">
          Nenhum veículo encontrado.
          {filtroAtivo && <button onClick={limparFiltros} className="ml-1 font-semibold text-[#3C82FF] hover:underline">Limpar filtros</button>}
        </div>
      ) : visualizacao === "cards" ? (
        /* CARDS */
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {pageItems.map((v) => (
            <CardVeiculo
              key={v.id}
              veiculo={v}
              categoria={rotuloCategoria(v.categoria)}
              motorista={v.motoristaId ? motoristaPorId.get(v.motoristaId)?.name ?? null : null}
              onAbrir={() => navigate(`/veiculos/${v.id}`)}
              acoes={menuAcoes(v, "h-8 w-8 border-white/10 bg-black/60 backdrop-blur")}
            />
          ))}
        </div>
      ) : (
      /* LISTA */
      <TableCard>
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
            {pageItems.map((v) => (
              <tr
                key={v.id}
                onClick={() => navigate(`/veiculos/${v.id}`)}
                onKeyDown={(e) => { if (e.key === "Enter") navigate(`/veiculos/${v.id}`); }}
                tabIndex={0}
                aria-label={`Ver detalhes do veículo ${v.placa}`}
                className="group cursor-pointer border-b border-neutral-800 transition-colors duration-200 hover:bg-[#0055FF]/[0.06] focus:bg-[#0055FF]/[0.06] focus:outline-none"
              >
                <td className="px-4 py-2 align-middle">
                  <Miniatura url={v.fotoUrl} placa={v.placa} />
                </td>
                <td className="px-4 py-2.5 align-middle"><PlacaVeiculo valor={v.placa} tamanho="sm" className="transition-transform duration-200 group-hover:scale-105" /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.marca}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.modelo}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.ano}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{rotuloCategoria(v.categoria)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{v.motoristaId ? motoristaPorId.get(v.motoristaId)?.name ?? "—" : "—"}</td>
                <td className="px-4 py-2.5 align-middle"><VeiculoStatusBadge status={v.status} /></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(v.createdAt).toLocaleDateString("pt-BR")}</td>
                {/* Ações não abrem os detalhes (o clique fica no menu). */}
                <td className="px-4 py-2.5 align-middle" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                  {menuAcoes(v)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>
      )}

      {!loading && filtrados.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
          <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} veículos</span>
          <div className="flex gap-1.5">
            <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} aria-label="Página anterior" className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronLeft size={14} /></button>
            <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} aria-label="Próxima página" className="flex h-7 w-7 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40"><ChevronRight size={14} /></button>
          </div>
        </div>
      )}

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
