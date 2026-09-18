import React, { useEffect, useMemo, useState } from "react";
import { Download, TrendingUp, CheckCircle2, Clock3 } from "lucide-react";
import { getRoyaltyConfig, getFinancialSummary, FranchiseeRoyalty } from "../../../../services/franchisees.service";
import { listarTransacoesRede } from "../../../../services/wallets.service";
import { fmtBRL } from "../../../../lib/utils";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { FinanceiroPageHeader, FinanceiroTopNav, StatTile, RepasseStatusBadge, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

interface LinhaRoyalty {
  tenantId: string;
  franquiaNome: string;
  config: FranchiseeRoyalty | null;
  receitaBruta: number;
  royaltyValor: number;
  status: "PAGO" | "PENDENTE";
}

const ROYALTY_TYPE_LABEL: Record<string, string> = { PERCENTUAL: "Percentual", FIXED: "Fixo", HYBRID: "Híbrido" };

const Royalties: React.FC = () => {
  const rede = useRedeVisao();
  const [linhas, setLinhas] = useState<LinhaRoyalty[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const tenantsEscopo = rede.tenantId
      ? [{ id: rede.tenantId, name: rede.franquiaSelecionadaNome ?? "Franquia" }]
      : rede.isMaster
        ? rede.tenants.map((t) => ({ id: t.id, name: t.name }))
        : [{ id: rede.tenantId ?? "", name: "Sua Franquia" }];

    const inicioMes = new Date(); inicioMes.setDate(1); inicioMes.setHours(0, 0, 0, 0);

    Promise.all(
      tenantsEscopo.filter((t) => t.id).map(async (t) => {
        const [config, resumo, transacoesRoyalty] = await Promise.all([
          getRoyaltyConfig(t.id),
          getFinancialSummary(t.id),
          listarTransacoesRede({ tenantId: t.id, type: "ROYALTY", limit: 50 }),
        ]);
        const pagoNoMes = transacoesRoyalty.data.some((tx) => new Date(tx.createdAt) >= inicioMes);
        return {
          tenantId: t.id,
          franquiaNome: t.name,
          config,
          receitaBruta: resumo.receitaBruta,
          royaltyValor: resumo.royaltyEstimado,
          status: pagoNoMes ? "PAGO" : "PENDENTE",
        } as LinhaRoyalty;
      })
    ).then(setLinhas).finally(() => setLoading(false));
  }, [rede.tenantId, rede.isMaster, rede.tenants, rede.franquiaSelecionadaNome]);

  const previsto = useMemo(() => linhas.reduce((s, l) => s + l.royaltyValor, 0), [linhas]);
  const recebido = useMemo(() => linhas.filter((l) => l.status === "PAGO").reduce((s, l) => s + l.royaltyValor, 0), [linhas]);
  const pendente = previsto - recebido;

  const dadosLinhas = () => linhas.map((l) => [
    l.franquiaNome,
    l.config ? `${l.config.percentual ?? 0}%` : "—",
    l.receitaBruta.toFixed(2),
    l.royaltyValor.toFixed(2),
    l.status === "PAGO" ? "Pago" : "Pendente",
  ]);
  const header = ["Franquia", "Percentual", "Base de Cálculo", "Valor", "Status"];

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader
        title="Royalties"
        subtitle="Controle corporativo dos royalties pagos pelas franquias à Matriz."
        actions={
          <>
            <button onClick={() => exportarCsv("royalties", header, dadosLinhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("royalties", header, dadosLinhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("royalties", "Royalties", header, dadosLinhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 transition hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <FinanceiroTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <StatTile icon={<TrendingUp size={18} />} label="Royalties Previsto" value={loading ? "—" : fmtBRL(previsto)} accent="#3C82FF" />
        <StatTile icon={<CheckCircle2 size={18} />} label="Royalties Recebido" value={loading ? "—" : fmtBRL(recebido)} accent="#00C896" />
        <StatTile icon={<Clock3 size={18} />} label="Royalties Pendente" value={loading ? "—" : fmtBRL(pendente)} accent="#F59E0B" />
      </div>

      <div className="relative overflow-hidden rounded-xl border border-[#3C82FF]/25 bg-neutral-950 shadow-[0_16px_40px_-28px_#3C82FF55]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
            <tr>
              <th className="px-4 py-3">Franquia</th>
              <th className="px-4 py-3">Tipo</th>
              <th className="px-4 py-3 text-right">Percentual</th>
              <th className="px-4 py-3 text-right">Base de Cálculo</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-500">Carregando royalties...</td></tr>
            ) : linhas.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-10 text-center text-neutral-400">Nenhuma franquia no escopo selecionado.</td></tr>
            ) : linhas.map((l) => (
              <tr key={l.tenantId} className="border-b border-neutral-800 transition hover:bg-neutral-900/60">
                <td className="px-4 py-2.5 align-middle text-white">{l.franquiaNome}</td>
                <td className="px-4 py-2.5 align-middle text-neutral-400">{l.config ? ROYALTY_TYPE_LABEL[l.config.royaltyType] ?? l.config.royaltyType : "Sem configuração"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-neutral-300">{l.config?.percentual != null ? `${l.config.percentual}%` : "—"}</td>
                <td className="px-4 py-2.5 align-middle text-right text-neutral-300">{fmtBRL(l.receitaBruta)}</td>
                <td className="px-4 py-2.5 align-middle text-right font-semibold text-white">{fmtBRL(l.royaltyValor)}</td>
                <td className="px-4 py-2.5 align-middle"><RepasseStatusBadge status={l.status === "PAGO" ? "PAGO" : "PENDENTE"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default Royalties;
