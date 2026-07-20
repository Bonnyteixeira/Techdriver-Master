import React, { useEffect, useMemo, useState } from "react";
import { Plus, Trash2, Download, FileText } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { documentosJuridicosService, DocumentoJuridico, CATEGORIAS_DOCUMENTO_JURIDICO } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, UploadArea, exportarCsv } from "../../components/shared";

interface FormDocumento {
  titulo: string; categoria: string; responsavel: string; observacoes: string; arquivo: string | null; arquivoNome: string | null;
}
const FORM_VAZIO: FormDocumento = { titulo: "", categoria: "Contratos", responsavel: "", observacoes: "", arquivo: null, arquivoNome: null };

const DocumentosJuridicos: React.FC = () => {
  const rede = useRedeVisao();
  const [documentos, setDocumentos] = useState<DocumentoJuridico[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormDocumento>(FORM_VAZIO);
  const [filtroCategoria, setFiltroCategoria] = useState<"TODAS" | string>("TODAS");

  const carregar = () => {
    setLoading(true);
    documentosJuridicosService.list(rede.tenantId).then(setDocumentos).finally(() => setLoading(false));
  };
  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => filtroCategoria === "TODAS" ? documentos : documentos.filter((d) => d.categoria === filtroCategoria), [documentos, filtroCategoria]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setModalAberto(true); };
  const salvar = async () => {
    if (!form.titulo.trim() || !form.arquivo) return;
    await documentosJuridicosService.create({
      titulo: form.titulo.trim(), categoria: form.categoria, responsavel: form.responsavel.trim() || undefined,
      observacoes: form.observacoes.trim() || undefined, arquivo: form.arquivo, arquivoNome: form.arquivoNome ?? "arquivo",
      data: new Date().toISOString().slice(0, 10), tenantId: rede.tenantId ?? "",
    });
    setModalAberto(false);
    carregar();
  };

  const remover = async (d: DocumentoJuridico) => {
    if (!window.confirm(`Excluir o documento "${d.titulo}"?`)) return;
    await documentosJuridicosService.remove(d.id);
    carregar();
  };

  const exportar = () => {
    const header = ["Título", "Categoria", "Data", "Responsável"];
    const rows = filtrados.map((d) => [d.titulo, d.categoria, fmtDate(d.data), d.responsavel ?? "—"]);
    exportarCsv("documentos-juridicos", header, rows);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Documentos Jurídicos"
        subtitle="Biblioteca central de documentos jurídicos organizados por categoria."
        actions={
          <>
            <button onClick={exportar} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Plus size={16} /> Novo Documento</button>
          </>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setFiltroCategoria("TODAS")} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroCategoria === "TODAS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Todas</button>
        {CATEGORIAS_DOCUMENTO_JURIDICO.map((c) => (
          <button key={c} onClick={() => setFiltroCategoria(c)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${filtroCategoria === c ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{c}</button>
        ))}
      </div>

      {loading ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p>
      ) : filtrados.length === 0 ? (
        <SectionCard title="Documentos"><p className="py-6 text-center text-sm text-neutral-400">Nenhum documento cadastrado nesta categoria.</p></SectionCard>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((d) => (
            <div key={d.id} className="rounded-xl border border-neutral-800 bg-neutral-900 p-4 shadow-md">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <FileText size={20} className="mt-0.5 shrink-0 text-[#3C82FF]" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{d.titulo}</p>
                    <p className="text-xs text-neutral-500">{d.categoria} · {fmtDate(d.data)}</p>
                  </div>
                </div>
                <button onClick={() => void remover(d)} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-950 text-neutral-400 transition hover:border-red-500 hover:text-white"><Trash2 size={13} /></button>
              </div>
              {d.responsavel && <p className="mt-2 text-xs text-neutral-400">Responsável: {d.responsavel}</p>}
              {d.observacoes && <p className="mt-1 text-xs text-neutral-500 line-clamp-2">{d.observacoes}</p>}
              <a href={d.arquivo} download={d.arquivoNome} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#3C82FF] hover:text-[#0055FF]"><Download size={12} /> Baixar {d.arquivoNome}</a>
            </div>
          ))}
        </div>
      )}

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Novo Documento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Título *</label>
                <input value={form.titulo} onChange={(e) => setForm({ ...form, titulo: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria *</label>
                <select value={form.categoria} onChange={(e) => setForm({ ...form, categoria: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500">
                  {CATEGORIAS_DOCUMENTO_JURIDICO.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Responsável</label>
                <input value={form.responsavel} onChange={(e) => setForm({ ...form, responsavel: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Observações</label>
                <textarea value={form.observacoes} onChange={(e) => setForm({ ...form, observacoes: e.target.value })} rows={2} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <UploadArea label="Arquivo *" value={form.arquivo} nomeArquivo={form.arquivoNome}
              onChange={(dataUrl, nome) => setForm({ ...form, arquivo: dataUrl, arquivoNome: nome })}
              onClear={() => setForm({ ...form, arquivo: null, arquivoNome: null })} />
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.titulo.trim() || !form.arquivo} onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">Salvar</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default DocumentosJuridicos;
