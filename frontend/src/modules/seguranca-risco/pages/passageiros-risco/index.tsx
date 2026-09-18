import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, Eye, Ban, Unlock } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { ativarPassageiro, bloquearPassageiro, listarPassageiros, Passageiro } from "../../../../services/passageiros.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import {
  advertirAlvo, fraudesService, Fraude, ocorrenciasService, Ocorrencia, riscoOverlayService, RiscoOverlay,
} from "../../../../services/seguranca-risco-mock.service";
import { classificarRisco, NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav } from "../../components/shared";

const PassageirosRiscoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [passageiros, setPassageiros] = useState<Passageiro[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [overlay, setOverlay] = useState<RiscoOverlay[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Passageiro | null>(null);
  const [motivo, setMotivo] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarPassageiros({ tenantId: rede.tenantId, limit: 200 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      ocorrenciasService.list(rede.tenantId),
      fraudesService.list(rede.tenantId),
      riscoOverlayService.list("PASSAGEIRO", rede.tenantId),
    ]).then(([pa, co, oc, fr, ov]) => {
      setPassageiros(pa.data); setCorridas(co.data); setOcorrencias(oc); setFraudes(fr); setOverlay(ov);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const linhas = useMemo(() => passageiros.map((p) => {
    const reclamacoes = ocorrencias.filter((o) => o.passageiroId === p.id && o.tipo === "PROBLEMA_PASSAGEIRO").length;
    const ocorrenciasCount = ocorrencias.filter((o) => o.passageiroId === p.id).length;
    const cancelamentos = corridas.filter((c) => c.passageiroId === p.id && c.status === "CANCELADA").length;
    const naoPagamentos = corridas.filter((c) => c.passageiroId === p.id && c.pagamentoStatus === "RECUSADO").length;
    const contasDuplicadas = fraudes.filter((f) => f.alvoId === p.id && f.tipo === "CONTAS_DUPLICADAS").length;
    const fraudesCount = fraudes.filter((f) => f.alvoId === p.id).length;
    const monitorando = overlay.find((o) => o.alvoId === p.id)?.monitorando ?? false;
    const pontos = reclamacoes + ocorrenciasCount + fraudesCount * 2 + contasDuplicadas * 3 + naoPagamentos * 2 + (cancelamentos > 5 ? 2 : 0);
    return { passageiro: p, reclamacoes, ocorrenciasCount, cancelamentos, naoPagamentos, contasDuplicadas, fraudesCount, monitorando, pontos, classificacao: classificarRisco(pontos) };
  }).sort((a, b) => b.pontos - a.pontos), [passageiros, ocorrencias, corridas, fraudes, overlay]);

  const toggleMonitorar = async (p: Passageiro, atual: boolean) => {
    await riscoOverlayService.setMonitorando("PASSAGEIRO", p.id, p.tenantId, !atual, user?.name ?? "Sistema");
    carregar();
  };

  const advertir = (p: Passageiro) => {
    advertirAlvo(p.tenantId, user?.name ?? "Sistema", "Passageiros de Risco", p.name);
    carregar();
  };

  const confirmarBloqueio = async () => {
    if (!modal || !motivo.trim()) return;
    await bloquearPassageiro(modal.id, motivo);
    setModal(null);
    setMotivo("");
    carregar();
  };

  const desbloquear = async (p: Passageiro) => {
    await ativarPassageiro(p.id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Passageiros de Risco" subtitle="Lista inteligente de passageiros com indicadores de risco da rede." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <SectionCard title="Passageiros" description={`${linhas.length} passageiro(s) analisado(s).`} accent="#C084FC">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Passageiro</th>
                <th className="px-4 py-2.5">Fraudes</th>
                <th className="px-4 py-2.5">Não Pagamentos</th>
                <th className="px-4 py-2.5">Contas Duplicadas</th>
                <th className="px-4 py-2.5">Ocorrências</th>
                <th className="px-4 py-2.5">Cancelamentos</th>
                <th className="px-4 py-2.5">Reclamações</th>
                <th className="px-4 py-2.5">Classificação</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhas.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-400">Nenhum passageiro encontrado.</td></tr>
              ) : linhas.map((l) => (
                <tr key={l.passageiro.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{l.passageiro.name}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.fraudesCount}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.naoPagamentos}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.contasDuplicadas}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.ocorrenciasCount}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.cancelamentos}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.reclamacoes}</td>
                  <td className="px-4 py-2.5 align-middle"><NivelRiscoBadge nivel={l.classificacao} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button title="Monitorar" onClick={() => void toggleMonitorar(l.passageiro, l.monitorando)} className={`rounded-lg border p-1.5 transition ${l.monitorando ? "border-sky-700 bg-sky-500/10 text-sky-300" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-sky-600"}`}><Eye size={14} /></button>
                      <button title="Advertir" onClick={() => advertir(l.passageiro)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600 hover:text-amber-300"><ShieldAlert size={14} /></button>
                      {l.passageiro.status !== "BLOQUEADO" ? (
                        <button title="Bloquear" onClick={() => setModal(l.passageiro)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600 hover:text-red-300"><Ban size={14} /></button>
                      ) : (
                        <button title="Desbloquear" onClick={() => void desbloquear(l.passageiro)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600 hover:text-emerald-300"><Unlock size={14} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={!!modal} onOpenChange={(v) => { if (!v) { setModal(null); setMotivo(""); } }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Bloquear Passageiro</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">{modal?.name}</p>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Motivo..." className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          <DialogFooter>
            <button type="button" onClick={() => { setModal(null); setMotivo(""); }} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!motivo.trim()} onClick={() => void confirmarBloqueio()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">Confirmar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default PassageirosRiscoPage;
