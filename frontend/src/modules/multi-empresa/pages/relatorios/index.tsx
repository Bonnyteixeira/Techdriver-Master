import React, { useEffect, useMemo, useState } from "react";
import { Printer, Mail } from "lucide-react";
import { imprimirRelatorio, compartilharRelatorioPorEmail } from "../../../../lib/reportShare";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../../lib/utils";
import {
  CentroCusto, centrosCustoService, CorridaCorporativa, corridasCorporativasService, Empresa, empresasService,
  Fatura, faturasService, FuncionarioCorporativo, funcionariosCorporativosService,
} from "../../../../services/corporativo-mock.service";
import { BarDatum } from "../../../financeiro/components/MiniBarChart";
import CorporativoBarChart from "../../components/CorporativoBarChart";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatTile } from "../../components/shared";

const RelatoriosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [loading, setLoading] = useState(true);
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [corridas, setCorridas] = useState<CorridaCorporativa[]>([]);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      empresasService.list(rede.tenantId), funcionariosCorporativosService.list(rede.tenantId),
      corridasCorporativasService.list(rede.tenantId), faturasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId),
    ]).then(([e, f, c, fat, cc]) => { setEmpresas(e); setFuncionarios(f); setCorridas(c); setFaturas(fat); setCentrosCusto(cc); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const concluidas = useMemo(() => corridas.filter((c) => c.status === "CONCLUIDA"), [corridas]);
  const receitaTotal = concluidas.reduce((acc, c) => acc + c.valor, 0);
  const faturamentoPago = faturas.filter((f) => f.status === "PAGA").reduce((acc, f) => acc + f.valor, 0);
  const inadimplencia = faturas.filter((f) => f.status === "ATRASADA").reduce((acc, f) => acc + f.valor, 0);
  const taxaUtilizacao = funcionarios.length > 0 ? (corridas.length / funcionarios.length) : null;

  const graficoUtilizacao: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    corridas.forEach((c) => contagem.set(c.centroCustoNome || "Não informado", (contagem.get(c.centroCustoNome || "Não informado") ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [corridas]);

  const rankingEmpresasUtilizacao = useMemo(() => {
    const contagem = new Map<string, number>();
    corridas.forEach((c) => contagem.set(c.empresaNome, (contagem.get(c.empresaNome) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total).slice(0, 10);
  }, [corridas]);

  const rankingEmpresasReceita = useMemo(() => {
    const contagem = new Map<string, number>();
    concluidas.forEach((c) => contagem.set(c.empresaNome, (contagem.get(c.empresaNome) ?? 0) + c.valor));
    return Array.from(contagem.entries()).map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total).slice(0, 10);
  }, [concluidas]);

  const compartilharEmail = () => {
    const corpo = [
      "Relatórios — Corporativo",
      `Gerado em ${new Date().toLocaleString("pt-BR")}`,
      "",
      `Corridas: ${corridas.length}`,
      `Funcionários: ${funcionarios.length}`,
      `Centros de Custo: ${centrosCusto.length}`,
      `Utilização Média: ${taxaUtilizacao != null ? `${taxaUtilizacao.toFixed(1)} corridas/func.` : "—"}`,
      `Receita: ${fmtBRL(receitaTotal)}`,
      `Faturamento Pago: ${fmtBRL(faturamentoPago)}`,
      `Inadimplência: ${fmtBRL(inadimplencia)}`,
      `Empresas: ${empresas.length}`,
    ].join("\n");
    compartilharRelatorioPorEmail("Relatórios — Corporativo", corpo);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader
        title="Relatórios"
        subtitle="Indicadores operacionais, financeiros e executivos da mobilidade corporativa."
        actions={(
          <>
            <button onClick={imprimirRelatorio} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Printer size={15} /> Imprimir</button>
            <button onClick={compartilharEmail} className="inline-flex items-center gap-2 rounded-xl border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800"><Mail size={15} /> Compartilhar por E-mail</button>
          </>
        )}
      />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Operacionais</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<span />} label="Corridas" value={loading ? "—" : corridas.length} accent="#3C82FF" />
        <StatTile icon={<span />} label="Funcionários" value={loading ? "—" : funcionarios.length} accent="#A3A3A3" />
        <StatTile icon={<span />} label="Centros de Custo" value={loading ? "—" : centrosCusto.length} accent="#C084FC" />
        <StatTile icon={<span />} label="Utilização Média" value={loading ? "—" : taxaUtilizacao != null ? `${taxaUtilizacao.toFixed(1)} corridas/func.` : "—"} accent="#FBBF24" />
      </div>
      <SectionCard title="Utilização por Centro de Custo" accent="#F59E0B">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoUtilizacao} formatValue={(v) => `${v} corridas`} />}</SectionCard>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Financeiros</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<span />} label="Receita" value={loading ? "—" : fmtBRL(receitaTotal)} accent="#34D399" />
        <StatTile icon={<span />} label="Faturamento Pago" value={loading ? "—" : fmtBRL(faturamentoPago)} accent="#3C82FF" />
        <StatTile icon={<span />} label="Inadimplência" value={loading ? "—" : fmtBRL(inadimplencia)} accent="#F87171" />
        <StatTile icon={<span />} label="Empresas" value={loading ? "—" : empresas.length} accent="#C084FC" />
      </div>

      <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-500">Executivos</p>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Ranking de Empresas — Maior Utilização" accent="#0055FF">
          <div className="space-y-1.5">
            {rankingEmpresasUtilizacao.map((r, idx) => (
              <div key={r.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
                <span className="font-semibold text-white">{r.total} corrida(s)</span>
              </div>
            ))}
            {rankingEmpresasUtilizacao.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
          </div>
        </SectionCard>
        <SectionCard title="Ranking de Empresas — Maior Receita" accent="#34D399">
          <div className="space-y-1.5">
            {rankingEmpresasReceita.map((r, idx) => (
              <div key={r.nome} className="flex items-center justify-between rounded-lg border border-neutral-800 bg-neutral-950 px-3 py-2 text-sm">
                <span className="text-neutral-300">{idx + 1}. {r.nome}</span>
                <span className="font-semibold text-white">{fmtBRL(r.total)}</span>
              </div>
            ))}
            {rankingEmpresasReceita.length === 0 && <p className="py-4 text-center text-sm text-neutral-500">Sem dados suficientes.</p>}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

export default RelatoriosPage;
