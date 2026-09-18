import React, { useEffect, useMemo, useState } from "react";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { getComparativos, ComparativoFranquia } from "../../../../services/analytics.service";
import { fmtBRL } from "../../../../lib/utils";
import { AnalyticsPageHeader, AnalyticsTopNav, SectionCard, SomenteMatrizAviso } from "../../components/shared";
import AnalyticsBarChart from "../../components/AnalyticsBarChart";

const PALETA_FRANQUIAS = ["#3C82FF", "#00C896", "#C084FC", "#FBBF24", "#38BDF8", "#FB7185", "#A855F7", "#34D399"];

const ComparativosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [linhas, setLinhas] = useState<ComparativoFranquia[]>([]);

  useEffect(() => {
    if (!rede.isMaster) { setLoading(false); return; }
    setLoading(true);
    getComparativos().then(setLinhas).finally(() => setLoading(false));
  }, [rede.isMaster]);

  const receitaChart = useMemo(
    () => linhas.map((l, i) => ({ label: l.nome, value: l.receita, color: PALETA_FRANQUIAS[i % PALETA_FRANQUIAS.length] })),
    [linhas],
  );

  return (
    <div className="space-y-4 p-6 text-white">
      <AnalyticsPageHeader title="Comparativos" subtitle="Compare o desempenho entre franquias, cidades e períodos da rede." />
      <AnalyticsTopNav />

      {!rede.isMaster ? <SomenteMatrizAviso recurso="A tela de Comparativos" /> : (
        <>
        <SectionCard title="Receita por Franquia" description="Comparativo de receita bruta entre franquias no período." accent="#00C896">
          {loading ? <p className="py-4 text-sm text-neutral-500">Carregando...</p> : <AnalyticsBarChart data={receitaChart} />}
        </SectionCard>
        <SectionCard title="Franquias — Comparativo Geral" description="Corridas, receita, motoristas e passageiros por franquia." accent="#0055FF">
          <div className="overflow-x-auto rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr>
                  <th className="px-4 py-2.5">Franquia</th>
                  <th className="px-4 py-2.5">Corridas</th>
                  <th className="px-4 py-2.5">Receita</th>
                  <th className="px-4 py-2.5">Motoristas</th>
                  <th className="px-4 py-2.5">Passageiros</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
                ) : linhas.length === 0 ? (
                  <tr><td colSpan={5} className="px-4 py-8 text-center text-neutral-400">Nenhuma franquia encontrada.</td></tr>
                ) : linhas.map((l) => (  /* Gate 10 (G10-08): ranking já vem ordenado do backend — sem .sort() aqui */
                  <tr key={l.nome} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                    <td className="px-4 py-2.5 font-semibold text-white">{l.nome}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{l.corridas.toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-2.5 text-emerald-400">{fmtBRL(l.receita)}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{l.motoristas.toLocaleString("pt-BR")}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{l.passageiros.toLocaleString("pt-BR")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
        </>
      )}
    </div>
  );
};

export default ComparativosPage;
