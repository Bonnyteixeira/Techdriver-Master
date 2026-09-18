import React, { useEffect, useMemo, useRef, useState } from "react";
import { Upload, Eye, Download, Share2, Trash2, FileText, Files, Clock, CheckCircle2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { CategoriaSelect } from "../../../../components/ui/categoria-select";
import {
  documentosContabeisService, DocumentoContabil, CategoriaDocumento, CATEGORIAS_DOCUMENTO, EXTENSOES_PERMITIDAS,
} from "../../../../services/contabilidade-mock.service";
import { useAuth } from "../../../../contexts/AuthContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, StatTile, StatusDocumentoBadge, lerArquivoComoDataUrl } from "../../components/shared";

interface FormUpload { nome: string; categoria: CategoriaDocumento; arquivo: File | null; }
const FORM_VAZIO: FormUpload = { nome: "", categoria: "Outros", arquivo: null };

const Documentos: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const autor = user?.name ?? "Sistema";
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [documentos, setDocumentos] = useState<DocumentoContabil[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoriaFiltro, setCategoriaFiltro] = useState<"TODAS" | CategoriaDocumento>("TODAS");
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState<FormUpload>(FORM_VAZIO);
  const [enviando, setEnviando] = useState(false);
  const [visualizando, setVisualizando] = useState<DocumentoContabil | null>(null);
  const [compartilhando, setCompartilhando] = useState<DocumentoContabil | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const carregar = () => {
    setLoading(true);
    documentosContabeisService.list(rede.tenantId).then(setDocumentos).finally(() => setLoading(false));
  };

  useEffect(carregar, [rede.tenantId]);

  const filtrados = useMemo(() => categoriaFiltro === "TODAS" ? documentos : documentos.filter((d) => d.categoria === categoriaFiltro), [documentos, categoriaFiltro]);

  const abrirNovo = () => { setForm(FORM_VAZIO); setModalAberto(true); };

  const onSelecionarArquivo = (file: File | undefined) => {
    if (!file) return;
    setForm((f) => ({ ...f, arquivo: file, nome: f.nome || file.name.replace(/\.[^.]+$/, "") }));
  };

  const enviar = async () => {
    if (!form.arquivo || !form.nome.trim()) return;
    setEnviando(true);
    try {
      const dataUrl = await lerArquivoComoDataUrl(form.arquivo);
      const extensao = "." + (form.arquivo.name.split(".").pop() ?? "").toLowerCase();
      await documentosContabeisService.upload({
        tenantId: rede.tenantId ?? "",
        nome: form.nome.trim(),
        categoria: form.categoria,
        arquivo: dataUrl,
        tipoArquivo: extensao,
        tamanhoBytes: form.arquivo.size,
        autor,
        franquiaNome: rede.franquiaSelecionadaNome ?? "Toda a Rede",
      }, autor);
      setModalAberto(false);
      carregar();
    } finally {
      setEnviando(false);
    }
  };

  const excluir = async (d: DocumentoContabil) => {
    if (!window.confirm(`Excluir o documento "${d.nome}"?`)) return;
    await documentosContabeisService.remove(d.id, autor);
    carregar();
  };

  const compartilhar = () => {
    if (!compartilhando) return;
    navigator.clipboard?.writeText(`app.techdriver.com.br/contabilidade/documentos/${compartilhando.id}`).catch(() => {});
    setMensagem(`Link de "${compartilhando.nome}" copiado para a área de transferência.`);
    setCompartilhando(null);
    setTimeout(() => setMensagem(null), 4000);
  };

  const baixar = (d: DocumentoContabil) => {
    const link = document.createElement("a");
    link.href = d.arquivo;
    link.download = d.nome + d.tipoArquivo;
    link.click();
  };

  const tamanhoLegivel = (bytes: number) => bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

  const pendentes = documentos.filter((d) => d.status === "PENDENTE").length;
  const processados = documentos.filter((d) => d.status === "ENVIADO" || d.status === "PROCESSADO").length;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader
        title="Documentos Contábeis"
        subtitle="Biblioteca central de documentos da Matriz e das Franquias."
        actions={<button onClick={abrirNovo} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]"><Upload size={16} /> Novo Documento</button>}
      />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <StatTile icon={<Files size={18} />} label="Total de Documentos" value={loading ? "—" : documentos.length} accent="#3C82FF" />
        <StatTile icon={<Clock size={18} />} label="Pendentes" value={loading ? "—" : pendentes} accent="#F59E0B" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Enviados / Processados" value={loading ? "—" : processados} accent="#22C55E" />
        <StatTile icon={<FileText size={18} />} label="Categorias" value={loading ? "—" : CATEGORIAS_DOCUMENTO.length} accent="#A855F7" />
      </div>

      {mensagem && <div className="rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-2.5 text-sm text-blue-200">{mensagem}</div>}

      <div className="flex flex-wrap gap-1.5">
        <button onClick={() => setCategoriaFiltro("TODAS")} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === "TODAS" ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>Todas</button>
        {CATEGORIAS_DOCUMENTO.map((c) => (
          <button key={c} onClick={() => setCategoriaFiltro(c)} className={`rounded-full border px-3 py-1 text-xs font-semibold transition ${categoriaFiltro === c ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{c}</button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Categoria</th>
              <th className="px-4 py-3">Data</th>
              <th className="px-4 py-3">Autor</th>
              <th className="px-4 py-3">Franquia</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-10 text-center text-neutral-400">Nenhum documento enviado ainda.</td></tr>
            ) : filtrados.map((d) => (
              <tr key={d.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><FileText size={13} className="text-neutral-500" /> {d.nome}{d.tipoArquivo}</span></td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{d.categoria}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDateTime(d.criadoEm)}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{d.autor}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{d.franquiaNome}</td>
                <td className="px-4 py-2.5 align-middle"><StatusDocumentoBadge status={d.status} /></td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex gap-1.5">
                    <button onClick={() => setVisualizando(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Eye size={14} /></button>
                    <button onClick={() => baixar(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Download size={14} /></button>
                    <button onClick={() => setCompartilhando(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-[#0055FF] hover:text-white"><Share2 size={14} /></button>
                    <button onClick={() => void excluir(d)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 transition hover:border-red-500 hover:text-white"><Trash2 size={14} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent>
          <DialogHeader><DialogTitle>Novo Documento</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Nome *</label>
              <input value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Categoria *</label>
              <CategoriaSelect value={form.categoria} onChange={(v) => setForm({ ...form, categoria: v })} opcoes={CATEGORIAS_DOCUMENTO} />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Arquivo * <span className="normal-case text-neutral-600">(PDF, XML, XLSX, CSV, DOCX, ZIP)</span></label>
              <input ref={fileInputRef} type="file" accept={EXTENSOES_PERMITIDAS.join(",")} onChange={(e) => onSelecionarArquivo(e.target.files?.[0])} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none file:mr-3 file:rounded-md file:border-0 file:bg-neutral-700 file:px-3 file:py-1.5 file:text-white" />
            </div>
          </div>
          <DialogFooter>
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" disabled={!form.arquivo || !form.nome.trim() || enviando} onClick={() => void enviar()} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">{enviando ? "Enviando..." : "Enviar"}</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!visualizando} onOpenChange={(o) => !o && setVisualizando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>{visualizando?.nome}{visualizando?.tipoArquivo}</DialogTitle></DialogHeader>
          {visualizando && (
            visualizando.tipoArquivo === ".pdf" ? <iframe src={visualizando.arquivo} className="h-96 w-full rounded-lg border border-neutral-800" title={visualizando.nome} /> :
            /\.(png|jpe?g|gif|webp)$/.test(visualizando.tipoArquivo) ? <img src={visualizando.arquivo} alt={visualizando.nome} className="w-full rounded-lg" /> :
            <div className="space-y-3 text-sm text-neutral-300">
              <p>Prévia não disponível para arquivos {visualizando.tipoArquivo}. Tamanho: {tamanhoLegivel(visualizando.tamanhoBytes)}.</p>
              <button onClick={() => baixar(visualizando)} className="flex items-center gap-2 text-[#3C82FF] hover:underline"><Download size={15} /> Baixar arquivo</button>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!compartilhando} onOpenChange={(o) => !o && setCompartilhando(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Compartilhar Documento</DialogTitle></DialogHeader>
          <p className="text-sm text-neutral-400">Gerar um link de compartilhamento para "{compartilhando?.nome}"?</p>
          <DialogFooter>
            <button type="button" onClick={() => setCompartilhando(null)} className="rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-2 text-sm font-semibold text-neutral-200 hover:bg-neutral-900 transition">Cancelar</button>
            <button type="button" onClick={compartilhar} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Copiar Link</button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Documentos;
