import React from "react";
import { ShieldCheck, ShieldAlert, FileClock, AlertTriangle, Building2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate, fmtNum } from "../../../../lib/utils";
import { IaPageHeader, IaTopNav, SectionCard, StatTile, AlertaCard, EmptyState, ErroColetaState, NaoHabilitadoState } from "../../components/shared";
import { useJuridicoInsights } from "../../engine/hooks";

const InsightsJuridicos: React.FC = () => {
  const rede = useRedeVisao();
  const { stats, analise, loading, erro, habilitado } = useJuridicoInsights(rede.tenantId, rede.isMaster, rede.tenants);
  const visaoDeRede = rede.isMaster && !rede.tenantId;

  return (
    <div className="space-y-4 p-6 text-white">
      <IaPageHeader title="Insights Jurídicos" subtitle="Governança contratual e regulatória — Jurídico & Contratos." />
      <IaTopNav />
      <RedeVisaoBar />
      {!loading && !habilitado && <NaoHabilitadoState dominio="a governança jurídica" moduloLabel="Jurídico & Contratos" />}
      {erro && <ErroColetaState dominio="Jurídico" />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        <StatTile icon={<ShieldCheck size={18} />} label="Licenças Ativas" value={loading ? "—" : fmtNum(stats.licencasAtivas)} accent="text-emerald-400" />
        <StatTile icon={<ShieldAlert size={18} />} label="Licenças Vencendo" value={loading ? "—" : fmtNum(stats.licencasVencendo)} accent="text-amber-400" />
        <StatTile icon={<FileClock size={18} />} label="Contratos Vencendo" value={loading ? "—" : fmtNum(stats.contratosVencendo)} accent="text-amber-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Pendências Jurídicas" value={loading ? "—" : fmtNum(stats.pendencias.length)} accent="text-red-400" />
        {visaoDeRede && <StatTile icon={<Building2 size={18} />} label="Franquias Irregulares" value={loading ? "—" : fmtNum(stats.franquiasIrregulares.length)} accent="text-red-400" />}
      </div>

      <SectionCard title="Pendências Consolidadas" className="!p-0">
        <div className="overflow-x-auto rounded-xl">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-3">Origem</th>
                <th className="px-4 py-3">Título</th>
                {visaoDeRede && <th className="px-4 py-3">Franquia</th>}
                <th className="px-4 py-3">Vencimento</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-500">Carregando...</td></tr>
              ) : stats.pendencias.length === 0 ? (
                <tr><td colSpan={5} className="px-4 py-10 text-center text-neutral-400">Nenhuma pendência jurídica no momento.</td></tr>
              ) : stats.pendencias.map((p, i) => (
                <tr key={i} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{p.origem}</td>
                  <td className="px-4 py-2.5 align-middle font-semibold text-white">{p.titulo}</td>
                  {visaoDeRede && <td className="px-4 py-2.5 align-middle text-neutral-400">{p.tenantNome}</td>}
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(p.vencimento)}</td>
                  <td className="px-4 py-2.5 align-middle">
                    <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${p.status === "VENCIDO" ? "border-red-800/40 bg-red-500/10 text-red-300" : "border-amber-800/40 bg-amber-500/10 text-amber-300"}`}>
                      {p.status === "VENCIDO" ? "Vencido" : "Vencendo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Alertas Jurídicos">
        {loading ? <EmptyState label="Processando..." /> : analise.alertas.length === 0 ? <EmptyState label="Nenhum alerta jurídico no momento." /> : (
          <div className="space-y-2.5">{analise.alertas.map((a) => <AlertaCard key={a.id} alerta={a} />)}</div>
        )}
      </SectionCard>
    </div>
  );
};

export default InsightsJuridicos;
