import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, Eye, Ban, Unlock, Siren } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { ativarMotorista, bloquearMotorista, listarMotoristas, Motorista, suspenderMotorista } from "../../../../services/motoristas.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import {
  advertirAlvo, bloqueiosService, Bloqueio, fraudesService, Fraude, ocorrenciasService, Ocorrencia, riscoOverlayService, RiscoOverlay,
} from "../../../../services/seguranca-risco-mock.service";
import { classificarRisco, NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav } from "../../components/shared";

const MotoristasRiscoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [bloqueios, setBloqueios] = useState<Bloqueio[]>([]);
  const [overlay, setOverlay] = useState<RiscoOverlay[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ motorista: Motorista; acao: "SUSPENDER" | "BLOQUEAR" } | null>(null);
  const [motivo, setMotivo] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      ocorrenciasService.list(rede.tenantId),
      fraudesService.list(rede.tenantId),
      bloqueiosService.list(rede.tenantId),
      riscoOverlayService.list("MOTORISTA", rede.tenantId),
    ]).then(([mo, co, oc, fr, bl, ov]) => {
      setMotoristas(mo.data); setCorridas(co.data); setOcorrencias(oc); setFraudes(fr); setBloqueios(bl); setOverlay(ov);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const linhas = useMemo(() => motoristas.map((m) => {
    const reclamacoes = ocorrencias.filter((o) => o.motoristaId === m.id && o.tipo === "PROBLEMA_MOTORISTA").length;
    const ocorrenciasCount = ocorrencias.filter((o) => o.motoristaId === m.id).length;
    const cancelamentos = corridas.filter((c) => c.motoristaId === m.id && c.status === "CANCELADA").length;
    const fraudesCount = fraudes.filter((f) => f.alvoId === m.id).length;
    const bloqueiosAtivos = bloqueios.filter((b) => b.alvoId === m.id && b.alvoTipo === "MOTORISTA" && b.ativo).length;
    const monitorando = overlay.find((o) => o.alvoId === m.id)?.monitorando ?? false;
    const pontos = reclamacoes + ocorrenciasCount + fraudesCount * 2 + bloqueiosAtivos * 3 + (cancelamentos > 5 ? 2 : 0) + (m.rating < 3.5 ? 2 : 0);
    return { motorista: m, reclamacoes, ocorrenciasCount, cancelamentos, fraudesCount, bloqueiosAtivos, monitorando, pontos, classificacao: classificarRisco(pontos) };
  }).sort((a, b) => b.pontos - a.pontos), [motoristas, ocorrencias, corridas, fraudes, bloqueios, overlay]);

  const toggleMonitorar = async (m: Motorista, atual: boolean) => {
    if (!m.tenantId) return;
    await riscoOverlayService.setMonitorando("MOTORISTA", m.id, m.tenantId, !atual, user?.name ?? "Sistema");
    carregar();
  };

  const advertir = (m: Motorista) => {
    advertirAlvo(m.tenantId, user?.name ?? "Sistema", "Motoristas de Risco", m.name);
    carregar();
  };

  const confirmarAcao = async () => {
    if (!modal || !motivo.trim()) return;
    if (modal.acao === "SUSPENDER") await suspenderMotorista(modal.motorista.id, motivo);
    if (modal.acao === "BLOQUEAR") await bloquearMotorista(modal.motorista.id, motivo);
    setModal(null);
    setMotivo("");
    carregar();
  };

  const desbloquear = async (m: Motorista) => {
    await ativarMotorista(m.id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Motoristas de Risco" subtitle="Lista inteligente de motoristas com indicadores de risco da rede." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <SectionCard title="Motoristas" description={`${linhas.length} motorista(s) analisado(s).`} accent="#38BDF8">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Motorista</th>
                <th className="px-4 py-2.5">Avaliação</th>
                <th className="px-4 py-2.5">Reclamações</th>
                <th className="px-4 py-2.5">Cancelamentos</th>
                <th className="px-4 py-2.5">Ocorrências</th>
                <th className="px-4 py-2.5">Fraudes</th>
                <th className="px-4 py-2.5">Bloqueios</th>
                <th className="px-4 py-2.5">Classificação</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhas.length === 0 ? (
                <tr><td colSpan={9} className="px-4 py-10 text-center text-neutral-400">Nenhum motorista encontrado.</td></tr>
              ) : linhas.map((l) => (
                <tr key={l.motorista.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{l.motorista.name}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.motorista.rating.toFixed(1)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.reclamacoes}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.cancelamentos}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.ocorrenciasCount}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.fraudesCount}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.bloqueiosAtivos}</td>
                  <td className="px-4 py-2.5 align-middle"><NivelRiscoBadge nivel={l.classificacao} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button title="Monitorar" onClick={() => void toggleMonitorar(l.motorista, l.monitorando)} className={`rounded-lg border p-1.5 transition ${l.monitorando ? "border-sky-700 bg-sky-500/10 text-sky-300" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-sky-600"}`}><Eye size={14} /></button>
                      <button title="Advertir" onClick={() => advertir(l.motorista)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600 hover:text-amber-300"><ShieldAlert size={14} /></button>
                      {l.motorista.status !== "SUSPENSO" && (
                        <button title="Suspender" onClick={() => setModal({ motorista: l.motorista, acao: "SUSPENDER" })} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-orange-600 hover:text-orange-300"><Siren size={14} /></button>
                      )}
                      {l.motorista.status !== "BLOQUEADO" ? (
                        <button title="Bloquear" onClick={() => setModal({ motorista: l.motorista, acao: "BLOQUEAR" })} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600 hover:text-red-300"><Ban size={14} /></button>
                      ) : (
                        <button title="Desbloquear" onClick={() => void desbloquear(l.motorista)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600 hover:text-emerald-300"><Unlock size={14} /></button>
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
          <DialogHeader><DialogTitle>{modal?.acao === "SUSPENDER" ? "Suspender Motorista" : "Bloquear Motorista"}</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">{modal?.motorista.name}</p>
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} placeholder="Motivo..." className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          <DialogFooter>
            <button type="button" onClick={() => { setModal(null); setMotivo(""); }} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!motivo.trim()} onClick={() => void confirmarAcao()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">Confirmar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MotoristasRiscoPage;
