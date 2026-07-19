import React, { useEffect, useMemo, useState } from "react";
import { Download, Eye } from "lucide-react";
import { listarCorridas, Corrida, CorridaStatus } from "../../../../services/corridas.service";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { atendimentosService, AtendimentoManual } from "../../../../services/central-atendimento-mock.service";
import { fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CorridaAtendimentoStatusBadge, STATUS_ATENDIMENTO_LABEL, exportarCsv } from "../../components/shared";
import VisualizarCorridaModal from "../../../corridas-tempo-real/components/VisualizarCorridaModal";

const ATIVOS: CorridaStatus[] = ["SOLICITADA", "BUSCANDO_MOTORISTA", "MOTORISTA_ACEITO", "MOTORISTA_A_CAMINHO", "MOTORISTA_CHEGOU", "EM_ANDAMENTO"];
const PAGE_SIZE = 10;
type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias";

const CorridasEmAtendimento: React.FC = () => {
  const rede = useRedeVisao();
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [atendimentos, setAtendimentos] = useState<AtendimentoManual[]>([]);
  const [loading, setLoading] = useState(true);
  const [visualizandoId, setVisualizandoId] = useState<string | null>(null);

  const [passageiroFiltro, setPassageiroFiltro] = useState("TODOS");
  const [motoristaFiltro, setMotoristaFiltro] = useState("TODOS");
  const [categoriaFiltro, setCategoriaFiltro] = useState("TODAS");
  const [statusFiltro, setStatusFiltro] = useState<CorridaStatus | "TODOS">("TODOS");
  const [periodo, setPeriodo] = useState<Periodo>("Todos");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      listarMotoristas({ tenantId: rede.tenantId, limit: 300 }),
      atendimentosService.list(rede.tenantId),
    ]).then(([c, m, a]) => { setCorridas(c.data); setMotoristas(m.data); setAtendimentos(a); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const motoristaPorId = useMemo(() => new Map(motoristas.map((m) => [m.id, m])), [motoristas]);
  const atendimentoPorCorridaId = useMemo(() => new Map(atendimentos.map((a) => [a.corridaId, a])), [atendimentos]);

  const emAtendimento = useMemo(
    () => corridas.filter((c) => atendimentoPorCorridaId.has(c.id) && ATIVOS.includes(c.status)),
    [corridas, atendimentoPorCorridaId]
  );

  const categoriasDisponiveis = useMemo(
    () => Array.from(new Set(emAtendimento.map((c) => atendimentoPorCorridaId.get(c.id)?.categoriaNome).filter((x): x is string => !!x))),
    [emAtendimento, atendimentoPorCorridaId]
  );

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30 };
    return emAtendimento.filter((c) => {
      const at = atendimentoPorCorridaId.get(c.id);
      if (passageiroFiltro !== "TODOS" && at?.clienteNome !== passageiroFiltro) return false;
      if (motoristaFiltro !== "TODOS" && c.motoristaId !== motoristaFiltro) return false;
      if (categoriaFiltro !== "TODAS" && at?.categoriaNome !== categoriaFiltro) return false;
      if (statusFiltro !== "TODOS" && c.status !== statusFiltro) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(c.createdAt) < limite) return false;
      }
      return true;
    });
  }, [emAtendimento, atendimentoPorCorridaId, passageiroFiltro, motoristaFiltro, categoriaFiltro, statusFiltro, periodo]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const linhas = () => filtrados.map((c) => {
    const at = atendimentoPorCorridaId.get(c.id);
    return [`#${c.id.slice(0, 8).toUpperCase()}`, at?.clienteNome ?? "—", at?.clienteTelefone ?? "—", c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—", c.origemEndereco, c.destinoEndereco, at?.categoriaNome ?? "—", STATUS_ATENDIMENTO_LABEL[c.status], fmtDateTime(c.createdAt)];
  });
  const header = ["Código", "Passageiro", "Telefone", "Motorista", "Origem", "Destino", "Categoria", "Status", "Data"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        title="Corridas em Atendimento"
        subtitle="Solicitações manuais atualmente em andamento."
        actions={<button onClick={() => exportarCsv("corridas-em-atendimento", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-40 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Passageiro</label>
            <select value={passageiroFiltro} onChange={(e) => { setPassageiroFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {Array.from(new Set(atendimentos.map((a) => a.clienteNome))).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Motorista</label>
            <select value={motoristaFiltro} onChange={(e) => { setMotoristaFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="w-32 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Categoria</label>
            <select value={categoriaFiltro} onChange={(e) => { setCategoriaFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODAS">Todas</option>
              {categoriasDisponiveis.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Status</label>
            <select value={statusFiltro} onChange={(e) => { setStatusFiltro(e.target.value as typeof statusFiltro); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {ATIVOS.map((s) => <option key={s} value={s}>{STATUS_ATENDIMENTO_LABEL[s]}</option>)}
            </select>
          </div>
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Código</th>
              <th className="px-4 py-3">Passageiro</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Destino</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={10} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida em atendimento.</td></tr>
            ) : pageItems.map((c) => {
              const at = atendimentoPorCorridaId.get(c.id);
              return (
                <tr key={c.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-mono text-xs font-semibold text-white">#{c.id.slice(0, 8).toUpperCase()}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{at?.clienteNome ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{at?.clienteTelefone ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{c.motoristaId ? motoristaPorId.get(c.motoristaId)?.name ?? "—" : "—"}</td>
                  <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={c.origemEndereco}>{c.origemEndereco}</td>
                  <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={c.destinoEndereco}>{c.destinoEndereco}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{at?.categoriaNome ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><CorridaAtendimentoStatusBadge status={c.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(c.createdAt)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <button onClick={() => setVisualizandoId(c.id)} className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white">
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} corridas</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </div>

      <VisualizarCorridaModal corridaId={visualizandoId} onClose={() => setVisualizandoId(null)} />
    </div>
  );
};

export default CorridasEmAtendimento;
