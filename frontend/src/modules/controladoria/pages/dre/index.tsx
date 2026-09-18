import React, { useEffect, useMemo, useState } from "react";
import { Receipt, Lock, LockOpen, CheckCircle2, AlertTriangle } from "lucide-react";
import { despesasService, Despesa, centrosCustoService, CentroCusto } from "../../../../services/controladoria-mock.service";
import {
  controladoriaMotorService, DreResultado, RegimeContabil, PeriodoContabil,
} from "../../../../services/controladoria.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL, fmtDate } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatusDespesaBadge } from "../../components/shared";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const Dre: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [mes, setMes] = useState(agora.getMonth());
  const [ano, setAno] = useState(agora.getFullYear());
  const [regime, setRegime] = useState<RegimeContabil>("competencia");

  const [dre, setDre] = useState<DreResultado | null>(null);
  const [reco, setReco] = useState<{ status: "RECONCILIADO" | "DIVERGENTE"; itens: any[] } | null>(null);
  const [periodo, setPeriodo] = useState<PeriodoContabil | null>(null);
  const [despesas, setDespesas] = useState<Despesa[]>([]);
  const [centros, setCentros] = useState<CentroCusto[]>([]);
  const [loading, setLoading] = useState(true);
  const [acao, setAcao] = useState(false);

  const competencia = `${ano}-${String(mes + 1).padStart(2, "0")}`;

  const carregar = () => {
    setLoading(true);
    Promise.all([
      controladoriaMotorService.dre(ano, mes + 1, regime, rede.tenantId),
      controladoriaMotorService.reconciliacao(ano, mes + 1, regime, rede.tenantId).catch(() => null),
      controladoriaMotorService.listPeriodos(rede.tenantId).catch(() => []),
      despesasService.list(rede.tenantId),
      centrosCustoService.list(rede.tenantId),
    ]).then(([d, rc, periodos, desp, c]) => {
      setDre(d);
      setReco(rc);
      setPeriodo(periodos.find((p) => p.ano === ano && p.mes === mes + 1 && (p.tenantId ?? null) === (rede.tenantId ?? null)) ?? null);
      setDespesas(desp);
      setCentros(c);
    }).finally(() => setLoading(false));
  };

  useEffect(carregar, [ano, mes, regime, rede.tenantId]);

  const despesasPeriodo = useMemo(
    () => despesas.filter((d) => (d.competencia ?? "").slice(0, 7) === competencia),
    [despesas, competencia],
  );
  const nomeCentro = useMemo(() => new Map(centros.map((c) => [c.id, c.nome])), [centros]);

  const fechado = periodo?.status === "FECHADO";

  const fechar = async () => {
    if (!confirm(`Fechar ${MESES[mes]}/${ano}? Lançamentos nesse mês ficarão travados até uma reabertura autorizada.`)) return;
    setAcao(true);
    try { await controladoriaMotorService.fecharPeriodo(ano, mes + 1, rede.tenantId ?? null); carregar(); }
    finally { setAcao(false); }
  };
  const reabrir = async () => {
    const motivo = prompt("Motivo da reabertura (obrigatório):");
    if (!motivo?.trim() || !periodo) return;
    setAcao(true);
    try { await controladoriaMotorService.reabrirPeriodo(periodo.id, motivo.trim()); carregar(); }
    finally { setAcao(false); }
  };

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader title="DRE Gerencial" subtitle="Demonstrativo de Resultado — agregado no backend em SQL, reconciliado com os módulos de origem." helpKey="controladoria.dre" />
      <ControladoriaTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Mês</label>
          <select value={mes} onChange={(e) => setMes(Number(e.target.value))} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {MESES.map((m, i) => <option key={m} value={i}>{m}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Ano</label>
          <select value={ano} onChange={(e) => setAno(Number(e.target.value))} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            {[agora.getFullYear(), agora.getFullYear() - 1, agora.getFullYear() - 2].map((a) => <option key={a} value={a}>{a}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Regime</label>
          <select value={regime} onChange={(e) => setRegime(e.target.value as RegimeContabil)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="competencia">Competência</option>
            <option value="caixa">Caixa</option>
          </select>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {reco && (
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${reco.status === "RECONCILIADO" ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>
              {reco.status === "RECONCILIADO" ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              {reco.status === "RECONCILIADO" ? "Reconciliado com a origem" : "Divergência de reconciliação"}
            </span>
          )}
          {fechado ? (
            <button onClick={reabrir} disabled={acao} className="inline-flex items-center gap-1.5 rounded-lg border border-amber-700 bg-amber-900/30 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-900/50 disabled:opacity-50">
              <LockOpen size={13} /> Período Fechado — Reabrir
            </button>
          ) : (
            <button onClick={fechar} disabled={acao} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-700 disabled:opacity-50">
              <Lock size={13} /> Fechar Período
            </button>
          )}
        </div>
      </div>

      <SectionCard title="Demonstrativo de Resultado" description={`${MESES[mes]} / ${ano} — regime de ${regime}${rede.franquiaSelecionadaNome ? ` — ${rede.franquiaSelecionadaNome}` : dre?.escopo === "REDE" ? " — Rede consolidada" : ""}`} accent="#3C82FF">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Conta</th><th className="px-4 py-2.5">Origem</th><th className="px-4 py-2.5 text-right">Valor</th><th className="px-4 py-2.5 text-right">Part. %</th></tr>
            </thead>
            <tbody>
              {loading || !dre ? (
                <tr><td colSpan={4} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : (
                <>
                  {dre.linhas.map((l, i) => (
                    <tr key={i} className="border-b border-neutral-800">
                      <td className={`px-4 py-2.5 ${l.grupo === "RECEITA" ? "text-neutral-300" : "pl-8 text-neutral-400"}`}>{l.conta}</td>
                      <td className="px-4 py-2.5 text-xs text-neutral-600">{l.origem ?? "—"}</td>
                      <td className={`px-4 py-2.5 text-right font-mono ${l.valor < 0 ? "text-red-400" : "text-neutral-300"}`}>{l.valor < 0 ? "− " : ""}{fmtBRL(Math.abs(l.valor))}</td>
                      <td className="px-4 py-2.5 text-right text-neutral-500">{dre.receitaBruta > 0 ? `${((Math.abs(l.valor) / dre.receitaBruta) * 100).toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                  {[
                    { c: "RECEITA BRUTA", v: dre.receitaBruta },
                    { c: `(-) Deduções (impostos ${dre.aliquotaImpostos}% + estornos)`, v: -dre.deducoes },
                    { c: "RECEITA LÍQUIDA", v: dre.receitaLiquida },
                    { c: "(-) Custos operacionais", v: -dre.custos },
                    { c: "(-) Despesas operacionais", v: -dre.despesas },
                    { c: "RESULTADO OPERACIONAL", v: dre.resultadoOperacional },
                    { c: "EBITDA", v: dre.ebitda },
                    { c: "LUCRO LÍQUIDO", v: dre.lucroLiquido },
                  ].map((l, i) => (
                    <tr key={`t${i}`} className="border-b border-neutral-800 bg-neutral-900/80">
                      <td className="px-4 py-2.5 font-bold text-white">{l.c}</td>
                      <td className="px-4 py-2.5" />
                      <td className={`px-4 py-2.5 text-right font-mono font-bold ${l.v < 0 ? "text-red-400" : "text-emerald-400"}`}>{l.v < 0 ? "− " : ""}{fmtBRL(Math.abs(l.v))}</td>
                      <td className="px-4 py-2.5 text-right text-neutral-500">{dre.receitaBruta > 0 ? `${((Math.abs(l.v) / dre.receitaBruta) * 100).toFixed(1)}%` : "—"}</td>
                    </tr>
                  ))}
                  <tr className="bg-neutral-900/40">
                    <td colSpan={4} className="px-4 py-2 text-xs text-neutral-500">
                      Margem bruta {dre.margemBruta.toFixed(1)}% · Margem operacional {dre.margemOperacional.toFixed(1)}% · Margem líquida {dre.margemLiquida.toFixed(1)}%
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Despesas Manuais do Mês" description={`${MESES[mes]} / ${ano}. ${despesasPeriodo.length} lançamento(s).`} accent="#EF4444">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Despesa</th><th className="px-4 py-2.5">Categoria</th><th className="px-4 py-2.5">Centro de Custo</th>
                <th className="px-4 py-2.5">Fornecedor</th><th className="px-4 py-2.5">Vencimento</th><th className="px-4 py-2.5">Status</th><th className="px-4 py-2.5 text-right">Valor</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : despesasPeriodo.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-8 text-center text-neutral-400">Nenhuma despesa manual neste período.</td></tr>
              ) : [...despesasPeriodo].sort((a, b) => b.valor - a.valor).map((d) => (
                <tr key={d.id} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                  <td className="px-4 py-2.5 align-middle"><span className="flex items-center gap-1.5 font-semibold text-white"><Receipt size={13} className="text-neutral-500" /> {d.descricao}</span></td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.categoria}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{(d.centroCustoId && nomeCentro.get(d.centroCustoId)) ?? "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{d.fornecedor || "—"}</td>
                  <td className="px-4 py-2.5 align-middle text-neutral-400">{fmtDate(d.vencimento)}</td>
                  <td className="px-4 py-2.5 align-middle"><StatusDespesaBadge status={d.status} /></td>
                  <td className="px-4 py-2.5 align-middle text-right font-mono font-semibold text-red-400">{fmtBRL(d.valor)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default Dre;
