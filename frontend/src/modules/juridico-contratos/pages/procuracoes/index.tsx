import React, { useEffect, useState } from "react";
import { Plus, Trash2, Download, Paperclip } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { procuracoesService, Procuracao, calcularStatusVencimento } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatusVencimentoBadge, UploadArea, exportarCsv, useJanelaVencimentoDias } from "../../components/shared";

interface FormProcuracao {
  titulo: string; outorgante: string; outorgado: string; dataInicial: string; dataFinal: string;
  arquivo: string | null; arquivoNome: string | null;
}
const FORM_VAZIO: FormProcuracao = { titulo: "", outorgante: "", outorgado: "", dataInicial: "", dataFinal: "", arquivo: null, arquivoNome: null };

const Procuracoes: React.FC = () => {
  const rede = useRedeVisao();
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [procuracoes, setProcuracoes] = useState<Procuracao[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormProcuracao>(FORM_VAZIO);

  const carregar = () => {
    setLoading(true);
    procuracoesService.list(rede.tenantId).then(setProcuracoes).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setModalAberto(true); };
  const salvar = async () => {
    if (!form.titulo.trim() || !form.outorgante.trim() || !form.outorgado.trim() || !form.dataInicial || !form.dataFinal) return;
    await procuracoesService.create({
      titulo: form.titulo.trim(), outorgante: form.outorgante.trim(), outorgado: form.outorgado.trim(),
      dataInicial: form.dataInicial, dataFinal: form.dataFinal, arquivo: form.arquivo, arquivoNome: form.arquivoNome,
      tenantId: rede.tenantId ?? "",
    });
    setModalAberto(false);
    carregar();
  };

  const remover = async (p: Procuracao) => {
    if (!window.confirm(`Excluir a procuração "${p.titulo}"?`)) return;
    await procuracoesService.remove(p.id);
    carregar();
  };

  const exportar = () => {
    const header = ["Título", "Outorgante", "Outorgado", "Início", "Fim", "Status"];
    const rows = procuracoes.map((p) => [p.titulo, p.outorgante, p.outorgado, fmtDate(p.dataInicial), fmtDate(p.dataFinal), calcularStatusVencimento(p.dataFinal, janela)]);
    exportarCsv("procuracoes-juridico", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Procurações"
        subtitle="Controle de procurações emitidas, com vigência e vencimento automáticos."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Nova Procuração</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Procurações Cadastradas" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-3">Título</th><th className="px-4 py-3">Outorgante</th><th className="px-4 py-3">Outorgado</th><th className="px-4 py-3">Vigência</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Ações</th></tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : procuracoes.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma procuração cadastrada.</td></tr>
              ) : procuracoes.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle font-semibold text-white"><span className="flex items-center gap-1.5">{p.titulo} {p.arquivo && <Paperclip size={12} className="text-neutral-500" />}</span></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.outorgante}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.outorgado}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(p.dataInicial)} – {fmtDate(p.dataFinal)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusVencimentoBadge status={calcularStatusVencimento(p.dataFinal, janela)} /></td>
                  <td className="px-4 py-2.5 align-middle">
                    <button onClick={() => void remover(p)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Nova Procuração</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título *</label>
                <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Outorgante *</label>
                <input value={form.outorgante} onChange={(e) => setForm({ ...form, outorgante: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Outorgado *</label>
                <input value={form.outorgado} onChange={(e) => setForm({ ...form, outorgado: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Inicial *</label>
                <input type="date" value={form.dataInicial} onChange={(e) => setForm({ ...form, dataInicial: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Data Final *</label>
                <input type="date" value={form.dataFinal} onChange={(e) => setForm({ ...form, dataFinal: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <UploadArea label="Arquivo da Procuração" value={form.arquivo} nomeArquivo={form.arquivoNome}
              onChange={(dataUrl, nome) => setForm({ ...form, arquivo: dataUrl, arquivoNome: nome })}
              onClear={() => setForm({ ...form, arquivo: null, arquivoNome: null })} />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.outorgante.trim() || !form.outorgado.trim() || !form.dataInicial || !form.dataFinal} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Procuracoes;
