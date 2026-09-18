import React, { useEffect, useMemo, useState } from "react";
import {
  FileText, FileClock, FileX, ShieldCheck, ShieldAlert, ShieldX, PenLine, FolderOpen,
  BadgeCheck, AlertTriangle, XCircle,
} from "lucide-react";
import {
  contratosService, Contrato, licencasService, Licenca, autorizacoesService, Autorizacao,
  assinaturasService, documentosJuridicosService, calcularStatusVencimento, StatusVencimento,
} from "../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard, StatTile, situacaoDeStatus, useJanelaVencimentoDias } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

const JuridicoDashboard: React.FC = () => {
  const rede = useRedeVisao();
  // Sem tenant específico (visão de rede, Matriz) cada franquia pode ter uma
  // janela configurada diferente — usa o default (90) pra esse agregado; com
  // um tenant selecionado, usa a configuração real dele.
  const janela = useJanelaVencimentoDias(rede.tenantId);
  const [contratos, setContratos] = useState<Contrato[]>([]);
  const [licencas, setLicencas] = useState<Licenca[]>([]);
  const [autorizacoes, setAutorizacoes] = useState<Autorizacao[]>([]);
  const [assinaturasPendentes, setAssinaturasPendentes] = useState(0);
  const [documentosCount, setDocumentosCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [cidade, setCidade] = useState("");
  const [estado, setEstado] = useState("");
  // Endpoint real (GET /contracts/expiring), MASTER_ADMIN/SUPER_ADMIN/
  // FINANCIAL_ADMIN — nunca tinha consumo nenhum na UI. Só faz sentido na
  // visão de rede (Matriz sem franquia selecionada).
  const [contratosVencendoRede, setContratosVencendoRede] = useState<Contrato[] | null>(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      contratosService.list(rede.tenantId),
      licencasService.list(rede.tenantId),
      autorizacoesService.list(rede.tenantId),
      assinaturasService.list(rede.tenantId),
      documentosJuridicosService.list(rede.tenantId),
    ]).then(([c, l, a, s, d]) => {
      setContratos(c); setLicencas(l); setAutorizacoes(a);
      setAssinaturasPendentes(s.filter((x) => x.status === "AGUARDANDO").length);
      setDocumentosCount(d.length);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  useEffect(() => {
    if (!rede.isMaster || rede.tenantId) { setContratosVencendoRede(null); return; }
    contratosService.expiring(30).then(setContratosVencendoRede).catch(() => setContratosVencendoRede(null));
  }, [rede.isMaster, rede.tenantId]);

  const cidades = useMemo(() => Array.from(new Set(licencas.map((l) => l.cidade))).sort(), [licencas]);
  const estados = useMemo(() => Array.from(new Set(licencas.map((l) => l.estado))).sort(), [licencas]);
  const licencasFiltradas = useMemo(() => licencas.filter((l) => (!cidade || l.cidade === cidade) && (!estado || l.estado === estado)), [licencas, cidade, estado]);

  const statusContratos = contratos.map((c) => calcularStatusVencimento(c.dataFinal, janela));
  const statusLicencas = licencasFiltradas.map((l) => calcularStatusVencimento(l.dataValidade, janela));

  const contratosAtivos = statusContratos.filter((s) => s === "ATIVO").length;
  const contratosVencendo = statusContratos.filter((s) => s === "VENCENDO").length;
  const contratosVencidos = statusContratos.filter((s) => s === "VENCIDO").length;
  const licencasAtivas = statusLicencas.filter((s) => s === "ATIVO").length;
  const licencasVencendo = statusLicencas.filter((s) => s === "VENCENDO").length;
  const licencasVencidas = statusLicencas.filter((s) => s === "VENCIDO").length;

  const situacaoPorFranquia = useMemo(() => {
    if (!rede.isMaster || rede.tenantId) return [];
    return rede.tenants.map((t) => {
      const statusList: StatusVencimento[] = [
        ...contratos.filter((c) => c.tenantId === t.id).map((c) => calcularStatusVencimento(c.dataFinal, janela)),
        ...licencas.filter((l) => l.tenantId === t.id).map((l) => calcularStatusVencimento(l.dataValidade, janela)),
        ...autorizacoes.filter((a) => a.tenantId === t.id).map((a) => calcularStatusVencimento(a.validade, janela)),
      ];
      return { nome: t.name, situacao: situacaoDeStatus(statusList) };
    });
  }, [rede.isMaster, rede.tenantId, rede.tenants, contratos, licencas, autorizacoes, janela]);

  const franquiasRegulares = situacaoPorFranquia.filter((f) => f.situacao === "Regular").length;
  const franquiasAtencao = situacaoPorFranquia.filter((f) => f.situacao === "Atenção").length;
  const franquiasIrregulares = situacaoPorFranquia.filter((f) => f.situacao === "Irregular").length;

  const graficoContratos: BarDatum[] = [
    { label: "Ativos", value: contratosAtivos, color: "#10B981" },
    { label: "Vencendo", value: contratosVencendo, color: "#F59E0B" },
    { label: "Vencidos", value: contratosVencidos, color: "#EF4444" },
  ];
  const graficoLicencas: BarDatum[] = [
    { label: "Ativas", value: licencasAtivas, color: "#10B981" },
    { label: "Vencendo", value: licencasVencendo, color: "#F59E0B" },
    { label: "Vencidas", value: licencasVencidas, color: "#EF4444" },
  ];
  const graficoCompliance: BarDatum[] = [
    { label: "Regular", value: franquiasRegulares, color: "#10B981" },
    { label: "Atenção", value: franquiasAtencao, color: "#F59E0B" },
    { label: "Irregular", value: franquiasIrregulares, color: "#EF4444" },
  ];

  const graficoVencimentosMes: BarDatum[] = useMemo(() => {
    const buckets = new Map<string, number>();
    [...contratos.map((c) => c.dataFinal), ...licencasFiltradas.map((l) => l.dataValidade)].forEach((iso) => {
      const d = new Date(iso);
      const chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
      buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
    });
    return Array.from(buckets.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).slice(0, 12);
  }, [contratos, licencasFiltradas]);

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader title="Dashboard" subtitle="Visão executiva da situação jurídica e de compliance da rede." />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Cidade</label>
          <select value={cidade} onChange={(e) => setCidade(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todas</option>
            {cidades.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Estado</label>
          <select value={estado} onChange={(e) => setEstado(e.target.value)} className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Todos</option>
            {estados.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<FileText size={18} />} label="Contratos Ativos" value={loading ? "—" : contratosAtivos} accent="text-emerald-400" />
        <StatTile icon={<FileClock size={18} />} label="Contratos Vencendo" value={loading ? "—" : contratosVencendo} accent="text-amber-400" />
        <StatTile icon={<FileX size={18} />} label="Contratos Vencidos" value={loading ? "—" : contratosVencidos} accent="text-red-400" />
        <StatTile icon={<ShieldCheck size={18} />} label="Licenças Ativas" value={loading ? "—" : licencasAtivas} accent="text-emerald-400" />
        <StatTile icon={<ShieldAlert size={18} />} label="Licenças Vencendo" value={loading ? "—" : licencasVencendo} accent="text-amber-400" />
        <StatTile icon={<ShieldX size={18} />} label="Licenças Vencidas" value={loading ? "—" : licencasVencidas} accent="text-red-400" />
        <StatTile icon={<PenLine size={18} />} label="Assinaturas Pendentes" value={loading ? "—" : assinaturasPendentes} accent="text-sky-400" />
        <StatTile icon={<FolderOpen size={18} />} label="Documentos Jurídicos" value={loading ? "—" : documentosCount} accent="text-[#3C82FF]" />
        <StatTile icon={<BadgeCheck size={18} />} label="Franquias Regulares" value={loading ? "—" : franquiasRegulares} accent="text-emerald-400" />
        <StatTile icon={<AlertTriangle size={18} />} label="Franquias em Atenção" value={loading ? "—" : franquiasAtencao} accent="text-amber-400" />
        <StatTile icon={<XCircle size={18} />} label="Franquias Irregulares" value={loading ? "—" : franquiasIrregulares} accent="text-red-400" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Contratos por Status">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoContratos} formatValue={(v) => `${v} contratos`} />}
        </SectionCard>
        <SectionCard title="Licenças por Status">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoLicencas} formatValue={(v) => `${v} licenças`} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Vencimentos por Mês" description="Contratos e licenças, próximos vencimentos.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoVencimentosMes} formatValue={(v) => `${v} vencimento(s)`} />}
        </SectionCard>
        {rede.isMaster && !rede.tenantId && (
          <SectionCard title="Compliance da Rede">
            {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoCompliance} formatValue={(v) => `${v} franquia(s)`} />}
          </SectionCard>
        )}
      </div>

      {rede.isMaster && !rede.tenantId && contratosVencendoRede !== null && (
        <SectionCard title="Contratos Vencendo em 30 Dias (Rede)" description="Visão consolidada de todas as franquias — GET /contracts/expiring.">
          {contratosVencendoRede.length === 0 ? (
            <p className="py-6 text-center text-sm text-neutral-400">Nenhum contrato vencendo nos próximos 30 dias.</p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-neutral-800">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
                  <tr><th className="px-4 py-2.5">Título</th><th className="px-4 py-2.5">Franquia</th><th className="px-4 py-2.5">Vencimento</th></tr>
                </thead>
                <tbody>
                  {contratosVencendoRede.map((c) => (
                    <tr key={c.id} className="border-b border-neutral-800">
                      <td className="px-4 py-2.5 text-white">{c.titulo}</td>
                      <td className="px-4 py-2.5 text-neutral-400">{rede.tenants.find((t) => t.id === c.tenantId)?.name ?? "—"}</td>
                      <td className="px-4 py-2.5 text-neutral-300">{c.dataFinal}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      )}
    </div>
  );
};

export default JuridicoDashboard;
