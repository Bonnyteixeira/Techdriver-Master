import React, { useEffect, useMemo, useState } from "react";
import { Users, UserCheck, UserX, UserPlus, Building2, Briefcase, ShieldCheck, LogIn } from "lucide-react";
import {
  departamentosService, Departamento,
  funcoesService, Funcao,
  funcionariosService, Funcionario,
} from "../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, StatTile } from "../components/shared";
import MiniBarChart, { BarDatum } from "../../financeiro/components/MiniBarChart";

type Periodo = "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["7 Dias", "30 Dias", "90 Dias", "12 Meses"];

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const STATUS_ACESSO_LABEL: Record<string, string> = {
  ATIVO: "Ativo", BLOQUEADO: "Bloqueado", CONVITE_ENVIADO: "Convite Enviado",
  AGUARDANDO_PRIMEIRO_ACESSO: "Aguardando 1º Acesso", INATIVO: "Sem Acesso",
};

function dentroDeDias(iso: string, dias: number): boolean {
  return Date.now() - new Date(iso).getTime() <= dias * 24 * 3600 * 1000;
}

function evolucaoPorPeriodo(datas: string[], periodo: Periodo): BarDatum[] {
  const agora = new Date();
  const limiteMs: Record<Periodo, number> = {
    "7 Dias": 7 * 24 * 3600 * 1000, "30 Dias": 30 * 24 * 3600 * 1000,
    "90 Dias": 90 * 24 * 3600 * 1000, "12 Meses": 365 * 24 * 3600 * 1000,
  };
  const buckets = new Map<string, number>();
  datas.forEach((iso) => {
    const d = new Date(iso);
    if (agora.getTime() - d.getTime() > limiteMs[periodo]) return;
    let chave: string;
    if (periodo === "7 Dias" || periodo === "30 Dias") chave = d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
    else if (periodo === "90 Dias") {
      const semanas = Math.floor((agora.getTime() - d.getTime()) / (7 * 24 * 3600 * 1000));
      chave = `Há ${semanas} sem.`;
    } else chave = d.toLocaleDateString("pt-BR", { month: "short", year: "2-digit" });
    buckets.set(chave, (buckets.get(chave) ?? 0) + 1);
  });
  return Array.from(buckets.entries()).map(([label, value]) => ({ label, value })).slice(0, 12);
}

const RecursosHumanosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  useEffect(() => {
    setLoading(true);
    Promise.all([
      departamentosService.list(rede.tenantId),
      funcoesService.list(rede.tenantId),
      funcionariosService.list(rede.tenantId),
    ]).then(([d, f, fu]) => {
      setDepartamentos(d);
      setFuncoes(f);
      setFuncionarios(fu);
    }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const comAcesso = useMemo(() => funcionarios.filter((f) => f.possuiAcesso), [funcionarios]);

  const ativos = funcionarios.filter((f) => f.status === "ATIVO").length;
  const inativos = funcionarios.filter((f) => f.status === "INATIVO").length;
  const novosCadastros = funcionarios.filter((f) => dentroDeDias(f.criadoEm, 30)).length;
  const acessosAtivos = comAcesso.filter((f) => f.statusAcesso === "ATIVO").length;
  const acessosHoje = comAcesso.filter((f) => f.ultimoAcesso && isHoje(f.ultimoAcesso)).length;

  const nomeDepartamento = useMemo(() => new Map(departamentos.map((d) => [d.id, d.nome])), [departamentos]);
  const nomeFuncao = useMemo(() => new Map(funcoes.map((f) => [f.id, f.nome])), [funcoes]);

  const graficoDepartamento: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    funcionarios.forEach((f) => {
      const label = (f.departamentoId && nomeDepartamento.get(f.departamentoId)) || "Sem departamento";
      contagem.set(label, (contagem.get(label) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#0055FF" })).sort((a, b) => b.value - a.value);
  }, [funcionarios, nomeDepartamento]);

  const graficoFuncao: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    funcionarios.forEach((f) => {
      const label = (f.funcaoId && nomeFuncao.get(f.funcaoId)) || "Sem função";
      contagem.set(label, (contagem.get(label) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#A855F7" })).sort((a, b) => b.value - a.value);
  }, [funcionarios, nomeFuncao]);

  const graficoEvolucao = useMemo(() => evolucaoPorPeriodo(funcionarios.map((f) => f.criadoEm), periodo), [funcionarios, periodo]);

  // Distribuição real por status de acesso (snapshot atual) — substitui o antigo
  // gráfico de "acessos nos últimos 7 dias", que dependia de um histórico de sessões
  // que nunca existiu de verdade (só era simulado no protótipo local).
  const graficoStatusAcesso: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    comAcesso.forEach((f) => {
      const label = STATUS_ACESSO_LABEL[f.statusAcesso] ?? f.statusAcesso;
      contagem.set(label, (contagem.get(label) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value, color: "#3C82FF" })).sort((a, b) => b.value - a.value);
  }, [comAcesso]);

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader title="Dashboard" subtitle="Visão executiva da equipe — colaboradores, departamentos e acessos." />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Users size={18} />} label="Total Func." value={loading ? "—" : funcionarios.length} accent="text-[#3C82FF]" />
        <StatTile icon={<UserCheck size={18} />} label="Func. Ativos" value={loading ? "—" : ativos} accent="text-emerald-400" />
        <StatTile icon={<UserX size={18} />} label="Func. Inativos" value={loading ? "—" : inativos} accent="text-neutral-400" />
        <StatTile icon={<UserPlus size={18} />} label="Novos Cadastros" value={loading ? "—" : novosCadastros} accent="text-sky-400" />
        <StatTile icon={<Building2 size={18} />} label="Departamentos" value={loading ? "—" : departamentos.length} accent="text-purple-400" />
        <StatTile icon={<Briefcase size={18} />} label="Funções Cadastr." value={loading ? "—" : funcoes.length} accent="text-amber-400" />
        <StatTile icon={<ShieldCheck size={18} />} label="Acessos Ativos" value={loading ? "—" : acessosAtivos} accent="text-emerald-400" />
        <StatTile icon={<LogIn size={18} />} label="Acessos Hoje" value={loading ? "—" : acessosHoje} accent="text-[#3C82FF]" />
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Funcionários por Departamento">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoDepartamento} formatValue={(v) => `${v} funcionários`} />}
        </SectionCard>
        <SectionCard title="Funcionários por Função">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoFuncao} formatValue={(v) => `${v} funcionários`} />}
        </SectionCard>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard
          title="Evolução de Cadastros"
          actions={
            <select
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value as Periodo)}
              className="rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-xs font-semibold text-white outline-none transition focus:border-[#0055FF]"
            >
              {PERIODOS.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          }
        >
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : <MiniBarChart data={graficoEvolucao} formatValue={(v) => `${v} cadastros`} />}
        </SectionCard>
        <SectionCard title="Acessos ao Sistema" description="Distribuição atual por status, entre funcionários com acesso.">
          {loading ? <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p> : graficoStatusAcesso.length === 0 ? <p className="py-8 text-center text-sm text-neutral-500">Nenhum funcionário com acesso ao sistema ainda.</p> : <MiniBarChart data={graficoStatusAcesso} formatValue={(v) => `${v} usuário(s)`} />}
        </SectionCard>
      </div>
    </div>
  );
};

export default RecursosHumanosDashboard;
