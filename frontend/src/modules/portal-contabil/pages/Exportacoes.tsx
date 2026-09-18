import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { usePortal } from "../PortalContext";
import { portalContabilService, ExportacaoPortal } from "../../../services/portal-contabil.service";
import { Badge, Card, Empty, ErrorBox, Loading, PageTitle, SemFranquia, baixarDataUrl } from "../ui";

const MODULOS = [
  { id: "dre", label: "DRE (linhas)" },
  { id: "indicadores", label: "Indicadores" },
  { id: "movimentacoes", label: "Movimentações da carteira" },
];

const Exportacoes: React.FC = () => {
  const { atual, franquias, ano, mes, carregando: ctxLoad, pode } = usePortal();
  const [lista, setLista] = useState<ExportacaoPortal[]>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [modulo, setModulo] = useState("dre");
  const [formato, setFormato] = useState("CSV");
  const [criando, setCriando] = useState(false);

  const carregar = () => {
    if (!atual) return;
    setLoading(true); setErro(null);
    portalContabilService.exportacoes(atual.tenantId)
      .then(setLista)
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão para exportações nesta franquia."))
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [atual]);

  const criar = async () => {
    if (!atual) return;
    setCriando(true);
    try {
      await portalContabilService.criarExportacao(atual.tenantId, { modulo, formato, filtros: { ano, mes, regime: "competencia" } });
      carregar();
    } catch (e) {
      alert((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Falha.");
    } finally { setCriando(false); }
  };

  const baixar = async (e: ExportacaoPortal) => {
    if (!atual) return;
    try {
      const r = await portalContabilService.baixarExportacao(atual.tenantId, e.id);
      const ext = (r as { ext?: string }).ext ?? (e.formato === "XLSX" ? "xls" : e.formato === "PDF" ? "pdf" : "csv");
      baixarDataUrl(r.arquivo, `${e.modulo}-${ano}-${String(mes).padStart(2, "0")}.${ext}`);
    } catch (err) {
      alert((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Sem permissão de download.");
    }
  };

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Exportações" /><SemFranquia /></>;
  const podeCriar = pode("exportacoes", "create");
  const podeBaixar = pode("exportacoes", "download");

  return (
    <>
      <PageTitle title="Exportações" subtitle={`${atual?.nome ?? ""} — extrações auditadas e idempotentes. Requisições idênticas retornam o mesmo arquivo.`} />
      {podeCriar && (
        <Card className="mb-4" accent="#3C82FF">
          <div className="flex flex-wrap items-center gap-2">
            <select value={modulo} onChange={(e) => setModulo(e.target.value)} className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm text-white">
              {MODULOS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
            <select value={formato} onChange={(e) => setFormato(e.target.value)} className="rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm text-white">
              {["CSV", "XLSX", "PDF"].map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
            <span className="text-xs text-neutral-500">{String(mes).padStart(2, "0")}/{ano}</span>
            <button onClick={criar} disabled={criando} className="rounded-md bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40">
              {criando ? "Gerando…" : "Gerar exportação"}
            </button>
          </div>
        </Card>
      )}
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && !erro && (lista.length === 0 ? <Empty>Nenhuma exportação.</Empty> : (
        <Card className="overflow-x-auto p-0" accent="#22C55E">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-neutral-800 text-left text-xs uppercase text-neutral-500">
              <th className="p-3">Módulo</th><th className="p-3">Formato</th><th className="p-3">Linhas</th><th className="p-3">Hash</th><th className="p-3">Status</th><th className="p-3">Criada</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {lista.map((e) => (
                <tr key={e.id} className="border-b border-neutral-800/50">
                  <td className="p-3 text-neutral-200">{e.modulo}</td>
                  <td className="p-3 text-neutral-400">{e.formato}</td>
                  <td className="p-3 text-neutral-400">{e.linhas ?? "—"}</td>
                  <td className="p-3 font-mono text-[11px] text-neutral-500">{e.conteudoHash ? `${e.conteudoHash.slice(0, 12)}…` : "—"}</td>
                  <td className="p-3"><Badge>{e.status}</Badge></td>
                  <td className="p-3 text-neutral-500">{new Date(e.criadoEm).toLocaleString("pt-BR")}</td>
                  <td className="p-3 text-right">
                    <button disabled={!podeBaixar || e.status !== "DISPONIVEL"} onClick={() => baixar(e)}
                      className="inline-flex items-center gap-1 rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-800 disabled:opacity-40">
                      <Download size={13} /> CSV
                    </button>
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

export default Exportacoes;
