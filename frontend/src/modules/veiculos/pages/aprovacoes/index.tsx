import React, { useEffect, useState } from "react";
import { CheckCircle2, Eye, RefreshCw, XCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../../../../components/ui/dialog";
import { listarVeiculos } from "../../../../services/veiculos.service";
import { documentosVeiculoService, DocumentoVeiculoEnviado, StatusDocumentoVeiculo, tiposDocumentoVeiculoService } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, MotivoDialog, TableCard } from "../../components/shared";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const FILTROS: { value: StatusDocumentoVeiculo | "TODOS"; label: string }[] = [
  { value: "TODOS", label: "Todos" },
  { value: "PENDENTE", label: "Pendente" },
  { value: "APROVADO", label: "Aprovado" },
  { value: "REPROVADO", label: "Reprovado" },
];

const STATUS_CLS: Record<StatusDocumentoVeiculo, string> = {
  PENDENTE: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  APROVADO: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
  REPROVADO: "text-red-300 bg-red-500/10 border-red-800/40",
};

const Aprovacoes: React.FC = () => {
  const rede = useRedeVisao();
  const [documentos, setDocumentos] = useState<DocumentoVeiculoEnviado[]>([]);
  const [filtro, setFiltro] = useState<StatusDocumentoVeiculo | "TODOS">("PENDENTE");
  const [loading, setLoading] = useState(true);
  const [visualizando, setVisualizando] = useState<DocumentoVeiculoEnviado | null>(null);
  const [reprovando, setReprovando] = useState<DocumentoVeiculoEnviado | null>(null);

  const carregar = async () => {
    setLoading(true);
    const [veiculosRes, tipos] = await Promise.all([
      listarVeiculos({ tenantId: rede.tenantId, limit: 8 }),
      tiposDocumentoVeiculoService.list(),
    ]);
    veiculosRes.data.forEach((v) => documentosVeiculoService.seedParaVeiculo(v.id, v.placa, tipos));
    const lista = await documentosVeiculoService.list();
    setDocumentos(lista);
    setLoading(false);
  };

  useEffect(() => { void carregar(); }, [rede.tenantId]);

  const filtrados = filtro === "TODOS" ? documentos : documentos.filter((d) => d.status === filtro);

  const aprovar = async (doc: DocumentoVeiculoEnviado) => {
    const atualizado = await documentosVeiculoService.decidir(doc.id, "APROVADO");
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
  };

  const reprovar = async (motivo: string) => {
    if (!reprovando) return;
    const atualizado = await documentosVeiculoService.decidir(reprovando.id, "REPROVADO", motivo);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === reprovando.id ? atualizado : d)));
  };

  const solicitarReenvio = async (doc: DocumentoVeiculoEnviado) => {
    const atualizado = await documentosVeiculoService.solicitarReenvio(doc.id);
    if (atualizado) setDocumentos((prev) => prev.map((d) => (d.id === doc.id ? atualizado : d)));
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Aprovações" subtitle="Central de validação documental dos veículos." back />
      <VeiculosTopNav />
      <RedeVisaoBar />

      <div className="flex flex-nowrap gap-2 overflow-x-auto rounded-xl border border-neutral-800/70 bg-neutral-950/50 p-1" style={{ boxShadow: "inset 0 0 0 1px #3C82FF0f" }}>
        {FILTROS.map((f) => {
          const on = filtro === f.value;
          return (
            <button
              key={f.value}
              onClick={() => setFiltro(f.value)}
              aria-pressed={on}
              className="group relative shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold transition-all duration-200"
              style={
                on
                  ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff, #0044dd)", color: "#fff", boxShadow: "0 0 16px #3C82FF66, inset 0 1px 0 #ffffff33" }
                  : { borderColor: "#404040", background: "#1f1f1fcc", color: "#a3a3a3" }
              }
            >
              {!on && <span className="pointer-events-none absolute inset-0 rounded-full opacity-0 transition-opacity duration-200 group-hover:opacity-100" style={{ boxShadow: "inset 0 0 0 1px #3C82FF66, 0 0 12px #3C82FF33" }} />}
              <span className="relative">{f.label}</span>
            </button>
          );
        })}
      </div>

      <TableCard>
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Veículo</th>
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
                <td className="px-4 py-2.5 align-middle font-semibold text-white">{doc.veiculoPlaca}</td>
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
      </TableCard>

      <Dialog open={!!visualizando} onOpenChange={(open) => !open && setVisualizando(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{visualizando?.tipoDocumentoNome} — {visualizando?.veiculoPlaca}</DialogTitle>
          </DialogHeader>
          {visualizando && <img src={visualizando.arquivoUrl} alt={visualizando.tipoDocumentoNome} className="w-full rounded-lg border border-neutral-800" />}
        </DialogContent>
      </Dialog>

      <MotivoDialog
        open={!!reprovando}
        onOpenChange={(open) => !open && setReprovando(null)}
        title={`Reprovar documento — ${reprovando?.veiculoPlaca ?? ""}`}
        description="O motivo da reprovação é obrigatório."
        confirmLabel="Reprovar Documento"
        destructive
        onConfirm={reprovar}
      />
    </div>
  );
};

export default Aprovacoes;
