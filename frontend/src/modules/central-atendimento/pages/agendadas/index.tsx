import React, { useEffect, useMemo, useState } from "react";
import { Download, Edit2, Eye, XCircle, CalendarClock } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { corridasAgendadasService, CorridaAgendada, StatusAgendamento } from "../../../../services/corridas-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, TableCard, exportarCsv } from "../../components/shared";

const STATUS_CFG: Record<StatusAgendamento, { label: string; cls: string }> = {
  AGENDADA: { label: "Agendada", cls: "text-neutral-300 bg-neutral-800 border-neutral-700" },
  CONFIRMADA: { label: "Confirmada", cls: "text-sky-300 bg-sky-500/10 border-sky-800/40" },
  EM_EXECUCAO: { label: "Em Execução", cls: "text-[#0055FF] bg-blue-500/10 border-blue-800/40" },
  FINALIZADA: { label: "Finalizada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  CANCELADA: { label: "Cancelada", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const CentralAgendadas: React.FC = () => {
  const rede = useRedeVisao();
  const [agendadas, setAgendadas] = useState<CorridaAgendada[]>([]);
  const [loading, setLoading] = useState(true);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [editando, setEditando] = useState<CorridaAgendada | null>(null);
  const [visualizando, setVisualizando] = useState<CorridaAgendada | null>(null);

  const carregar = () => {
    setLoading(true);
    corridasAgendadasService.list(rede.tenantId).then(setAgendadas).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const ativas = useMemo(() => agendadas.filter((a) => a.status !== "CANCELADA"), [agendadas]);

  const cancelar = async (id: string) => {
    await corridasAgendadasService.update(id, { status: "CANCELADA" });
    setMensagem("Agendamento cancelado.");
    setTimeout(() => setMensagem(null), 3000);
    carregar();
  };

  const salvarEdicao = async () => {
    if (!editando) return;
    await corridasAgendadasService.update(editando.id, { data: editando.data, hora: editando.hora, origem: editando.origem, destino: editando.destino });
    setMensagem("Agendamento atualizado.");
    setTimeout(() => setMensagem(null), 3000);
    setEditando(null);
    carregar();
  };

  const linhas = () => ativas.map((a) => [new Date(`${a.data}T00:00:00`).toLocaleDateString("pt-BR"), a.hora, a.passageiroNome, a.origem, a.destino, a.categoria, STATUS_CFG[a.status].label]);
  const header = ["Data", "Hora", "Passageiro", "Origem", "Destino", "Categoria", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader
        icon={<CalendarClock size={20} />}
        title="Corridas Agendadas"
        subtitle="Solicitações programadas para uma data e hora futuras."
        actions={<button onClick={() => exportarCsv("corridas-agendadas", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <TableCard>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Hora</th>
              <th className="px-4 py-3">Passageiro</th>
              <th className="px-4 py-3">Origem</th>
              <th className="px-4 py-3">Destino</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : ativas.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhuma corrida agendada.</td></tr>
            ) : ativas.map((a) => (
              <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-neutral-300">{new Date(`${a.data}T00:00:00`).toLocaleDateString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.hora}</td>
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.passageiroNome}</td>
                <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={a.origem}>{a.origem}</td>
                <td className="px-4 py-2.5 align-middle max-w-[160px] truncate text-neutral-400" title={a.destino}>{a.destino}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{a.categoria}</td>
                <td className="px-4 py-2.5 align-middle"><span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CFG[a.status].cls}`}>{STATUS_CFG[a.status].label}</span></td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => setVisualizando(a)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Eye size={14} /></button>
                    {(a.status === "AGENDADA" || a.status === "CONFIRMADA") && (
                      <>
                        <button onClick={() => setEditando(a)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Edit2 size={14} /></button>
                        <button onClick={() => void cancelar(a.id)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><XCircle size={14} /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableCard>

      <Dialog open={!!editando} onOpenChange={(o) => !o && setEditando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar Agendamento</DialogTitle></DialogHeader>
          {editando && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data</label>
                <input type="date" value={editando.data} onChange={(e) => setEditando({ ...editando, data: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Hora</label>
                <input type="time" value={editando.hora} onChange={(e) => setEditando({ ...editando, hora: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Origem</label>
                <input value={editando.origem} onChange={(e) => setEditando({ ...editando, origem: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Destino</label>
                <input value={editando.destino} onChange={(e) => setEditando({ ...editando, destino: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
          )}
          <DialogFooter>
            <button type="button" onClick={() => setEditando(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" onClick={() => void salvarEdicao()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Salvar Alterações</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!visualizando} onOpenChange={(o) => !o && setVisualizando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Detalhes do Agendamento</DialogTitle></DialogHeader>
          {visualizando && (
            <div className="space-y-2 text-sm text-neutral-300">
              <p><strong className="text-white">Passageiro:</strong> {visualizando.passageiroNome}</p>
              <p><strong className="text-white">Data/Hora:</strong> {new Date(`${visualizando.data}T00:00:00`).toLocaleDateString("pt-BR")} às {visualizando.hora}</p>
              <p><strong className="text-white">Origem:</strong> {visualizando.origem}</p>
              <p><strong className="text-white">Destino:</strong> {visualizando.destino}</p>
              <p><strong className="text-white">Categoria:</strong> {visualizando.categoria}</p>
              <p><strong className="text-white">Motorista:</strong> {visualizando.motoristaNome ?? "A definir"}</p>
              <p><strong className="text-white">Status:</strong> {STATUS_CFG[visualizando.status].label}</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CentralAgendadas;
