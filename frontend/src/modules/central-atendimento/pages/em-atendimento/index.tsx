import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye, Route } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { centralAtendimentoService, Atendimento, exportarAtendimentosCsv } from "../../../../services/central-atendimento.service";
import { serviceCategoriesService, ServiceCategory } from "../../../../services/service-categories.service";
import { fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CorridaAtendimentoStatusBadge, STATUS_ATENDIMENTO_LABEL, TableCard } from "../../components/shared";
import VisualizarCorridaModal from "../../../corridas-tempo-real/components/VisualizarCorridaModal";

const ATIVOS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const PAGE_SIZE = 10;

const CorridasEmAtendimento: React.FC = () => {
  const rede = useRedeVisao();
  const [atendimentos, setAtendimentos] = useState<Atendimento[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [categorias, setCategorias] = useState<ServiceCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  const [statusFiltro, setStatusFiltro] = useState<CorridaStatus | "TODOS">("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");
  const [pagina, setPagina] = useState(1);

  const carregar = () => {
    setLoading(true);
    Promise.all([
      centralAtendimentoService.listarAtendimentos({ tenantId: rede.tenantId, limit: 500 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
      serviceCategoriesService.list(rede.tenantId).catch(() => []),
    ]).then(([a, c, m, cat]) => {
      setAtendimentos(a.data);
      setCorridas(c.data);
      setMotoristas(m.data);
      setCategorias(cat);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const corridaPorId = useMemo(() => new Map(corridas.map((c) => [c.id, c])), [corridas]);
  const catPorId = useMemo(() => new Map(categorias.map((c) => [c.id, c.name])), [categorias]);

  const emAtendimento = useMemo(
    () => atendimentos.filter((a) => a.status === "ATIVO" && a.tipoDestino === "CORRIDA" && a.corridaStatus && ATIVOS.includes(a.corridaStatus)),
    [atendimentos]
  );

  const categoriasDisponiveis = useMemo(
    () => Array.from(new Set(emAtendimento.map((a) => (a.categoriaId ? catPorId.get(a.categoriaId) : null)).filter((x): x is string => !!x))),
    [emAtendimento, catPorId]
  );

  const filtrados = useMemo(() => emAtendimento.filter((a) => {
    if (statusFiltro !== "TODOS" && a.corridaStatus !== statusFiltro) return false;
    if (categoriaFiltro !== "TODAS" && (a.categoriaId ? catPorId.get(a.categoriaId) : null) !== categoriaFiltro) return false;
    return true;
  }), [emAtendimento, statusFiltro, categoriaFiltro, catPorId]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const motoristaNome = (a: Atendimento) => {
    const c = corridaPorId.get(a.corridaId);
    return c?.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—";
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<Route size={20} />}
        title="Corridas em Atendimento"
        subtitle="Solicitações da Central atualmente em andamento."
        actions={
          <button
            onClick={() => void exportarAtendimentosCsv("atendimentos", { tenantId: rede.tenantId })}
            className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"
          >
            <Download size={15} /> Exportar
          </button>
        }
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {ATIVOS.map((s) => <option key={s} value={s}>{STATUS_ATENDIMENTO_LABEL[s]}</option>)}
            </select>
          </div>
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {categoriasDisponiveis.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>
      </div>

      <TableCard>
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Código</th>
                <th className="px-4 py-3">Passageiro</th>
                <th className="px-4 py-3">Telefone</th>
                <th className="px-4 py-3">Motorista</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : pageItems.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida em atendimento.</td></tr>
              ) : pageItems.map((a) => (
                <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{a.corridaId.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{a.clienteNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{a.clienteTelefone}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{motoristaNome(a)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{a.categoriaId ? catPorId.get(a.categoriaId) ?? "—" : "—"}</td>
                  <td className="px-4 py-2.5 align-middle">{a.corridaStatus ? <CorridaAtendimentoStatusBadge status={a.corridaStatus} /> : "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(a.criadoEm)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <button onClick={() => setVisualizandoId(a.corridaId)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} corridas</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </TableCard>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CorridasEmAtendimento;
