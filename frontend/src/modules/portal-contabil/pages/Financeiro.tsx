import React, { useEffect, useState } from "react";
import { usePortal } from "../PortalContext";
import { portalContabilService, DrePortal } from "../../../services/portal-contabil.service";
import { brl, Card, ErrorBox, Loading, PageTitle, SemFranquia } from "../ui";

type Aba = "dre" | "fluxo" | "indicadores" | "conciliacao";

const Financeiro: React.FC = () => {
  const { atual, ano, mes, franquias, carregando: ctxLoad } = usePortal();
  const [aba, setAba] = useState<Aba>("dre");
  const [dre, setDre] = useState<DrePortal | null>(null);
  const [fluxo, setFluxo] = useState<Record<string, number> | null>(null);
  const [indic, setIndic] = useState<Record<string, unknown> | null>(null);
  const [reco, setReco] = useState<{ ok: boolean; diferenca: number; oficial: number; portal: number } | null>(null);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!atual) return;
    setLoading(true); setErro(null);
    Promise.all([
      portalContabilService.dre(atual.tenantId, ano, mes),
      portalContabilService.fluxoCaixa(atual.tenantId, ano, mes).catch(() => null),
      portalContabilService.indicadores(atual.tenantId, ano, mes).catch(() => null),
      portalContabilService.reconciliacao(atual.tenantId, ano, mes).catch(() => null),
    ])
      .then(([d, f, i, r]) => { setDre(d); setFluxo(f); setIndic(i); setReco(r); })
      .catch((e) => setErro(e?.response?.data?.message ?? "Sem permissão ou falha ao carregar."))
      .finally(() => setLoading(false));
  }, [atual, ano, mes]);

  if (ctxLoad) return <Loading />;
  if (franquias.length === 0) return <><PageTitle title="Financeiro & Controladoria" /><SemFranquia /></>;

  const abas: [Aba, string][] = [["dre", "DRE"], ["fluxo", "Fluxo de Caixa"], ["indicadores", "Indicadores"], ["conciliacao", "Conciliação"]];

  return (
    <>
      <PageTitle title="Financeiro & Controladoria" subtitle="Dados oficiais da Controladoria da franquia. O Portal Contábil não recalcula nada — consome o motor oficial." />
      <div className="mb-4 flex gap-1 border-b border-neutral-800">
        {abas.map(([k, l]) => (
          <button key={k} onClick={() => setAba(k)} className={`px-3 py-2 text-sm ${aba === k ? "border-b-2 border-blue-500 text-white" : "text-neutral-500 hover:text-neutral-300"}`}>{l}</button>
        ))}
      </div>
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}

      {!loading && !erro && aba === "dre" && dre && (
        <Card accent="#3C82FF">
          <table className="w-full text-sm">
            <tbody>
              {dre.linhas.map((l, idx) => (
                <tr key={idx} className="border-b border-neutral-800/60">
                  <td className="py-1.5 text-neutral-300">{l.conta}</td>
                  <td className={`py-1.5 text-right tabular-nums ${l.valor < 0 ? "text-red-400" : "text-neutral-200"}`}>{brl(l.valor)}</td>
                </tr>
              ))}
              <tr className="border-t border-neutral-700"><td className="py-2 font-semibold text-white">Resultado operacional</td>
                <td className={`py-2 text-right font-bold tabular-nums ${dre.resultadoOperacional >= 0 ? "text-emerald-400" : "text-red-400"}`}>{brl(dre.resultadoOperacional)}</td></tr>
            </tbody>
          </table>
        </Card>
      )}

      {!loading && !erro && aba === "fluxo" && (
        fluxo ? (
          <Card accent="#22C55E"><table className="w-full text-sm"><tbody>
            {Object.entries(fluxo)
              .filter(([, v]) => v == null || typeof v === "number" || typeof v === "string")
              .map(([k, v]) => (
                <tr key={k} className="border-b border-neutral-800/60"><td className="py-1.5 capitalize text-neutral-300">{k.replace(/([A-Z])/g, " $1")}</td>
                  <td className="py-1.5 text-right tabular-nums text-neutral-200">{typeof v === "number" ? brl(v) : String(v ?? "—")}</td></tr>
              ))}
          </tbody></table></Card>
        ) : <ErrorBox>Fluxo de caixa indisponível para este período/permissão.</ErrorBox>
      )}

      {!loading && !erro && aba === "indicadores" && (
        indic ? (
          <Card accent="#A855F7"><table className="w-full text-sm"><tbody>
            {Object.entries(indic).map(([k, v]) => (
              <tr key={k} className="border-b border-neutral-800/60"><td className="py-1.5 capitalize text-neutral-300">{k.replace(/([A-Z])/g, " $1")}</td>
                <td className="py-1.5 text-right tabular-nums text-neutral-200">{typeof v === "object" ? JSON.stringify(v) : String(v)}</td></tr>
            ))}
          </tbody></table></Card>
        ) : <ErrorBox>Indicadores indisponíveis.</ErrorBox>
      )}

      {!loading && !erro && aba === "conciliacao" && (
        reco ? (
          <Card accent={reco.ok ? "#22C55E" : "#EF4444"}>
            <p className={`text-sm font-semibold ${reco.ok ? "text-emerald-400" : "text-red-400"}`}>
              {reco.ok ? "✓ Portal e Controladoria batem — diferença R$ 0,00" : `⚠ Divergência de ${brl(reco.diferenca)}`}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div><p className="text-xs text-neutral-500">Controladoria oficial</p><p className="text-neutral-200">{brl(reco.oficial)}</p></div>
              <div><p className="text-xs text-neutral-500">Portal Contábil</p><p className="text-neutral-200">{brl(reco.portal)}</p></div>
            </div>
          </Card>
        ) : <ErrorBox>Conciliação indisponível.</ErrorBox>
      )}
    </>
  );
};

export default Financeiro;
