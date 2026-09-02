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
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

function evolucaoPorMes(datas: string[]): BarDatum[] {
  const buckets = new Map<string, number>();
  datas.forEach((iso) => {
    const d = new Date(iso);
    const chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(-12);
}

const ContabilidadeDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [escritorios, setEscritorios] = useState<EscritorioContabil[]>([]);
  const [usuarios, setUsuarios] = useState<UsuarioContabil[]>([]);
  const [documentos, setDocumentos] = useState<DocumentoContabil[]>([]);
  const [obrigacoes, setObrigacoes] = useState<ObrigacaoFiscal[]>([]);
  const [folha, setFolha] = useState<LancamentoFolha[]>([]);
  const [loading, setLoading] = useState(true);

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

  const graficoDocumentosMes = useMemo(() => evolucaoPorMes(documentos.map((d) => d.criadoEm)), [documentos]);

  const graficoFolha: BarDatum[] = useMemo(() => {
    const cores: Record<string, string> = { PENDENTE: "#F59E0B", PROCESSADA: "#3B82F6", PAGA: "#10B981" };
    const labels: Record<string, string> = { PENDENTE: "Pendente", PROCESSADA: "Processada", PAGA: "Paga" };
    const contagem = new Map<string, number>();
    folha.forEach((l) => contagem.set(l.status, (contagem.get(l.status) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([status, value]) => ({ label: labels[status] ?? status, value, color: cores[status] }));
  }, [folha]);

  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader title="Portal Contábil" subtitle="Visão geral da operação contábil — relação entre a franquia e os escritórios de contabilidade." />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Building2 size={18} />} label="Escritórios Cadastrados" value={loading ? "—" : escritorios.length} accent="text-[#3C82FF]" />
        <StatTile icon={<Users size={18} />} label="Usuários Contábeis" value={loading ? "—" : usuarios.length} accent="text-emerald-400" />
        <StatTile icon={<FileClock size={18} />} label="Documentos Pendentes" value={loading ? "—" : documentosPendentes} accent="text-amber-400" />
        <StatTile icon={<FileCheck2 size={18} />} label="Documentos Enviados" value={loading ? "—" : documentosEnviados} accent="text-sky-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Obrigações Pendentes" value={loading ? "—" : obrigacoesPendentes} accent="text-red-400" />
        <StatTile icon={<ReceiptText size={18} />} label="Guias Pendentes" value={loading ? "—" : guiasPendentes} accent="text-amber-400" />
        <StatTile icon={<FileSpreadsheet size={18} />} label="Folhas Processadas" value={loading ? "—" : folhasProcessadas} accent="text-emerald-400" />
        <StatTile icon={<Landmark size={18} />} label="Folha — Total Líquido" value={loading ? "—" : fmtBRL(totalFolhaLiquido)} accent="text-[#3C82FF]" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Documentos por Categoria">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCategoria} formatValue={(v) => `${v} documentos`} />}
        </SectionCard>
        <SectionCard title="Obrigações por Status">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoObrigacoes} formatValue={(v) => `${v} obrigações`} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Documentos Enviados por Mês">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoDocumentosMes} formatValue={(v) => `${v} documentos`} />}
        </SectionCard>
        <SectionCard title="Folha de Pagamento por Status" description="Lançamentos de folha processados, por status.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFolha} formatValue={(v) => `${v} lançamentos`} />}
        </SectionCard>
      </div>
    </div>
  );
};

export default ContabilidadeDashboard;
