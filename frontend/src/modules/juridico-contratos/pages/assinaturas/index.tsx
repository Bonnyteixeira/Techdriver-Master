import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Download, Check, X as XIcon, RotateCcw } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { assinaturasService, Assinatura, StatusAssinatura } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatusAssinaturaBadge, exportarCsv } from "../../components/shared";

interface FormAssinatura {
  documentoNome: string; assinanteNome: string; assinanteEmail: string; dataEnvio: string; validade: string;
}
const FORM_VAZIO: FormAssinatura = { documentoNome: "", assinanteNome: "", assinanteEmail: "", dataEnvio: new Date().toISOString().slice(0, 10), validade: "" };

const Assinaturas: React.FC = () => {
  const rede = useRedeVisao();
  const [assinaturas, setAssinaturas] = useState<Assinatura[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormAssinatura>(FORM_VAZIO);
  const [filtroStatus, setFiltroStatus] = useState<"TODAS" | StatusAssinatura>("TODAS");

  const carregar = () => {
    setLoading(true);
    assinaturasService.list(rede.tenantId).then(setAssinaturas).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtradas = useMemo(() => filtroStatus === "TODAS" ? assinaturas : assinaturas.filter((a) => a.status === filtroStatus), [assinaturas, filtroStatus]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setModalAberto(true); };
  const salvar = async () => {
    if (!form.documentoNome.trim() || !form.assinanteNome.trim() || !form.assinanteEmail.trim() || !form.dataEnvio) return;
    await assinaturasService.create({
      documentoNome: form.documentoNome.trim(), assinanteNome: form.assinanteNome.trim(), assinanteEmail: form.assinanteEmail.trim(),
      dataEnvio: form.dataEnvio, validade: form.validade || undefined, status: "AGUARDANDO", tenantId: rede.tenantId ?? "",
    });
    setModalAberto(false);
    carregar();
  };

  const mudarStatus = async (a: Assinatura, status: StatusAssinatura) => {
    await assinaturasService.updateStatus(a.id, status);
    carregar();
  };

  const remover = async (a: Assinatura) => {
    if (!window.confirm(`Excluir a assinatura de "${a.documentoNome}"?`)) return;
    await assinaturasService.remove(a.id);
    carregar();
  };

  const exportar = () => {
    const header = ["Documento", "Assinante", "E-mail", "Envio", "Validade", "Status"];
    const rows = filtradas.map((a) => [a.documentoNome, a.assinanteNome, a.assinanteEmail, fmtDate(a.dataEnvio), a.validade ? fmtDate(a.validade) : "—", a.status]);
    exportarCsv("assinaturas-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Assinaturas"
        subtitle="Acompanhamento manual do status de documentos em processo de assinatura (fora da plataforma)."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Assinatura</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap gap-1.5">
        {(["TODAS", "AGUARDANDO", "ASSINADO", "RECUSADO", "CANCELADO"] as const).map((s) => (
          <button key={s} onClick={() => setFiltroStatus(s)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroStatus === s ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>
            {s === "TODAS" ? "Todas" : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <SectionCard title="Documentos para Assinatura" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Documento</th><th className="px-4 py-3">Assinante</th><th className="px-4 py-3">Envio</th><th className="px-4 py-3">Validade</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : filtradas.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma assinatura cadastrada.</td></tr>
              ) : filtradas.map((a) => (
                <tr key={a.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{a.documentoNome}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{a.assinanteNome} <span className="text-neutral-600">({a.assinanteEmail})</span></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(a.dataEnvio)}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{a.validade ? fmtDate(a.validade) : "—"}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusAssinaturaBadge status={a.status} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <div className="flex gap-1.5">
                      {a.status === "AGUARDANDO" && (
                        <>
                          <button onClick={() => void mudarStatus(a, "ASSINADO")} title="Marcar como assinado" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-emerald-400 transition hover:border-emerald-500"><Check size={14} /></button>
                          <button onClick={() => void mudarStatus(a, "RECUSADO")} title="Marcar como recusado" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-red-400 transition hover:border-red-500"><XIcon size={14} /></button>
                        </>
                      )}
                      {(a.status === "RECUSADO" || a.status === "CANCELADO") && (
                        <button onClick={() => void mudarStatus(a, "AGUARDANDO")} title="Reenviar" className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><RotateCcw size={14} /></button>
                      )}
                      <button onClick={() => void remover(a)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Assinatura</DialogTitle></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Documento *</label>
              <input value={form.documentoNome} onChange={(e) => setForm({ ...form, documentoNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Assinante *</label>
              <input value={form.assinanteNome} onChange={(e) => setForm({ ...form, assinanteNome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">E-mail *</label>
              <input type="email" value={form.assinanteEmail} onChange={(e) => setForm({ ...form, assinanteEmail: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data de Envio *</label>
              <input type="date" value={form.dataEnvio} onChange={(e) => setForm({ ...form, dataEnvio: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Validade</label>
              <input type="date" value={form.validade} onChange={(e) => setForm({ ...form, validade: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.documentoNome.trim() || !form.assinanteNome.trim() || !form.assinanteEmail.trim() || !form.dataEnvio} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Registrar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Assinaturas;
