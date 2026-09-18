import React, { useEffect, useState } from "react";
import { usePortal } from "../PortalContext";
import { portalContabilService, PacotePortal } from "../../../services/portal-contabil.service";
import { Badge, Card, Empty, ErrorBox, Loading, PageTitle, SemFranquia } from "../ui";

const Pacotes: React.FC = () => {
  const { atual, franquias, ano, mes, carregando: ctxLoad, pode } = usePortal();
  const [lista, setLista] = useState<PacotePortal[]>([]);
  const [detalhe, setDetalhe] = useState<PacotePortal | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [gerando, setGerando] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const carregar = () => {
    if (!atual) return;
    setLoading(true); setErro(null);
    portalContabilService.pacotes(atual.tenantId)
      .then(setLista)
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão para pacotes nesta franquia."))
      .finally(() => setLoading(false));
  };
  useEffect(carregar, [atual]);

  const gerar = async () => {
    if (!atual) return;
    setGerando(true); setMsg(null);
    try {
      const p = await portalContabilService.gerarPacote(atual.tenantId, ano, mes);
      setMsg(p.jaExistente ? `Conteúdo idêntico à v${p.versao} — nenhuma nova versão criada.` : `Pacote v${p.versao} gerado (${p.periodo}).`);
      carregar();
    } catch (e) {
      setMsg((e as { response?: { data?: { message?: string } } })?.response?.data?.message ?? "Falha ao gerar.");
    } finally { setGerando(false); }
  };

  const abrir = async (id: string) => {
    if (!atual) return;
    setDetalhe(await portalContabilService.obterPacote(atual.tenantId, id));
  };

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Pacotes Contábeis" /><SemFranquia /></>;

  return (
    <>
      <PageTitle
        title="Pacotes Contábeis"
        subtitle={`${atual?.nome ?? ""} — fotografia versionada e com hash dos dados oficiais do período. Nunca sobrescrito: cada mudança gera uma nova versão.`}
        actions={pode("pacotes", "create") ? (
          <button onClick={gerar} disabled={gerando} className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-40">
            {gerando ? "Gerando…" : `Gerar pacote ${String(mes).padStart(2, "0")}/${ano}`}
          </button>
        ) : undefined}
      />
      {msg && <div className="mb-3 rounded-lg border border-neutral-800 bg-neutral-900 p-2 text-xs text-neutral-300">{msg}</div>}
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && !erro && (lista.length === 0 ? <Empty>Nenhum pacote gerado.</Empty> : (
        <Card className="overflow-x-auto p-0" accent="#A855F7">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-neutral-800 text-left text-xs uppercase text-neutral-500">
              <th className="p-3">Período</th><th className="p-3">Versão</th><th className="p-3">Regime</th><th className="p-3">Hash (SHA-256)</th><th className="p-3">Status</th><th className="p-3">Gerado</th><th className="p-3"></th>
            </tr></thead>
            <tbody>
              {lista.map((p) => (
                <tr key={p.id} className="border-b border-neutral-800/50">
                  <td className="p-3 text-neutral-200">{p.periodo}</td>
                  <td className="p-3 text-neutral-300">v{p.versao}</td>
                  <td className="p-3 text-neutral-400">{p.regime}</td>
                  <td className="p-3 font-mono text-[11px] text-neutral-500">{p.conteudoHash.slice(0, 16)}…</td>
                  <td className="p-3"><Badge>{p.status}</Badge></td>
                  <td className="p-3 text-neutral-500">{new Date(p.criadoEm).toLocaleString("pt-BR")}</td>
                  <td className="p-3 text-right"><button onClick={() => abrir(p.id)} className="rounded-md border border-neutral-700 px-2 py-1 text-xs text-neutral-300 hover:bg-neutral-800">Abrir</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ))}

      {detalhe && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDetalhe(null)}>
          <div className="max-h-[80vh] w-full max-w-2xl overflow-auto rounded-xl border border-neutral-800 bg-neutral-950 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <p className="font-semibold text-white">Pacote {detalhe.periodo} · v{detalhe.versao}</p>
              <span className={`text-xs ${detalhe.integro ? "text-emerald-400" : "text-red-400"}`}>{detalhe.integro ? "✓ íntegro (hash confere)" : "⚠ hash NÃO confere"}</span>
            </div>
            <p className="mt-1 break-all font-mono text-[11px] text-neutral-500">{detalhe.conteudoHash}</p>
            <pre className="mt-3 max-h-[55vh] overflow-auto rounded-lg bg-black/40 p-3 text-[11px] text-neutral-400">{JSON.stringify(detalhe.conteudo, null, 2)}</pre>
          </div>
        </div>
      )}
    </>
  );
};

export default Pacotes;
