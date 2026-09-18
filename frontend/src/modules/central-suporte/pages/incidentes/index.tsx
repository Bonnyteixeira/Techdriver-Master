import React, { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { IncidentStage, supportService, SupportTicket, TicketCategory, TicketPriority } from "../../../../services/support.service";
import { EtapaIncidenteBadge, ETAPA_INCIDENTE_LABEL, PrioridadeBadge, SectionCard, SuportePageHeader, SuporteTopNav, TenantSelectField } from "../../components/shared";

const TIPOS_INCIDENTE: { label: string; category: TicketCategory; prioridade: TicketPriority }[] = [
  { label: "Sistema Fora do Ar", category: "TECNICO", prioridade: "CRITICA" },
  { label: "Erro de Integração", category: "TECNICO", prioridade: "URGENTE" },
  { label: "Falha de Pagamento", category: "FINANCEIRO", prioridade: "URGENTE" },
  { label: "Falha de Aplicativo", category: "TECNICO", prioridade: "ALTA" },
  { label: "Falha Operacional", category: "OPERACIONAL", prioridade: "ALTA" },
  { label: "Erro Crítico", category: "TECNICO", prioridade: "CRITICA" },
];

const ETAPAS: IncidentStage[] = ["ABERTO", "INVESTIGANDO", "CORRIGINDO", "MONITORANDO", "RESOLVIDO"];

const FORM_VAZIO = { tenantId: "", subject: "", tipo: TIPOS_INCIDENTE[0].label, description: "" };

const IncidentesPage: React.FC = () => {
  const rede = useRedeVisao();
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    supportService.list({ tenantId: rede.tenantId, tipo: "INCIDENTE" }).then(setTickets).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const ativos = useMemo(() => tickets.filter((t) => t.incidentStage !== "RESOLVIDO"), [tickets]);
  const resolvidos = useMemo(() => tickets.filter((t) => t.incidentStage === "RESOLVIDO"), [tickets]);

  const abrirNovo = () => { setForm({ ...FORM_VAZIO, tenantId: rede.tenantId ?? "" }); setModalAberto(true); };

  const salvar = async () => {
    const tenantId = rede.isMaster ? form.tenantId : rede.tenantId;
    if (!tenantId || !form.subject.trim() || !form.description.trim()) return;
    setSalvando(true);
    const tipoSel = TIPOS_INCIDENTE.find((t) => t.label === form.tipo)!;
    await supportService.create({
      tenantId, subject: form.subject, description: form.description, category: tipoSel.category, priority: tipoSel.prioridade,
      tipo: "INCIDENTE", subcategoria: tipoSel.label,
    });
    setSalvando(false);
    setModalAberto(false);
    carregar();
  };

  // Só avança/recua uma etapa por vez — o backend agora rejeita saltos
  // (ex.: ABERTO direto pra RESOLVIDO); a UI só oferece o que é permitido.
  const etapaPermitida = (atual: IncidentStage | null | undefined, alvo: IncidentStage): boolean => {
    const atualIdx = atual ? ETAPAS.indexOf(atual) : -1;
    const alvoIdx = ETAPAS.indexOf(alvo);
    return atualIdx === -1 || Math.abs(alvoIdx - atualIdx) <= 1;
  };

  const avancarEtapa = async (t: SupportTicket, etapa: IncidentStage) => {
    const atualizado = await supportService.updateIncidentStage(t.id, etapa).catch(() => null);
    if (atualizado) setTickets((prev) => prev.map((x) => x.id === t.id ? atualizado : x));
    else window.alert("Não foi possível mudar para essa etapa — só é permitido avançar ou retroceder uma etapa por vez.");
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <SuportePageHeader
        title="Incidentes"
        subtitle="Problemas graves que afetam a operação da plataforma."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-500"><Plus size={16} /> Novo Incidente</button>}
      />
      <SuporteTopNav />
      <RedeVisaoBar />

      <SectionCard title="Incidentes Ativos" description={`${ativos.length} incidente(s) em andamento.`}>
        {loading ? (
          <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>
        ) : ativos.length === 0 ? (
          <p className="py-8 text-center text-sm text-neutral-400">Nenhum incidente ativo.</p>
        ) : (
          <div className="space-y-2.5">
            {ativos.map((t) => (
              <div key={t.id} className="rounded-xl border border-red-800/40 bg-red-500/5 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle size={16} className="text-red-400" />
                    <div>
                      <p className="font-semibold text-white">{t.subject}</p>
                      <p className="text-xs text-neutral-400">{t.subcategoria} · {fmtDateTime(t.createdAt)}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <PrioridadeBadge prioridade={t.priority} />
                    {t.incidentStage && <EtapaIncidenteBadge etapa={t.incidentStage} />}
                  </div>
                </div>
                <p className="mt-2 text-sm text-neutral-300">{t.description}</p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {ETAPAS.map((e) => {
                    const permitido = etapaPermitida(t.incidentStage, e);
                    return (
                      <button
                        key={e}
                        disabled={!permitido || t.incidentStage === e}
                        onClick={() => void avancarEtapa(t, e)}
                        title={permitido ? undefined : "Só é possível avançar ou retroceder uma etapa por vez"}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${t.incidentStage === e ? "border-[#0047DD] bg-[#0055FF] text-white" : permitido ? "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]" : "border-neutral-800 bg-neutral-900 text-neutral-600 cursor-not-allowed opacity-50"}`}
                      >
                        {ETAPA_INCIDENTE_LABEL[e]}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Incidentes Resolvidos" description={`${resolvidos.length} incidente(s) resolvido(s).`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Incidente</th><th className="px-4 py-2.5">Tipo</th><th className="px-4 py-2.5">Aberto em</th></tr>
            </thead>
            <tbody>
              {resolvidos.length === 0 ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-neutral-400">Nenhum incidente resolvido ainda.</td></tr>
              ) : resolvidos.map((t) => (
                <tr key={t.id} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 text-neutral-200">{t.subject}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{t.subcategoria}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDateTime(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Incidente</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <TenantSelectField tenantId={form.tenantId} onChange={(v) => setForm({ ...form, tenantId: v })} />
            <div className="space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo</label>
              <select value={form.tipo} onChange={(e) => setForm({ ...form, tipo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                {TIPOS_INCIDENTE.map((t) => <option key={t.label} value={t.label}>{t.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título</label>
              <input value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="sm:col-span-2 space-y-2.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Descrição</label>
              <textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full resize-none rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.subject.trim() || !form.description.trim() || salvando} onClick={() => void salvar()} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-500 transition disabled:opacity-50">{salvando ? "Registrando..." : "Registrar Incidente"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default IncidentesPage;
