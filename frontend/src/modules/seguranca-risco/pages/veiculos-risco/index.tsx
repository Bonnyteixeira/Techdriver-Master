import React, { useEffect, useMemo, useState } from "react";
import { ShieldAlert, Eye, Ban, Unlock } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { ativarVeiculo, bloquearVeiculo, listarVeiculos, Veiculo } from "../../../../services/veiculos.service";
import { listarCorridas, Corrida } from "../../../../services/corridas.service";
import {
  advertirAlvo, fraudesService, Fraude, ocorrenciasService, Ocorrencia, riscoOverlayService, RiscoOverlay,
} from "../../../../services/seguranca-risco-mock.service";
import { classificarRisco, NivelRiscoBadge, SectionCard, SegurancaPageHeader, SegurancaTopNav } from "../../components/shared";

function vencida(dataIso: string | null | undefined): boolean {
  if (!dataIso) return false;
  return new Date(dataIso).getTime() < Date.now();
}

const VeiculosRiscoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [veiculos, setVeiculos] = useState<Veiculo[]>([]);
  const [corridas, setCorridas] = useState<Corrida[]>([]);
  const [ocorrencias, setOcorrencias] = useState<Ocorrencia[]>([]);
  const [fraudes, setFraudes] = useState<Fraude[]>([]);
  const [overlay, setOverlay] = useState<RiscoOverlay[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<Veiculo | null>(null);
  const [motivo, setMotivo] = useState("");

  const carregar = () => {
    setLoading(true);
    Promise.all([
      listarVeiculos({ tenantId: rede.tenantId, limit: 200 }),
      listarCorridas({ tenantId: rede.tenantId, limit: 500 }),
      ocorrenciasService.list(rede.tenantId),
      fraudesService.list(rede.tenantId),
      riscoOverlayService.list("VEICULO", rede.tenantId),
    ]).then(([ve, co, oc, fr, ov]) => {
      setVeiculos(ve.data); setCorridas(co.data); setOcorrencias(oc); setFraudes(fr); setOverlay(ov);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const linhas = useMemo(() => veiculos.map((v) => {
    const corridasDoVeiculo = new Set(corridas.filter((c) => c.veiculoId === v.id).map((c) => c.id));
    const sinistros = ocorrencias.filter((o) => o.corridaId && corridasDoVeiculo.has(o.corridaId) && (o.tipo === "ACIDENTE" || o.tipo === "DANO_VEICULO")).length;
    const documentacaoVencida = vencida(v.seguroExpiry);
    const vistoriaVencida = vencida(v.vistoriaExpiry);
    const irregularidades = fraudes.filter((f) => f.alvoId === v.id).length;
    const monitorando = overlay.find((o) => o.alvoId === v.id)?.monitorando ?? false;
    const pontos = sinistros * 2 + irregularidades * 2 + (documentacaoVencida ? 3 : 0) + (vistoriaVencida ? 3 : 0);
    return { veiculo: v, sinistros, documentacaoVencida, vistoriaVencida, irregularidades, monitorando, pontos, classificacao: classificarRisco(pontos) };
  }).sort((a, b) => b.pontos - a.pontos), [veiculos, corridas, ocorrencias, fraudes, overlay]);

  const toggleMonitorar = async (v: Veiculo, atual: boolean) => {
    await riscoOverlayService.setMonitorando("VEICULO", v.id, v.tenantId, !atual, user?.name ?? "Sistema");
    carregar();
  };

  const advertir = (v: Veiculo) => {
    advertirAlvo(v.tenantId, user?.name ?? "Sistema", "Veículos de Risco", `${v.marca} ${v.modelo} — ${v.placa}`);
    carregar();
  };

  const confirmarBloqueio = async () => {
    if (!modal || !motivo.trim()) return;
    await bloquearVeiculo(modal.id, motivo);
    setModal(null);
    setMotivo("");
    carregar();
  };

  const desbloquear = async (v: Veiculo) => {
    await ativarVeiculo(v.id);
    carregar();
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SegurancaPageHeader title="Veículos de Risco" subtitle="Controle operacional de documentação, sinistros e irregularidades da frota." />
      <SegurancaTopNav />
      <RedeVisaoBar />

      <SectionCard title="Veículos" description={`${linhas.length} veículo(s) analisado(s).`} accent="#34D399">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Veículo</th>
                <th className="px-4 py-2.5">Placa</th>
                <th className="px-4 py-2.5">Documentação</th>
                <th className="px-4 py-2.5">Vistoria</th>
                <th className="px-4 py-2.5">Sinistros</th>
                <th className="px-4 py-2.5">Irregularidades</th>
                <th className="px-4 py-2.5">Classificação</th>
                <th className="px-4 py-2.5">Ações</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : linhas.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-10 text-center text-neutral-400">Nenhum veículo encontrado.</td></tr>
              ) : linhas.map((l) => (
                <tr key={l.veiculo.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{l.veiculo.marca} {l.veiculo.modelo}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.veiculo.placa}</td>
                  <td className="px-4 py-2.5 align-middle">{l.documentacaoVencida ? <span className="text-red-300">Vencida</span> : <span className="text-emerald-300">Em dia</span>}</td>
                  <td className="px-4 py-2.5 align-middle">{l.vistoriaVencida ? <span className="text-red-300">Vencida</span> : <span className="text-emerald-300">Em dia</span>}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.sinistros}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-300">{l.irregularidades}</td>
                  <td className="px-4 py-2.5 align-middle"><NivelRiscoBadge nivel={l.classificacao} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button title="Monitorar" onClick={() => void toggleMonitorar(l.veiculo, l.monitorando)} className={`rounded-lg border p-1.5 transition ${l.monitorando ? "border-sky-700 bg-sky-500/10 text-sky-300" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-sky-600"}`}><Eye size={14} /></button>
                      <button title="Advertir" onClick={() => advertir(l.veiculo)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-amber-600 hover:text-amber-300"><ShieldAlert size={14} /></button>
                      {l.veiculo.status !== "BLOQUEADO" ? (
                        <button title="Bloquear" onClick={() => setModal(l.veiculo)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-red-600 hover:text-red-300"><Ban size={14} /></button>
                      ) : (
                        <button title="Desbloquear" onClick={() => void desbloquear(l.veiculo)} className="rounded-lg border border-neutral-700 bg-neutral-800 p-1.5 text-neutral-300 transition hover:border-emerald-600 hover:text-emerald-300"><Unlock size={14} /></button>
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
          <DialogHeader><DialogTitle>Bloquear Veículo</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">{modal?.marca} {modal?.modelo} — {modal?.placa}</p>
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

export default VeiculosRiscoPage;
