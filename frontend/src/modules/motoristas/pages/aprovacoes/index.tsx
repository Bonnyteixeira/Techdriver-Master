import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, RefreshCw, Upload, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { listarMotoristas, Motorista } from "../../../../services/motoristas.service";
import { documentosEnviadosService, DocumentoEnviado, StatusDocumento, TipoDocumento, tiposDocumentoService } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, MotivoDialog } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const FILTROS: { value: StatusDocumento | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "APROVADO", label: "Aprovado" },
  { value: "REPROVADO", label: "Reprovado" },
];

const STATUS_CLS: Record<StatusDocumento, string> = {
  PENDENTE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  APROVADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  REPROVADO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const Aprovacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [documentos, setDocumentos] = useState<DocumentoEnviado[]>([]);
  const [filtro, setFiltro] = useState<StatusDocumento | "TODOS">("PENDENTE");
  const [loading, setLoading] = useState(true);
  const [visualizando, setVisualizando] = useState<DocumentoEnviado | null>(null);
  const [reprovando, setReprovando] = useState<DocumentoEnviado | null>(null);
  const [motoristas, setMotoristas] = useState<Motorista[]>([]);
  const [tipos, setTipos] = useState<TipoDocumento[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [enviarMotoristaId, setEnviarMotoristaId] = useState("");
  const [enviarTipoId, setEnviarTipoId] = useState("");
  const [enviarArquivo, setEnviarArquivo] = useState<{ base64: string; nome: string } | null>(null);

  const carregar = async () => {
    setLoading(true);
    const [motoristasRes, tiposRes, lista] = await Promise.all([
      listarMotoristas({ tenantId: rede.tenantId, limit: 200 }),
      tiposDocumentoService.list(rede.tenantId),
      documentosEnviadosService.list(undefined, rede.tenantId),
    ]);
    setMotoristas(motoristasRes.data);
    setTipos(tiposRes);
    setDocumentos(lista);
    setLoading(false);
  };

  useEffect(() => { void carregar(); }, [rede.tenantId]);

  const enviarDocumento = async () => {
    if (!enviarMotoristaId || !enviarTipoId || !enviarArquivo) return;
    const novo = await documentosEnviadosService.enviar(enviarMotoristaId, enviarTipoId, enviarArquivo.base64, enviarArquivo.nome);
    setDocumentos((prev) => [novo, ...prev]);
    setEnviando(false);
    setEnviarMotoristaId("");
    setEnviarTipoId("");
    setEnviarArquivo(null);
  };

  const onArquivoSelecionado = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setEnviarArquivo({ base64: String(reader.result ?? ""), nome: file.name });
    reader.readAsDataURL(file);
  };

  const filtrados = filtro === "TODOS" ? documentos : documentos.filter((d) => d.status === filtro);

  const aprovar = async (doc: DocumentoEnviado) => {
    const atualizado = await documentosEnviadosService.decidir(doc.id, "APROVADO");
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
  };

  const reprovar = async (motivo: string) => {
    if (!reprovando) return;
    const atualizado = await documentosEnviadosService.decidir(reprovando.id, "REPROVADO", motivo);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === reprovando.id ? atualizado : d)));
  };

  const solicitarReenvio = async (doc: DocumentoEnviado) => {
    const atualizado = await documentosEnviadosService.solicitarReenvio(doc.id);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Aprovações" subtitle="Central de análise documental dos motoristas." helpKey="motoristas.aprovacoes" back />
      <MotoristasTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-nowrap gap-2 overflow-x-auto">
          {FILTROS.map((f) => (
            <button key={f.value} onClick={() => setFiltro(f.value)} className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-medium transition ${filtro === f.value ? "bg-[#0055FF] text-white" : "bg-neutral-900 text-neutral-300 hover:bg-neutral-800 border border-neutral-800"}`}>
              {f.label}
            </button>
          ))}
        </div>
        <button onClick={() => setEnviando(true)} className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#0055FF] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#0044CC] transition">
          <Upload size={14} /> Enviar Documento
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Motorista</th>
              <th className="px-4 py-3">Documento</th>
              <th className="px-4 py-3">Data Envio</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Ações</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando fila de aprovação...</td></tr>
            ) : filtrados.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhum documento nesta situação.</td></tr>
            ) : filtrados.map((doc) => (
              <tr key={doc.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{doc.motoristaNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-300">{doc.tipoDocumentoNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{new Date(doc.dataEnvio).toLocaleDateString("pt-BR")}</td>
                <td className="px-4 py-2.5 align-middle">
                  <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_CLS[doc.status]}`}>{doc.status === "PENDENTE" ? "Pendente" : doc.status === "APROVADO" ? "Aprovado" : "Reprovado"}</span>
                  {doc.motivoReprovacao && <p className="mt-1 max-w-xs truncate text-[11px] text-red-400" title={doc.motivoReprovacao}>{doc.motivoReprovacao}</p>}
                </td>
                <td className="px-4 py-2.5 align-middle">
                  <div className="flex flex-wrap gap-1.5">
                    <button onClick={() => setVisualizando(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-blue-500 hover:text-white transition"><Eye size={14} /></button>
                    {doc.status === "PENDENTE" && (
                      <>
                        <button onClick={() => void aprovar(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-800/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 transition"><CheckCircle2 size={14} /></button>
                        <button onClick={() => setReprovando(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-800/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 transition"><XCircle size={14} /></button>
                        <button onClick={() => void solicitarReenvio(doc)} className="flex h-8 w-8 items-center justify-center rounded-lg border border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-amber-500 hover:text-white transition"><RefreshCw size={14} /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={!!visualizando} onOpenChange={(open) => !open && setVisualizando(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{visualizando?.tipoDocumentoNome} — {visualizando?.motoristaNome}</DialogTitle>
          </DialogHeader>
          {visualizando && <img src={visualizando.arquivoUrl} alt={visualizando.tipoDocumentoNome} className="w-full rounded-lg border border-neutral-800" />}
        </DialogContent>
      </Dialog>

      <Dialog open={enviando} onOpenChange={setEnviando}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Enviar Documento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Motorista</label>
              <select value={enviarMotoristaId} onChange={(e) => setEnviarMotoristaId(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white">
                <option value="">Selecione...</option>
                {motoristas.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Tipo de Documento</label>
              <select value={enviarTipoId} onChange={(e) => setEnviarTipoId(e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm text-white">
                <option value="">Selecione...</option>
                {tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs uppercase tracking-[0.15em] text-neutral-400">Arquivo</label>
              <input type="file" accept="image/*,.pdf" onChange={(e) => onArquivoSelecionado(e.target.files?.[0])} className="w-full text-sm text-neutral-300" />
              {enviarArquivo && <p className="mt-1 text-xs text-emerald-400">{enviarArquivo.nome}</p>}
            </div>
            <button
              disabled={!enviarMotoristaId || !enviarTipoId || !enviarArquivo}
              onClick={() => void enviarDocumento()}
              className="w-full rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-medium text-white transition hover:bg-[#0044CC] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Enviar para Análise
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <MotivoDialog
        open={!!reprovando}
        onOpenChange={(open) => !open && setReprovando(null)}
        title={`Reprovar documento — ${reprovando?.motoristaNome ?? ""}`}
        description="O motivo da reprovação é obrigatório e será exibido ao motorista."
        confirmLabel="Reprovar Documento"
        destructive
        onConfirm={reprovar}
      />
    </div>
  );
};

export default Aprovacoes;
