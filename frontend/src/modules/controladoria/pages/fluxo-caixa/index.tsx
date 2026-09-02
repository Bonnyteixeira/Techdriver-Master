import React, { useEffect, useState } from "react";
import { PiggyBank, ArrowDownCircle, ArrowUpCircle, Wallet as WalletIcon } from "lucide-react";
import { controladoriaMotorService, FluxoCaixaResultado } from "../../../../services/controladoria.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard, StatTile } from "../../components/shared";

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const FluxoCaixa: React.FC = () => {
  const rede = useRedeVisao();
  const agora = new Date();
  const [mes, setMes] = useState(agora.getMonth());
  const [ano, setAno] = useState(agora.getFullYear());
  const [fluxo, setFluxo] = useState<FluxoCaixaResultado | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    controladoriaMotorService.fluxoCaixa(ano, mes + 1, rede.tenantId)
      .then(setFluxo).finally(() => setLoading(false));
  }, [ano, mes, rede.tenantId]);

  return (
    <div className="space-y-4 p-6 text-white">
      <ControladoriaPageHeader title="Fluxo de Caixa" subtitle="Regime de caixa — entradas e saídas efetivas. Saldo inicial = saldo acumulado até o início do mês." />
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
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<PiggyBank size={18} />} label="Saldo Inicial" value={loading || !fluxo ? "—" : fmtBRL(fluxo.saldoInicial)} accent="text-neutral-400" />
        <StatTile icon={<ArrowUpCircle size={18} />} label="Entradas" value={loading || !fluxo ? "—" : fmtBRL(fluxo.entradas)} accent="text-emerald-400" />
        <StatTile icon={<ArrowDownCircle size={18} />} label="Saídas" value={loading || !fluxo ? "—" : fmtBRL(fluxo.saidas)} accent="text-red-400" />
        <StatTile icon={<WalletIcon size={18} />} label="Saldo Final" value={loading || !fluxo ? "—" : fmtBRL(fluxo.saldoFinal)} accent={fluxo && fluxo.saldoFinal >= 0 ? "text-emerald-400" : "text-red-400"} />
      </div>

      <SectionCard title="Composição do Mês" description={`${MESES[mes]} / ${ano}`}>
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr><th className="px-4 py-2.5">Grupo</th><th className="px-4 py-2.5">Descrição</th><th className="px-4 py-2.5 text-right">Valor</th></tr>
            </thead>
            <tbody>
              {loading || !fluxo ? (
                <tr><td colSpan={3} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : fluxo.linhas.map((l, i) => (
                <tr key={i} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 text-neutral-400">{l.grupo === "ENTRADA" ? "Entrada" : "Saída"}</td>
                  <td className="px-4 py-2.5 font-semibold text-white">{l.descricao}</td>
                  <td className={`px-4 py-2.5 text-right font-mono ${l.valor < 0 ? "text-red-400" : "text-emerald-400"}`}>{l.valor < 0 ? "− " : ""}{fmtBRL(Math.abs(l.valor))}</td>
                </tr>
              ))}
            </tbody>
            {fluxo && (
              <tfoot>
                <tr className="bg-neutral-900/80">
                  <td colSpan={2} className="px-4 py-2.5 text-right text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400">Resultado de caixa do mês</td>
                  <td className={`px-4 py-2.5 text-right font-mono font-bold ${fluxo.entradas - fluxo.saidas >= 0 ? "text-emerald-400" : "text-red-400"}`}>{fmtBRL(fluxo.entradas - fluxo.saidas)}</td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default FluxoCaixa;
