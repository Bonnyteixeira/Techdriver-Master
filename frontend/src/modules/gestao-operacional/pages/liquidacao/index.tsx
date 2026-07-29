import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { Input } from "../../../../components/ui/input";
import { liquidacaoService, LiquidacaoRelatorio, PeriodoLiquidacao } from "../../../../services/gestao-operacional.service";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { GestaoOperacionalPageHeader, GestaoOperacionalTopNav, SectionCard, StatTile, fmtBRL, fmtData, exportarCsv, exportarExcel, exportarPdf } from "../../components/shared";

const PERIODOS: { value: PeriodoLiquidacao; label: string }[] = [
  { value: "diario", label: "Diário" }, { value: "semanal", label: "Semanal" }, { value: "mensal", label: "Mensal" },
];

const LiquidacaoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [periodo, setPeriodo] = useState<PeriodoLiquidacao>("mensal");
  const [data, setData] = useState(new Date().toISOString().slice(0, 10));
  const [relatorio, setRelatorio] = useState<LiquidacaoRelatorio | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    liquidacaoService.relatorio(periodo, data, rede.tenantId).then(setRelatorio).finally(() => setLoading(false));
  }, [periodo, data, rede.tenantId]);

  const linhas = () => relatorio ? [
    ["Receita", fmtBRL(relatorio.receita)], ["Repasses", fmtBRL(relatorio.repasses)], ["Saques", fmtBRL(relatorio.saques)],
    ["Royalties", fmtBRL(relatorio.royalties)], ["Assinaturas", `${relatorio.assinaturas.quantidade} (${fmtBRL(relatorio.assinaturas.valor)})`], ["Diárias", fmtBRL(relatorio.diarias)],
  ] : [];
  const header = ["Indicador", "Valor"];

  return (
    <div className="space-y-4 p-6 text-white">
      <GestaoOperacionalPageHeader
        title="Liquidação"
        subtitle="Fechamento operacional do período — receita, repasses, saques, royalties, assinaturas e diárias."
        actions={
          <>
            <button onClick={() => exportarCsv("liquidacao", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"><Download size={14} /> CSV</button>
            <button onClick={() => exportarExcel("liquidacao", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"><Download size={14} /> Excel</button>
            <button onClick={() => void exportarPdf("liquidacao", "Liquidação", header, linhas())} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-xs font-semibold text-neutral-200 hover:bg-neutral-800"><Download size={14} /> PDF</button>
          </>
        }
      />
      <GestaoOperacionalTopNav />
      <RedeVisaoBar />

      <SectionCard title="Período">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Fechamento</label>
            <Select value={periodo} onValueChange={(v) => setPeriodo(v as PeriodoLiquidacao)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Input label="Qualquer data dentro do período" type="date" value={data} onChange={(e) => setData(e.target.value)} />
        </div>
      </SectionCard>

      {loading || !relatorio ? (
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      ) : (
        <SectionCard title={`Fechamento ${fmtData(relatorio.inicio)} — ${fmtData(relatorio.fim)}`}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <StatTile icon={<span />} label="Receita" value={fmtBRL(relatorio.receita)} accent="text-[#0055FF]" />
            <StatTile icon={<span />} label="Repasses" value={fmtBRL(relatorio.repasses)} accent="text-emerald-400" />
            <StatTile icon={<span />} label="Saques" value={fmtBRL(relatorio.saques)} accent="text-amber-400" />
            <StatTile icon={<span />} label="Royalties" value={fmtBRL(relatorio.royalties)} accent="text-purple-400" />
            <StatTile icon={<span />} label="Assinaturas" value={fmtBRL(relatorio.assinaturas.valor)} sub={`${relatorio.assinaturas.quantidade} assinatura(s)`} accent="text-[#0055FF]" />
            <StatTile icon={<span />} label="Diárias" value={fmtBRL(relatorio.diarias)} accent="text-emerald-400" />
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default LiquidacaoPage;
