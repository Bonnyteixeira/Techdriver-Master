import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Banknote, Landmark, TrendingDown, TrendingUp } from "lucide-react";
import { usePortal } from "../PortalContext";
import { portalContabilService, DrePortal } from "../../../services/portal-contabil.service";
import { brl, Card, ErrorBox, Loading, PageTitle, SemFranquia, Badge, StatTile } from "../ui";

const Dashboard: React.FC = () => {
  const { atual, ano, mes, carregando: ctxLoad, erro: ctxErro, franquias } = usePortal();
  const [dre, setDre] = useState<DrePortal | null>(null);
  const [reco, setReco] = useState<{ ok: boolean; diferenca: number } | null>(null);
  const [periodos, setPeriodos] = useState<Array<{ ano: number; mes: number; status: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    if (!atual) return;
    setLoading(true); setErro(null);
    Promise.all([
      portalContabilService.dre(atual.tenantId, ano, mes),
      portalContabilService.reconciliacao(atual.tenantId, ano, mes).catch(() => null),
      portalContabilService.periodos(atual.tenantId).catch(() => []),
    ])
      .then(([d, r, p]) => { setDre(d); setReco(r); setPeriodos(p); })
      .catch((e) => setErro(e?.response?.data?.message ?? "Falha ao carregar o painel."))
      .finally(() => setLoading(false));
  }, [atual, ano, mes]);

  if (ctxLoad) return <Loading />;
  if (ctxErro) return <ErrorBox>{ctxErro}</ErrorBox>;
  if (franquias.length === 0) return <><PageTitle title="Dashboard" /><SemFranquia /></>;

  return (
    <>
      <PageTitle title="Dashboard" subtitle={atual ? `${atual.nome} · ${String(mes).padStart(2, "0")}/${ano}` : undefined} />
      {loading && <Loading />}
      {erro && <ErrorBox>{erro}</ErrorBox>}
      {!loading && dre && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatTile icon={<Banknote size={18} />} label="Receita Bruta" value={brl(dre.receitaBruta)} accent="#22C55E" />
          <StatTile icon={<Landmark size={18} />} label="Receita Líquida" value={brl(dre.receitaLiquida)} accent="#A855F7" />
          <StatTile icon={<TrendingDown size={18} />} label="Despesas + Custos" value={brl(dre.custos + dre.despesas)} accent="#EF4444" />
          <StatTile icon={<TrendingUp size={18} />} label="Resultado Operacional" value={brl(dre.resultadoOperacional)} accent={dre.resultadoOperacional >= 0 ? "#3C82FF" : "#EF4444"} />
        </div>
      )}
      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <Card accent={reco ? (reco.ok ? "#22C55E" : "#EF4444") : true}>
          <p className="mb-2 text-sm font-semibold text-white">Conciliação Portal × Controladoria</p>
          {reco ? (
            <p className={`text-sm ${reco.ok ? "text-emerald-400" : "text-red-400"}`}>
              {reco.ok ? "✓ Consistente — diferença R$ 0,00" : `⚠ Divergência: ${brl(reco.diferenca)}`}
            </p>
          ) : <p className="text-sm text-neutral-500">—</p>}
          <p className="mt-2 text-xs text-neutral-600">Os valores exibidos vêm da Controladoria oficial da franquia. O Portal não recalcula nada.</p>
        </Card>
        <Card accent="#F59E0B">
          <p className="mb-2 text-sm font-semibold text-white">Períodos recentes</p>
          <div className="flex flex-wrap gap-2">
            {periodos.slice(0, 8).map((p) => (
              <span key={`${p.ano}-${p.mes}`} className="flex items-center gap-1.5 rounded border border-neutral-800 px-2 py-1 text-xs text-neutral-300">
                {String(p.mes).padStart(2, "0")}/{p.ano} <Badge>{p.status}</Badge>
              </span>
            ))}
            {periodos.length === 0 && <span className="text-xs text-neutral-600">Sem períodos registrados.</span>}
          </div>
        </Card>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 text-sm">
        <Link to="/portal-contabil/financeiro" className="rounded-lg border border-neutral-700 px-3 py-1.5 text-neutral-300 hover:bg-neutral-900">Ver Financeiro & Controladoria →</Link>
        <Link to="/portal-contabil/pacotes" className="rounded-lg border border-neutral-700 px-3 py-1.5 text-neutral-300 hover:bg-neutral-900">Gerar pacote contábil →</Link>
        <Link to="/portal-contabil/solicitacoes" className="rounded-lg border border-neutral-700 px-3 py-1.5 text-neutral-300 hover:bg-neutral-900">Abrir solicitação →</Link>
      </div>
    </>
  );
};

export default Dashboard;
