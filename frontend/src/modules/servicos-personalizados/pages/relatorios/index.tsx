import React, { useEffect, useMemo, useState } from "react";
import { Download, Printer, Mail } from "lucide-react";
import { fmtBRL } from "../../../../lib/utils";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useToast } from "../../../../components/ui/toast";
import MiniBarChart, { BarDatum } from "../../../financeiro/components/MiniBarChart";
import { ServicosPageHeader, ServicosTopNav, SectionCard, StatTile, exportarCsv } from "../../components/shared";
import { servicosPersonalizadosService, resumoServicos, Servico } from "../../../../services/servicos-personalizados-mock.service";

type Aba = "UTILIZACAO" | "FINANCEIRO" | "OPERACIONAL";

const ABAS: { value: Aba; label: string }[] = [
  { value: "UTILIZACAO", label: "Utilização" },
  { value: "FINANCEIRO", label: "Financeiro" },
  { value: "OPERACIONAL", label: "Operacional" },
];

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const { toast } = useToast();
  const [servicos, setServicos] = useState<Servico[]>([]);
  const [loading, setLoading] = useState(true);
  const [aba, setAba] = useState<Aba>("UTILIZACAO");

  useEffect(() => {
    setLoading(true);
    servicosPersonalizadosService.list(rede.tenantId).then(setServicos).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const resumo = useMemo(() => resumoServicos(servicos), [servicos]);
  const maisVendidos: BarDatum[] = useMemo(() => [...servicos].sort((a, b) => b.utilizacao - a.utilizacao).slice(0, 8).map((s) => ({ label: s.nome, value: s.utilizacao, color: s.cor })), [servicos]);
  const receitaPorServico: BarDatum[] = useMemo(() => [...servicos].sort((a, b) => b.receita - a.receita).slice(0, 8).map((s) => ({ label: s.nome, value: s.receita, color: s.cor })), [servicos]);

  const exportar = () => {
    exportarCsv(`relatorio-${aba.toLowerCase()}`, ["Serviço", "Utilização", "Receita"],
      servicos.map((s) => [s.nome, s.utilizacao, s.receita]));
    toast({ variant: "success", title: "Relatório exportado" });
  };

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Serviços Personalizados",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Receita da Rede: ${fmtBRL(resumo.receitaTotal)}`,
      `Receita Motoristas: ${fmtBRL(resumo.receitaMotoristas)}`,
      `Receita Franquias: ${fmtBRL(resumo.receitaFranquias)}`,
      `Receita Matriz: ${fmtBRL(resumo.receitaMatriz)}`,
      `Corridas com Serviços: ${resumo.corridasComServicos}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Serviços Personalizados", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <ServicosPageHeader
        title="Relatórios"
        subtitle="Análises de utilização, financeiro e operacional dos serviços."
        actions={(
          <>
            <button onClick={exportar} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><Download size={15} /> Exportar</button>
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-700 bg-neutral-900 px-3.5 py-2 text-sm font-semibold text-neutral-300 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <ServicosTopNav />
      <RedeVisaoBar />

      <div className="flex gap-2">
        {ABAS.map((a) => (
          <button key={a.value} onClick={() => setAba(a.value)} className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition ${aba === a.value ? "border-[#0055FF] bg-[#0055FF]/15 text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-neutral-600"}`}>{a.label}</button>
        ))}
      </div>

      {loading ? <p className="py-10 text-center text-sm text-neutral-500">Carregando...</p> : aba === "UTILIZACAO" ? (
        <div className="grid gap-4 xl:grid-cols-2">
          <SectionCard title="Serviços Mais Vendidos"><MiniBarChart data={maisVendidos} formatValue={(v) => `${v} corridas`} emptyLabel="Sem utilização registrada." /></SectionCard>
          <SectionCard title="Utilização por Serviço"><MiniBarChart data={maisVendidos} formatValue={(v) => `${v} corridas`} emptyLabel="Sem dados." /></SectionCard>
        </div>
      ) : aba === "FINANCEIRO" ? (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile icon={<Download size={16} />} label="Receita da Rede" value={fmtBRL(resumo.receitaTotal)} accent="text-emerald-400" />
            <StatTile icon={<Download size={16} />} label="Receita Motoristas" value={fmtBRL(resumo.receitaMotoristas)} accent="text-sky-400" />
            <StatTile icon={<Download size={16} />} label="Receita Franquias" value={fmtBRL(resumo.receitaFranquias)} accent="text-purple-400" />
            <StatTile icon={<Download size={16} />} label="Receita Matriz" value={fmtBRL(resumo.receitaMatriz)} accent="text-amber-400" />
            <StatTile icon={<Download size={16} />} label="Corridas c/ Serviços" value={resumo.corridasComServicos} />
          </div>
          <SectionCard title="Receita por Serviço"><MiniBarChart data={receitaPorServico} emptyLabel="Sem receita registrada." /></SectionCard>
        </>
      ) : (
        <SectionCard title="Desempenho Operacional" description="Corridas registradas por serviço.">
          {/* Gate Final (Achado D) — "Taxa de Aceitação"/"Cancelamentos"/
              "Reclamações" mostravam um hash determinístico do UUID do
              serviço, sem qualquer relação com dados reais (nenhuma corrida
              é individualmente "aceita" ou "cancelada" por serviço — o que
              existe é a corrida inteira, e ela não registra hoje quais
              serviços personalizados carregava pra fins de reconciliação
              operacional pós-corrida). Removido em vez de mantido fabricado;
              a única métrica com coluna real na tabela (`utilizacao`)
              continua exibida. */}
          <div className="mb-3 rounded-lg border border-amber-800/40 bg-amber-500/5 p-3 text-xs text-amber-200/80">
            Taxa de aceitação, cancelamentos e reclamações por serviço ainda não são rastreados individualmente pela plataforma — removidos desta tela para não exibir números fabricados. Disponível hoje apenas a contagem real de corridas por serviço.
          </div>
          <div className="overflow-hidden rounded-lg border border-neutral-800">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                <tr><th className="px-4 py-2.5">Serviço</th><th className="px-4 py-2.5">Corridas</th></tr>
              </thead>
              <tbody>
                {servicos.length === 0 ? (
                  <tr><td colSpan={2} className="px-4 py-8 text-center text-neutral-400">Nenhum serviço cadastrado.</td></tr>
                ) : servicos.map((s) => (
                  <tr key={s.id} className="border-t border-neutral-800">
                    <td className="px-4 py-2.5 font-semibold text-white">{s.nome}</td>
                    <td className="px-4 py-2.5 text-neutral-300">{s.utilizacao}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </div>
  );
};

export default RelatoriosPage;
