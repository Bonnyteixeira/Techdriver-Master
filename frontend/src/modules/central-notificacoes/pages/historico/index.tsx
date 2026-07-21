import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, Copy, RotateCw, Download } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime, fmtNum } from "../../../../lib/utils";
import { notificacoesService, Notificacao, TIPOS_DESTINATARIO } from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, StatusNotificacaoBadge, exportarCsv } from "../../components/shared";

const rotuloDestinatario = (n: Notificacao) => n.segmentacaoNome ?? TIPOS_DESTINATARIO.find((t) => t.value === n.destinatarioTipo)?.label ?? n.destinatarioTipo;

const Historico: React.FC = () => {
  const navigate = useNavigate();
  const rede = useRedeVisao();
  const [notifs, setNotifs] = useState<Notificacao[]>([]);
  const [loading, setLoading] = useState(true);
  const [detalhe, setDetalhe] = useState<Notificacao | null>(null);
  const [reenviando, setReenviando] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    notificacoesService.list(rede.tenantId).then((all) => setNotifs(all.filter((n) => n.status === "CONCLUIDA" || n.status === "CANCELADA"))).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const reenviar = async (id: string) => {
    setReenviando(id);
    await notificacoesService.reenviar(id);
    setReenviando(null);
    carregar();
  };

  const duplicar = (n: Notificacao) => {
    navigate("/central-notificacoes/nova", { state: { duplicar: n } });
  };

  const exportar = () => {
    const header = ["Título", "Data", "Destinatários", "Entregues", "Abertas", "Falhas", "Status"];
    const rows = notifs.map((n) => [n.titulo, fmtDateTime(n.criadoEm), String(n.destinatariosCount), String(n.entreguesCount), String(n.abertosCount), String(n.falhasCount), n.status]);
    exportarCsv("historico-notificacoes", header, rows);
  };

  const detalheMetricas = useMemo(() => {
    if (!detalhe) return null;
    const taxaEntrega = detalhe.destinatariosCount > 0 ? (detalhe.entreguesCount / detalhe.destinatariosCount) * 100 : 0;
    const taxaAbertura = detalhe.entreguesCount > 0 ? (detalhe.abertosCount / detalhe.entreguesCount) * 100 : 0;
    return { taxaEntrega, taxaAbertura };
  }, [detalhe]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader
        title="Histórico"
        subtitle="Auditoria completa dos envios realizados."
        actions={<button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>}
      />
      <CentralNotifTopNav />
      <RedeVisaoBar />

      <SectionCard title="Envios Realizados" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Título</th>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Destinatários</th>
                <th className="px-4 py-3">Entregues</th>
                <th className="px-4 py-3">Abertas</th>
                <th className="px-4 py-3">Falhas</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : notifs.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum envio registrado ainda.</td></tr>
              ) : notifs.map((n) => (
                <tr key={n.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{n.titulo}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(n.criadoEm)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtNum(n.destinatariosCount)}</td>
                  <td className="px-4 py-2.5 align-middle text-emerald-400">{fmtNum(n.entreguesCount)}</td>
                  <td className="px-4 py-2.5 align-middle text-amber-400">{fmtNum(n.abertosCount)}</td>
                  <td className="px-4 py-2.5 align-middle text-red-400">{fmtNum(n.falhasCount)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusNotificacaoBadge status={n.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => setDetalhe(n)} title="Visualizar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Eye size={15} /></button>
                      <button onClick={() => duplicar(n)} title="Duplicar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white"><Copy size={15} /></button>
                      {n.status === "CONCLUIDA" && (
                        <button onClick={() => void reenviar(n.id)} disabled={reenviando === n.id} title="Reenviar" className="rounded-lg p-1.5 text-neutral-400 transition hover:bg-neutral-800 hover:text-white disabled:opacity-50">
                          <RotateCw size={15} className={reenviando === n.id ? "animate-spin" : ""} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {detalhe && detalheMetricas && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDetalhe(null)}>
          <div className="w-full max-w-lg space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-5" onClick={(e) => e.stopPropagation()}>
            <h3 className="text-lg font-semibold text-white">{detalhe.titulo}</h3>
            <p className="text-sm text-neutral-300">{detalhe.mensagem}</p>
            {detalhe.imagem && <img src={detalhe.imagem} alt="" className="max-h-48 rounded-lg object-cover" />}
            <div className="grid grid-cols-2 gap-2 text-xs text-neutral-400">
              <p>Quantidade de Usuários: <span className="text-white">{fmtNum(detalhe.destinatariosCount)}</span></p>
              <p>Taxa de Entrega: <span className="text-white">{detalheMetricas.taxaEntrega.toFixed(1)}%</span></p>
              <p>Taxa de Abertura: <span className="text-white">{detalheMetricas.taxaAbertura.toFixed(1)}%</span></p>
              <p>Horário de Envio: <span className="text-white">{detalhe.enviadoEm ? fmtDateTime(detalhe.enviadoEm) : "—"}</span></p>
              <p className="col-span-2">Segmentação Utilizada: <span className="text-white">{rotuloDestinatario(detalhe)}</span></p>
            </div>
            <button onClick={() => setDetalhe(null)} className="mt-2 w-full rounded-lg border border-neutral-700 py-2 text-sm text-neutral-300 hover:bg-neutral-800">Fechar</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default Historico;
