import React, { useEffect, useMemo, useState } from "react";
import { Building2, Users, FileClock, FileCheck2, AlertTriangle, ReceiptText, FileSpreadsheet, Landmark } from "lucide-react";
import {
  escritoriosContabeisService, EscritorioContabil,
  usuariosContabeisService, UsuarioContabil,
  documentosContabeisService, DocumentoContabil,
  obrigacoesFiscaisService, ObrigacaoFiscal,
  folhaPagamentoService, LancamentoFolha,
} from "../../../services/contabilidade-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { fmtBRL } from "../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, StatTile } from "../components/shared";
import { SeletorPeriodo } from "../../dashboard-corporativo/components/shared";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";
import { TimeSeriesPanel } from "../../dashboard-corporativo/components/TrendChart";

type PeriodoDocumentos = "6M" | "12M" | "24M";
const MESES_POR_PERIODO: Record<PeriodoDocumentos, number> = { "6M": 6, "12M": 12, "24M": 24 };

function evolucaoPorMes(datas: string[], meses: number): BarDatum[] {
  const buckets = new Map<string, number>();
  datas.forEach((iso) => {
    const d = new Date(iso);
    const chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(-meses);
}

const ContabilidadeDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [escritorios, setEscritorios] = useState<EscritorioContabil[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioContabil[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoContabil[]>([]);
  const [obrigacoes, setObrigacoes] = useState<ObrigacaoFiscal[]>([]);
  const [folha, setFolha] = useState<LancamentoFolha[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodoDocumentos, setPeriodoDocumentos] = useState<PeriodoDocumentos>("12M");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      escritoriosContabeisService.list(rede.tenantId),
      usuariosContabeisService.list(rede.tenantId),
      documentosContabeisService.list(rede.tenantId),
      obrigacoesFiscaisService.list(rede.tenantId),
      folhaPagamentoService.list(rede.tenantId),
    ]).then(([e, u, d, o, f]) => {
      setEscritorios(e); setUsuarios(u); setDocumentos(d); setObrigacoes(o); setFolha(f);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const documentosPendentes = documentos.filter((d) => d.status === "PENDENTE").length;
  const documentosEnviados = documentos.filter((d) => d.status === "ENVIADO" || d.status === "PROCESSADO").length;
  const obrigacoesPendentes = obrigacoes.filter((o) => o.status === "PENDENTE" || o.status === "ATRASADA").length;
  const guiasPendentes = documentos.filter((d) => d.categoria === "Guias" && d.status === "PENDENTE").length;
  const folhasProcessadas = folha.filter((l) => l.status === "PROCESSADA" || l.status === "PAGA").length;
  const totalFolhaLiquido = folha.reduce((acc, l) => acc + l.valorLiquido, 0);

  const graficoCategoria: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    documentos.forEach((d) => contagem.set(d.categoria, (contagem.get(d.categoria) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [documentos]);

  const graficoObrigacoes: BarDatum[] = useMemo(() => {
    const cores: Record<string, string> = { PENDENTE: "#F59E0B", PAGA: "#10B981", ATRASADA: "#EF4444" };
    const labels: Record<string, string> = { PENDENTE: "Pendente", PAGA: "Paga", ATRASADA: "Atrasada" };
    const contagem = new Map<string, number>();
    obrigacoes.forEach((o) => contagem.set(o.status, (contagem.get(o.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([status, value]) => ({ label: labels[status] ?? status, value, color: cores[status] }));
  }, [obrigacoes]);

  const graficoDocumentosMes = useMemo(
    () => evolucaoPorMes(documentos.map((d) => d.criadoEm), MESES_POR_PERIODO[periodoDocumentos]),
    [documentos, periodoDocumentos],
  );

  const graficoFolha: BarDatum[] = useMemo(() => {
    const cores: Record<string, string> = { PENDENTE: "#F59E0B", PROCESSADA: "#3B82F6", PAGA: "#10B981" };
    const labels: Record<string, string> = { PENDENTE: "Pendente", PROCESSADA: "Processada", PAGA: "Paga" };
    const contagem = new Map<string, number>();
    folha.forEach((l) => contagem.set(l.status, (contagem.get(l.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([status, value]) => ({ label: labels[status] ?? status, value, color: cores[status] }));
  }, [folha]);

  // Amostra usada APENAS em desenvolvimento (`npm run dev`) quando um recurso
  // específico ainda não tem movimento suficiente — permite validar/aprovar o
  // layout de cada card (StatTiles + gráficos) de forma independente, sem
  // depender de seed nem de TODOS os recursos estarem vazios ao mesmo tempo.
  // Cada card cai na amostra só quando O SEU PRÓPRIO dado vier vazio, e nunca
  // em build de produção (`import.meta.env.DEV` é `false` lá) — mesmo padrão
  // do Dashboard da Controladoria.
  const DEV = import.meta.env.DEV;
  const semEscritorios = DEV && !loading && escritorios.length === 0;
  const semDocumentos = DEV && !loading && documentos.length === 0;
  const semObrigacoes = DEV && !loading && obrigacoes.length === 0;
  const semFolha = DEV && !loading && folha.length === 0;

  const AMOSTRA = {
    escritorios: 6, usuarios: 14, documentosPendentes: 9, documentosEnviados: 47,
    obrigacoesPendentes: 5, guiasPendentes: 3, folhasProcessadas: 22, totalFolhaLiquido: 186400,
  };
  const AMOSTRA_CATEGORIA: BarDatum[] = [
    { label: "Fiscais", value: 18, color: "#0055FF" },
    { label: "Contábeis", value: 14, color: "#0055FF" },
    { label: "Guias", value: 9, color: "#0055FF" },
    { label: "Societários", value: 6, color: "#0055FF" },
    { label: "Outros", value: 4, color: "#0055FF" },
  ];
  // Amostra de "Obrigações por Status" — mais pontos que a mínima necessária
  // (3 status reais) para o anel + ranking ficarem legíveis mesmo sem dados
  // reais: soma 27 obrigações num intervalo realista de competências.
  const AMOSTRA_OBRIGACOES: BarDatum[] = [
    { label: "Paga", value: 19, color: "#10B981" },
    { label: "Pendente", value: 6, color: "#F59E0B" },
    { label: "Atrasada", value: 2, color: "#EF4444" },
  ];
  // 24 meses completos — o filtro de período (6/12/24 meses) corta essa mesma
  // série, igual ao que acontece com os dados reais (evolucaoPorMes já corta
  // por `meses`), então a amostra se comporta de forma idêntica ao real.
  const AMOSTRA_DOCUMENTOS_MES_24M: BarDatum[] = [
    { label: "out/24", value: 4 }, { label: "nov/24", value: 6 }, { label: "dez/24", value: 3 },
    { label: "jan/25", value: 7 }, { label: "fev/25", value: 5 }, { label: "mar/25", value: 9 },
    { label: "abr/25", value: 6 }, { label: "mai/25", value: 11 }, { label: "jun/25", value: 8 },
    { label: "jul/25", value: 13 }, { label: "ago/25", value: 9 }, { label: "set/25", value: 7 },
    { label: "out/25", value: 10 }, { label: "nov/25", value: 12 }, { label: "dez/25", value: 6 },
    { label: "jan/26", value: 8 }, { label: "fev/26", value: 5 }, { label: "mar/26", value: 8 },
    { label: "abr/26", value: 6 }, { label: "mai/26", value: 12 }, { label: "jun/26", value: 9 },
    { label: "jul/26", value: 14 }, { label: "ago/26", value: 10 }, { label: "set/26", value: 7 },
  ];
  const AMOSTRA_DOCUMENTOS_MES = AMOSTRA_DOCUMENTOS_MES_24M.slice(-MESES_POR_PERIODO[periodoDocumentos]);
  const AMOSTRA_FOLHA: BarDatum[] = [
    { label: "Paga", value: 16, color: "#10B981" },
    { label: "Processada", value: 4, color: "#3B82F6" },
    { label: "Pendente", value: 2, color: "#F59E0B" },
  ];

  const graficoCategoriaView = semDocumentos ? AMOSTRA_CATEGORIA : graficoCategoria;
  const graficoObrigacoesView = semObrigacoes ? AMOSTRA_OBRIGACOES : graficoObrigacoes;
  const graficoDocumentosMesView = semDocumentos ? AMOSTRA_DOCUMENTOS_MES : graficoDocumentosMes;
  const graficoFolhaView = semFolha ? AMOSTRA_FOLHA : graficoFolha;

  return (
    <div className="space-y-6 p-6 text-white">
      <ContabPageHeader title="Portal Contábil" subtitle="Visão geral da operação contábil — relação entre a franquia e os escritórios de contabilidade." />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Building2 size={18} />} label="Escritórios Cadastrados" value={loading ? "—" : semEscritorios ? AMOSTRA.escritorios : escritorios.length} accent="#3C82FF" />
        <StatTile icon={<Users size={18} />} label="Usuários Contábeis" value={loading ? "—" : semEscritorios ? AMOSTRA.usuarios : usuarios.length} accent="#22C55E" />
        <StatTile icon={<FileClock size={18} />} label="Documentos Pendentes" value={loading ? "—" : semDocumentos ? AMOSTRA.documentosPendentes : documentosPendentes} accent="#F59E0B" />
        <StatTile icon={<FileCheck2 size={18} />} label="Documentos Enviados" value={loading ? "—" : semDocumentos ? AMOSTRA.documentosEnviados : documentosEnviados} accent="#38BDF8" />
        <StatTile icon={<AlertTriangle size={18} />} label="Obrigações Pendentes" value={loading ? "—" : semObrigacoes ? AMOSTRA.obrigacoesPendentes : obrigacoesPendentes} accent="#EF4444" />
        <StatTile icon={<ReceiptText size={18} />} label="Guias Pendentes" value={loading ? "—" : semDocumentos ? AMOSTRA.guiasPendentes : guiasPendentes} accent="#F59E0B" />
        <StatTile icon={<FileSpreadsheet size={18} />} label="Folhas Processadas" value={loading ? "—" : semFolha ? AMOSTRA.folhasProcessadas : folhasProcessadas} accent="#22C55E" />
        <StatTile icon={<Landmark size={18} />} label="Folha — Total Líquido" value={loading ? "—" : fmtBRL(semFolha ? AMOSTRA.totalFolhaLiquido : totalFolhaLiquido)} accent="#A855F7" />
      </div>

      <SectionCard title="Documentos por Categoria" accent="#3C82FF">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <CategoriaBreakdown data={graficoCategoriaView} unidade="documentos" formatValue={(v) => `${v.toLocaleString("pt-BR")} documentos`} emptyLabel="Nenhum documento registrado." />
        )}
      </SectionCard>

      <SectionCard title="Obrigações por Status" accent="#F59E0B">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <CategoriaBreakdown data={graficoObrigacoesView} unidade="obrigações" formatValue={(v) => `${v.toLocaleString("pt-BR")} obrigações`} emptyLabel="Nenhuma obrigação registrada." />
        )}
      </SectionCard>

      <SectionCard
        title="Documentos Enviados por Mês"
        description="Volume mensal de documentos contábeis recebidos."
        accent="#38BDF8"
        actions={
          <SeletorPeriodo
            opcoes={[{ value: "6M", label: "6 meses" }, { value: "12M", label: "12 meses" }, { value: "24M", label: "24 meses" }]}
            valor={periodoDocumentos}
            onChange={(v) => setPeriodoDocumentos(v as PeriodoDocumentos)}
          />
        }
      >
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <TimeSeriesPanel data={graficoDocumentosMesView} color="#38BDF8" formatValue={(v) => v.toLocaleString("pt-BR")} rotuloMedia="Média" emptyLabel="Sem documentos no período." />
        )}
      </SectionCard>

      <SectionCard title="Folha de Pagamento por Status" description="Lançamentos de folha processados, por status." accent="#A855F7">
        {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : (
          <CategoriaBreakdown data={graficoFolhaView} unidade="lançamentos" formatValue={(v) => `${v.toLocaleString("pt-BR")} lançamentos`} emptyLabel="Nenhum lançamento de folha registrado." />
        )}
      </SectionCard>
    </div>
  );
};

export default ContabilidadeDashboard;
