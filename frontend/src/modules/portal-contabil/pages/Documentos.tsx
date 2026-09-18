import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { usePortal } from "../PortalContext";
import { portalContabilService } from "../../../services/portal-contabil.service";
import { Badge, Card, ErrorBox, Loading, PageTitle, Empty, SemFranquia, baixarDataUrl } from "../ui";

type Doc = { id: string; nome: string; categoria: string; tipoArquivo: string; tamanhoBytes: number; status: string; criadoEm: string };

const Documentos: React.FC = () => {
  const { atual, franquias, carregando: ctxLoad, pode } = usePortal();
  const [docs, setDocs] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [baixando, setBaixando] = useState<string | null>(null);

  useEffect(() => {
    if (!atual) return;
    setLoading(true); setErro(null);
    portalContabilService.documentos(atual.tenantId)
      .then(setDocs)
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão de visualização de documentos nesta franquia."))
      .finally(() => setLoading(false));
  }, [atual]);

  const baixar = async (d: Doc) => {
    if (!atual) return;
    setBaixando(d.id);
    try {
      const r = await portalContabilService.baixarDocumento(atual.tenantId, d.id);
      baixarDataUrl(r.arquivo, r.nome || d.nome);
    } catch (e) {
      const msg = (e as { response?: { data?: { message?: string } } })?.response?.data?.message;
      alert(msg ?? "Você não tem permissão de download nesta franquia.");
    } finally { setBaixando(null); }
  };

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Documentos" /><SemFranquia /></>;
  const podeBaixar = pode("documentos", "download");

  return (
    <>
      <PageTitle title="Documentos" subtitle={`${atual?.nome ?? ""} — documentos fiscais/contábeis disponibilizados pela franquia.`} />
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && !erro && (docs.length === 0 ? <Empty>Nenhum documento disponível.</Empty> : (
        <Card className="overflow-x-auto p-0" accent="#3C82FF">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-neutral-800 text-left text-xs uppercase text-neutral-500">
              <th className="p-3">Documento</th><th className="p-3">Categoria</th><th className="p-3">Status</th><th className="p-3">Data</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {docs.map((d) => (
                <tr key={d.id} className="border-b border-neutral-800/50">
                  <td className="p-3 text-neutral-200">{d.nome} <span className="text-xs text-neutral-600">({(d.tamanhoBytes / 1024).toFixed(0)} KB)</span></td>
                  <td className="p-3 text-neutral-400">{d.categoria}</td>
                  <td className="p-3"><Badge>{d.status}</Badge></td>
                  <td className="p-3 text-neutral-500">{new Date(d.criadoEm).toLocaleDateString("pt-BR")}</td>
                  <td className="p-3 text-right">
                    <button
                      disabled={!podeBaixar || baixando === d.id}
                      onClick={() => baixar(d)}
                      title={podeBaixar ? "Baixar" : "Sem permissão de download nesta franquia"}
                      className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-40"
                    ><Download size={13} /> Baixar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ))}
    </>
  );
};

export default Documentos;
