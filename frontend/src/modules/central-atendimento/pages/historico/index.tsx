import React, { useEffect, useMemo, useState } from "react";
import { Download, ClipboardList } from "lucide-react";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import { corridasAgendadasService, CorridaAgendada } from "../../../../services/corridas-mock.service";
import { atendimentosService, AtendimentoManual } from "../../../../services/central-atendimento-mock.service";
import { fmtBRL, fmtDate, fmtDateTime } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, CanalBadge, STATUS_ATENDIMENTO_LABEL, TableCard, exportarCsv } from "../../components/shared";

type Periodo = "Todos" | "Hoje" | "7 Dias" | "30 Dias" | "90 Dias";
const PAGE_SIZE = 15;

const HistoricoAtendimentos: React.FC = () => {
  const rede = useRedeVisao();
  const [atendimentos, setAtendimentos] = useState<AtendimentoManual[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [agendadas, setAgendadas] = useState<CorridaAgendada[]>([]);
  const [loading, setLoading] = useState(true);

  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");
  const [operadorFiltro, setOperadorFiltro] = useState("TODOS");
  const [clienteFiltro, setClienteFiltro] = useState("");
  const [telefoneFiltro, setTelefoneFiltro] = useState("");
  const [pagina, setPagina] = useState(1);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      atendimentosService.list(rede.tenantId),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      corridasAgendadasService.list(rede.tenantId),
    ]).then(([a, c, ag]) => { setAtendimentos(a); setCorridas(c.data); setAgendadas(ag); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const corridaPorId = useMemo(() => new Map(corridas.map((c) => [c.id, c])), [corridas]);
  const agendadaPorId = useMemo(() => new Map(agendadas.map((a) => [a.id, a])), [agendadas]);

  const operadores = useMemo(() => Array.from(new Set(atendimentos.map((a) => a.operadorNome))), [atendimentos]);

  const filtrados = useMemo(() => {
    const agora = new Date();
    const limiteDias: Record<Periodo, number | null> = { "Todos": null, "Hoje": 1, "7 Dias": 7, "30 Dias": 30, "90 Dias": 90 };
    return atendimentos.filter((a) => {
      if (operadorFiltro !== "TODOS" && a.operadorNome !== operadorFiltro) return false;
      if (clienteFiltro && !a.clienteNome.toLowerCase().includes(clienteFiltro.toLowerCase())) return false;
      if (telefoneFiltro && !a.clienteTelefone.includes(telefoneFiltro)) return false;
      const dias = limiteDias[periodo];
      if (dias != null) {
        const limite = new Date(agora); limite.setDate(agora.getDate() - dias);
        if (new Date(a.criadoEm) < limite) return false;
      }
      return true;
    });
  }, [atendimentos, periodo, operadorFiltro, clienteFiltro, telefoneFiltro]);

  const totalPaginas = Math.max(1, Math.ceil(filtrados.length / PAGE_SIZE));
  const paginaSegura = Math.min(pagina, totalPaginas);
  const pageItems = filtrados.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const statusDe = (a: AtendimentoManual): string => {
    const corrida = corridaPorId.get(a.corridaId);
    if (corrida) return STATUS_ATENDIMENTO_LABEL[corrida.status];
    const agendada = agendadaPorId.get(a.corridaId);
    if (agendada) return `Agendada (${agendada.status})`;
    return "—";
  };

  const linhas = () => filtrados.map((a) => [fmtDate(a.criadoEm), new Date(a.criadoEm).toLocaleTimeString("pt-BR"), a.operadorNome, a.clienteNome, a.clienteTelefone, `#${a.corridaId.slice(0, 8).toUpperCase()}`, statusDe(a), a.valorEstimado.toFixed(2)]);
  const header = ["Data", "Hora", "Operador", "Cliente", "Telefone", "Corrida", "Status", "Valor Estimado"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<ClipboardList size={20} />}
        title="Histórico de Atendimentos"
        subtitle="Registro completo de todas as solicitações manuais realizadas."
        actions={<button onClick={() => exportarCsv("historico-atendimentos", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-3">
        <div className="flex flex-nowrap items-end gap-2 overflow-x-auto">
          <div className="w-28 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Período</label>
            <select value={periodo} onChange={(e) => { setPeriodo(e.target.value as Periodo); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              {(["Todos", "Hoje", "7 Dias", "30 Dias", "90 Dias"] as Periodo[]).map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Operador</label>
            <select value={operadorFiltro} onChange={(e) => { setOperadorFiltro(e.target.value); setPagina(1); }} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-center text-xs text-white outline-none focus:border-blue-500">
              <option value="TODOS">Todos</option>
              {operadores.map((o) => <option key={o} value={o}>{o}</option>)}
            </select>
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Cliente</label>
            <input value={clienteFiltro} onChange={(e) => { setClienteFiltro(e.target.value); setPagina(1); }} placeholder="Nome..." className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
          </div>
          <div className="w-36 shrink-0 space-y-1">
            <label className="block text-[10px] uppercase tracking-[0.15em] text-neutral-500">Telefone</label>
            <input value={telefoneFiltro} onChange={(e) => { setTelefoneFiltro(e.target.value); setPagina(1); }} placeholder="(XX) XXXXX-XXXX" className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-2 py-1.5 text-xs text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      </div>

      <TableCard>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Operador</th>
              <th className="px-4 py-3">Cliente</th>
              <th className="px-4 py-3">Telefone</th>
              <th className="px-4 py-3">Canal</th>
              <th className="px-4 py-3">Corrida</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Valor Estimado</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando histórico...</td></tr>
            ) : pageItems.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum atendimento encontrado.</td></tr>
            ) : pageItems.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(a.criadoEm)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.operadorNome}</td>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.clienteNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{a.clienteTelefone}</td>
                <td className="px-4 py-2.5 align-middle"><CanalBadge canal={a.canal} /></td>
                <td className="px-4 py-2.5 align-middle font-mono text-xs text-neutral-400">#{a.corridaId.slice(0, 8).toUpperCase()}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{statusDe(a)}</td>
                <td className="px-4 py-2.5 align-middle text-right text-white">{fmtBRL(a.valorEstimado)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {!loading && filtrados.length > 0 && (
          <div className="flex items-center justify-between border-t border-neutral-800 bg-neutral-900 px-4 py-2.5 text-xs text-neutral-400">
            <span>Página {paginaSegura} de {totalPaginas} · {filtrados.length} atendimentos</span>
            <div className="flex gap-1.5">
              <button onClick={() => setPagina((p) => Math.max(1, p - 1))} disabled={paginaSegura === 1} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Anterior</button>
              <button onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))} disabled={paginaSegura === totalPaginas} className="rounded-lg border border-neutral-700 bg-neutral-950 px-2.5 py-1 text-neutral-300 transition hover:border-blue-500 disabled:opacity-40">Próxima</button>
            </div>
          </div>
        )}
      </TableCard>
    </div>
  );
};

export default HistoricoAtendimentos;
