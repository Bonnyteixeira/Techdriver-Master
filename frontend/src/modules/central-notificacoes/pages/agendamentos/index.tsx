import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Pencil, XCircle, Plus } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { Input } from "../../../../components/ui/input";
import { fmtNum } from "../../../../lib/utils";
import { notificacoesService, Notificacao } from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, StatusNotificacaoBadge } from "../../components/shared";

const Agendamentos: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [notifs, setNotifs] = useState<Notificacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [visualizando, setVisualizando] = useState<Notificacao | null>(null);
  const [editando, setEditando] = useState<Notificacao | null>(null);

  const carregar = () => {
    setLoading(true);
    notificacoesService.list(rede.tenantId).then((all) => setNotifs(all.filter((n) => n.tipoEnvio === "AGENDADO"))).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const cancelar = async (id: string) => {
    if (!window.confirm("Cancelar este agendamento?")) return;
    await notificacoesService.cancelar(id);
    carregar();
  };

  const salvarEdicao = async () => {
    if (!editando) return;
    await notificacoesService.update(editando.id, {
      titulo: editando.titulo, mensagem: editando.mensagem, dataAgendada: editando.dataAgendada, horaAgendada: editando.horaAgendada,
    });
    setEditando(null);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader
        title="Agendamentos"
        subtitle="Notificações programadas para envio futuro."
        actions={<button onClick={() => navigate("/central-notificacoes/nova")} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={15} /> Nova Notificação</button>}
      />
      <CentralNotifTopNav />
      <RedeVisaoBar />

      <SectionCard title="Notificações Agendadas" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Hora</th>
                <th className="px-4 py-3">Destinatários</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : notifs.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhum agendamento no momento.</td></tr>
              ) : notifs.map((n) => (
                <tr key={n.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{n.titulo}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{n.dataAgendada}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{n.horaAgendada}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtNum(n.destinatariosCount)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusNotificacaoBadge status={n.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setVisualizando(n)} title="Visualizar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Eye size={15} /></button>
                      {n.status === "AGENDADA" && (
                        <>
                          <button onClick={() => setEditando(n)} title="Editar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Pencil size={15} /></button>
                          <button onClick={() => void cancelar(n.id)} title="Cancelar" className="rounded-lg p-1.5 text-red-400/80 transition hover:bg-red-950/40 hover:text-red-400"><XCircle size={15} /></button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {visualizando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setVisualizando(null)}>
          <div className="w-full max-w-lg space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">{visualizando.titulo}</h3>
            <p className="text-sm text-neutral-300">{visualizando.mensagem}</p>
            {visualizando.imagem && <img src={visualizando.imagem} alt="" className="max-h-48 rounded-lg object-cover" />}
            <div className="grid grid-cols-2 gap-2 text-xs text-neutral-400">
              <p>Data: <span className="text-white">{visualizando.dataAgendada}</span></p>
              <p>Hora: <span className="text-white">{visualizando.horaAgendada}</span></p>
              <p>Destinatários: <span className="text-white">{fmtNum(visualizando.destinatariosCount)}</span></p>
              <p>Status: <StatusNotificacaoBadge status={visualizando.status} /></p>
            </div>
            <button onClick={() => setVisualizando(null)} className="mt-2 w-full rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Fechar</button>
          </div>
        </div>
      )}

      {editando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setEditando(null)}>
          <div className="w-full max-w-lg space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">Editar Agendamento</h3>
            <Input label="Título" value={editando.titulo} onChange={(e) => setEditando({ ...editando, titulo: e.target.value })} />
            <div>
              <label className="mb-1.5 block text-sm font-medium text-neutral-400">Mensagem</label>
              <textarea value={editando.mensagem} onChange={(e) => setEditando({ ...editando, mensagem: e.target.value })} rows={3} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:ring-2 focus:ring-blue-600" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Input label="Data" type="date" value={editando.dataAgendada ?? ""} onChange={(e) => setEditando({ ...editando, dataAgendada: e.target.value })} />
              <Input label="Hora" type="time" value={editando.horaAgendada ?? ""} onChange={(e) => setEditando({ ...editando, horaAgendada: e.target.value })} />
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={() => void salvarEdicao()} className="flex-1 rounded-lg bg-[#0055FF] py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF]">Salvar</button>
              <button onClick={() => setEditando(null)} className="flex-1 rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Agendamentos;
