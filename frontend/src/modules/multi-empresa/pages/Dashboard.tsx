import React, { useMemo, useState } from "react";
import {
  Building2, Building, Users, Car, DollarSign, FileWarning, FileCheck2, AlarmClock, Sparkles,
  LayoutGrid, List as ListIcon,
} from "lucide-react";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import {
  centrosCustoService, CentroCusto, Contrato, contratosService, CorridaCorporativa, corridasCorporativasService,
  Empresa, empresasService, Fatura, faturasService, FuncionarioCorporativo, funcionariosCorporativosService,
} from "../../../services/corporativo-mock.service";
import { analisarCorporativo } from "../engine/rules";
import { InsightCorporativo } from "../engine/types";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import CorporativoBarChart from "../components/CorporativoBarChart";
import { fmtBRL } from "../../../lib/utils";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard, StatTile } from "../components/shared";
import { useCarregamento } from "../../../hooks/useCarregamento";

const PRIORIDADE_COR: Record<InsightCorporativo["prioridade"], string> = {
  ALTA: "text-orange-300 bg-orange-500/10 border-orange-800/40",
  MEDIA: "text-amber-300 bg-amber-500/10 border-amber-800/40",
  BAIXA: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40",
};

function isEsteMes(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth();
}

const CorporativoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [funcionarios, setFuncionarios] = useState<FuncionarioCorporativo[]>([]);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  // Instante em que os dados chegaram — referência de "hoje" para "vencendo em 30 dias".
  const [dadosEm, setDadosEm] = useState(() => Date.now());
  const [corridas, setCorridas] = useState<CorridaCorporativa[]>([]);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [centrosCusto, setCentrosCusto] = useState<CentroCusto[]>([]);
  const [cidadeFiltro, setCidadeFiltro] = useState("");
  const [visaoInsights, setVisaoInsights] = useState<"cards" | "lista">("cards");

  const { loading } = useCarregamento(() => {
    return Promise.all([
      empresasService.list(rede.tenantId), funcionariosCorporativosService.list(rede.tenantId),
      contratosService.list(rede.tenantId), corridasCorporativasService.list(rede.tenantId),
      faturasService.list(rede.tenantId), centrosCustoService.list(rede.tenantId),
    ]).then(([emp, func, ctr, cor, fat, cc]) => {
      setEmpresas(emp); setFuncionarios(func); setContratos(ctr); setCorridas(cor); setFaturas(fat); setCentrosCusto(cc);
      setDadosEm(Date.now());
    });
  }, [rede.tenantId]);

  const cidades = useMemo(() => Array.from(new Set(empresas.map((e) => e.cidade).filter(Boolean))).sort(), [empresas]);
  const empresasFiltradas = useMemo(() => cidadeFiltro ? empresas.filter((e) => e.cidade === cidadeFiltro) : empresas, [empresas, cidadeFiltro]);

  const empresasAtivas = empresasFiltradas.filter((e) => e.status === "ATIVA").length;
  const empresasInativas = empresasFiltradas.filter((e) => e.status === "INATIVA").length;
  const corridasCorporativasTotal = corridas.length;
  const faturamentoMes = faturas.filter((f) => isEsteMes(f.createdAt) && (f.status === "PAGA" || f.status === "EMITIDA")).reduce((acc, f) => acc + f.valor, 0);
  const faturasPendentes = faturas.filter((f) => f.status === "ABERTA" || f.status === "ATRASADA").length;
  const contratosAtivos = contratos.filter((c) => c.status === "ATIVO").length;
  const contratosVencendo = contratos.filter((c) => {
    if (c.status !== "ATIVO") return false;
    const dias = (new Date(c.dataFinal).getTime() - dadosEm) / (24 * 3600 * 1000);
    return dias >= 0 && dias <= 30;
  }).length;

  const insights = useMemo(() => analisarCorporativo({ empresas, contratos, corridas, faturas }), [empresas, contratos, corridas, faturas]);

  const graficoEmpresasCidade: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    empresas.forEach((e) => contagem.set(e.cidade || "Não informada", (contagem.get(e.cidade || "Não informada") ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [empresas]);

  const graficoCorridasEmpresa: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    corridas.forEach((c) => contagem.set(c.empresaNome, (contagem.get(c.empresaNome) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [corridas]);

  const graficoFaturamentoEmpresa: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    faturas.filter((f) => f.status === "PAGA").forEach((f) => contagem.set(f.empresaNome, (contagem.get(f.empresaNome) ?? 0) + f.valor));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#00C896" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [faturas]);

  const graficoUtilizacaoCentroCusto: BarDatum[] = useMemo(() => {
    const nomes = new Map(centrosCusto.map((c) => [c.id, c.nome]));
    const contagem = new Map<string, number>();
    corridas.forEach((c) => {
      const nome = nomes.get(c.centroCustoId) ?? c.centroCustoNome ?? "Não informado";
      contagem.set(nome, (contagem.get(nome) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#F59E0B" })).sort((a, b) => b.value - a.value).slice(0, 8);
  }, [corridas, centrosCusto]);

  const graficoReceitaMensal: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    faturas.filter((f) => f.status === "PAGA").forEach((f) => {
      const chave = new Date(f.createdAt).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + f.valor);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(-12);
  }, [faturas]);

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader title="Dashboard" subtitle="Painel executivo de mobilidade corporativa da rede." />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
          <select value={cidadeFiltro} onChange={(e) => setCidadeFiltro(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Building2 size={18} />} label="Empresas Ativas" value={loading ? "—" : empresasAtivas} accent="#34D399" />
        <StatTile icon={<Building size={18} />} label="Empresas Inativas" value={loading ? "—" : empresasInativas} accent="#A3A3A3" />
        <StatTile icon={<Users size={18} />} label="Funcionários Cadastrados" value={loading ? "—" : funcionarios.length} accent="#3C82FF" />
        <StatTile icon={<Car size={18} />} label="Corridas Corporativas" value={loading ? "—" : corridasCorporativasTotal} accent="#C084FC" />
        <StatTile icon={<DollarSign size={18} />} label="Faturamento do Mês" value={loading ? "—" : fmtBRL(faturamentoMes)} accent="#34D399" />
        <StatTile icon={<FileWarning size={18} />} label="Faturas Pendentes" value={loading ? "—" : faturasPendentes} accent="#F87171" />
        <StatTile icon={<FileCheck2 size={18} />} label="Contratos Ativos" value={loading ? "—" : contratosAtivos} accent="#34D399" />
        <StatTile icon={<AlarmClock size={18} />} label="Contratos Vencendo" value={loading ? "—" : contratosVencendo} accent="#FBBF24" />
      </div>

      {insights.length > 0 && (
        <SectionCard
          title="Inteligência Corporativa"
          description="Recomendações geradas automaticamente a partir dos dados do módulo (motor analítico — sem chatbot)."
          accent="#C084FC"
          actions={(
            <div className="flex overflow-hidden rounded-lg border border-neutral-700">
              <button
                onClick={() => setVisaoInsights("cards")}
                title="Ver como cards"
                aria-pressed={visaoInsights === "cards"}
                className={`px-2 py-1.5 transition ${visaoInsights === "cards" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <LayoutGrid size={15} />
              </button>
              <button
                onClick={() => setVisaoInsights("lista")}
                title="Ver como lista"
                aria-pressed={visaoInsights === "lista"}
                className={`px-2 py-1.5 transition ${visaoInsights === "lista" ? "bg-[#0055FF] text-white" : "bg-neutral-950 text-neutral-400 hover:bg-neutral-800"}`}
              >
                <ListIcon size={15} />
              </button>
            </div>
          )}
        >
          {visaoInsights === "cards" ? (
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {insights.slice(0, 9).map((ins) => (
                <div key={ins.id} className={`rounded-lg border p-3 ${PRIORIDADE_COR[ins.prioridade]}`}>
                  <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide"><Sparkles size={12} /> {ins.prioridade}</div>
                  <p className="mt-1 text-sm font-semibold text-white">{ins.titulo}</p>
                  <p className="mt-0.5 text-xs text-neutral-300">{ins.descricao}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-1.5">
              {insights.slice(0, 9).map((ins) => (
                <div key={ins.id} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${PRIORIDADE_COR[ins.prioridade]}`}>
                  <Sparkles size={14} className="mt-0.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className="truncate text-sm font-semibold text-white">{ins.titulo}</p>
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide">{ins.prioridade}</span>
                    </div>
                    <p className="text-xs text-neutral-300">{ins.descricao}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Empresas por Cidade" accent="#0055FF">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoEmpresasCidade} formatValue={(v) => `${v}`} />}</SectionCard>
        <SectionCard title="Corridas por Empresa" accent="#A855F7">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoCorridasEmpresa} formatValue={(v) => `${v}`} />}</SectionCard>
      </div>
      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Faturamento por Empresa" accent="#00C896">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoFaturamentoEmpresa} />}</SectionCard>
        <SectionCard title="Utilização por Centro de Custo" accent="#F59E0B">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoUtilizacaoCentroCusto} formatValue={(v) => `${v} corridas`} />}</SectionCard>
      </div>
      <SectionCard title="Receita Mensal" accent="#0055FF">{loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <CorporativoBarChart data={graficoReceitaMensal} />}</SectionCard>
    </div>
  );
};

export default CorporativoDashboard;
