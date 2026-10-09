import React, { useMemo, useState } from "react";
import { Users, UserCheck, UserX, UserPlus, Building2, Briefcase, ShieldCheck, LogIn, TrendingUp, Network } from "lucide-react";
import {
  departamentosService, Departamento,
  funcoesService, Funcao,
  funcionariosService, Funcionario,
} from "../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, StatTile } from "../components/shared";
import { BarDatum } from "../../financeiro/components/MiniBarChart";
import { TimeSeriesPanel, RankBarChart } from "../../dashboard-corporativo/components/TrendChart";
import CategoriaBreakdown from "../../dashboard-corporativo/components/CategoriaBreakdown";
import { SeletorPeriodo } from "../../dashboard-corporativo/components/shared";
import { useCarregamento } from "../../../hooks/useCarregamento";

type Periodo = "7 Dias" | "30 Dias" | "90 Dias" | "12 Meses";
const PERIODOS: Periodo[] = ["7 Dias", "30 Dias", "90 Dias", "12 Meses"];

const DIA_MS = 24 * 3600 * 1000;
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function isHoje(iso: string): boolean {
  const d = new Date(iso), h = new Date();
  return d.getFullYear() === h.getFullYear() && d.getMonth() === h.getMonth() && d.getDate() === h.getDate();
}

const STATUS_ACESSO_LABEL: Record<string, string> = {
  ATIVO: "Ativo", BLOQUEADO: "Bloqueado", CONVITE_ENVIADO: "Convite Enviado",
  AGUARDANDO_PRIMEIRO_ACESSO: "Aguardando 1º Acesso", INATIVO: "Sem Acesso",
};

// Cor por status — mesma semântica dos badges (StatusAcessoBadge).
const STATUS_ACESSO_COR: Record<string, string> = {
  ATIVO: "#22C55E", BLOQUEADO: "#EF4444", CONVITE_ENVIADO: "#38BDF8",
  AGUARDANDO_PRIMEIRO_ACESSO: "#F59E0B", INATIVO: "#6B7280",
};

function dentroDeDias(iso: string, dias: number): boolean {
  return Date.now() - new Date(iso).getTime() <= dias * DIA_MS;
}

const inicioDoDia = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const ddmm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

/**
 * Série temporal de cadastros, em ordem cronológica e com buckets vazios
 * preenchidos com zero — o gráfico de área precisa do eixo contínuo (um dia sem
 * cadastro é um ponto em 0, não um ponto que some).
 */
function evolucaoPorPeriodo(datas: string[], periodo: Periodo): BarDatum[] {
  const hoje = inicioDoDia(new Date());

  if (periodo === "12 Meses") {
    const serie = Array.from({ length: 12 }, (_, i) => {
      const m = new Date(hoje.getFullYear(), hoje.getMonth() - (11 - i), 1);
      return { label: `${MESES[m.getMonth()]}/${String(m.getFullYear()).slice(2)}`, value: 0 };
    });
    datas.forEach((iso) => {
      const d = new Date(iso);
      const diff = (hoje.getFullYear() - d.getFullYear()) * 12 + (hoje.getMonth() - d.getMonth());
      if (diff >= 0 && diff < 12) serie[11 - diff].value += 1;
    });
    return serie;
  }

  // Diário (7/30 dias) ou semanal (90 dias → 13 semanas).
  const passoDias = periodo === "90 Dias" ? 7 : 1;
  const n = periodo === "7 Dias" ? 7 : periodo === "30 Dias" ? 30 : 13;
  const serie = Array.from({ length: n }, (_, i) => ({
    label: ddmm(new Date(hoje.getTime() - ((n - 1 - i) * passoDias + (passoDias - 1)) * DIA_MS)),
    value: 0,
  }));
  datas.forEach((iso) => {
    const diffDias = Math.floor((hoje.getTime() - inicioDoDia(new Date(iso)).getTime()) / DIA_MS);
    const idx = Math.floor(diffDias / passoDias);
    if (diffDias >= 0 && idx < n) serie[n - 1 - idx].value += 1;
  });
  return serie;
}

const pct = (parte: number, total: number) => (total > 0 ? `${((parte / total) * 100).toFixed(0)}% do total` : "sem colaboradores");

const Carregando: React.FC = () => (
  <div className="flex h-40 items-center justify-center">
    <span className="h-6 w-6 animate-spin rounded-full border-2 border-neutral-700 border-t-[#3C82FF]" />
  </div>
);

const RecursosHumanosDashboard: React.FC = () => {
  const rede = useRedeVisao();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [periodo, setPeriodo] = useState<Periodo>("30 Dias");

  const { loading } = useCarregamento(() => {
    return Promise.all([
      departamentosService.list(rede.tenantId),
      funcoesService.list(rede.tenantId),
      funcionariosService.list(rede.tenantId),
    ]).then(([d, f, fu]) => {
      setDepartamentos(d);
      setFuncoes(f);
      setFuncionarios(fu);
    });
  }, [rede.tenantId]);

  const comAcesso = useMemo(() => funcionarios.filter((f) => f.possuiAcesso), [funcionarios]);

  const total = funcionarios.length;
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
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value }));
  }, [funcionarios, nomeDepartamento]);

  const graficoFuncao: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    funcionarios.forEach((f) => {
      const label = (f.funcaoId && nomeFuncao.get(f.funcaoId)) || "Sem função";
      contagem.set(label, (contagem.get(label) ?? 0) + 1);
    });
    return Array.from(contagem.entries()).map(([label, value]) => ({ label, value }));
  }, [funcionarios, nomeFuncao]);

  const graficoEvolucao = useMemo(() => evolucaoPorPeriodo(funcionarios.map((f) => f.criadoEm), periodo), [funcionarios, periodo]);

  // Distribuição real por status de acesso (snapshot atual) — substitui o antigo
  // gráfico de "acessos nos últimos 7 dias", que dependia de um histórico de sessões
  // que nunca existiu de verdade (só era simulado no protótipo local).
  const graficoStatusAcesso: BarDatum[] = useMemo(() => {
    const contagem = new Map<string, number>();
    comAcesso.forEach((f) => contagem.set(f.statusAcesso, (contagem.get(f.statusAcesso) ?? 0) + 1));
    return Array.from(contagem.entries()).map(([status, value]) => ({
      label: STATUS_ACESSO_LABEL[status] ?? status,
      value,
      color: STATUS_ACESSO_COR[status] ?? "#6B7280",
    }));
  }, [comAcesso]);

  const v = (n: number) => (loading ? "—" : n.toLocaleString("pt-BR"));

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader title="Dashboard" subtitle="Visão executiva da equipe — colaboradores, departamentos e acessos." />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
        <StatTile icon={<Users size={16} />} label="Total Func." value={v(total)} sub={loading ? undefined : `${departamentos.length} departamento(s)`} accent="#3C82FF" />
        <StatTile icon={<UserCheck size={16} />} label="Func. Ativos" value={v(ativos)} sub={loading ? undefined : pct(ativos, total)} accent="#22C55E" />
        <StatTile icon={<UserX size={16} />} label="Func. Inativos" value={v(inativos)} sub={loading ? undefined : pct(inativos, total)} accent="#94A3B8" />
        <StatTile icon={<UserPlus size={16} />} label="Novos Cadastros" value={v(novosCadastros)} sub="últimos 30 dias" accent="#38BDF8" />
        <StatTile icon={<Building2 size={16} />} label="Departamentos" value={v(departamentos.length)} sub="estrutura cadastrada" accent="#A855F7" />
        <StatTile icon={<Briefcase size={16} />} label="Funções Cadastr." value={v(funcoes.length)} sub="cargos disponíveis" accent="#F59E0B" />
        <StatTile icon={<ShieldCheck size={16} />} label="Acessos Ativos" value={v(acessosAtivos)} sub={loading ? undefined : `de ${comAcesso.length} com acesso`} accent="#10B981" />
        <StatTile icon={<LogIn size={16} />} label="Acessos Hoje" value={v(acessosHoje)} sub="logins no dia" accent="#0055FF" />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard title="Funcionários por Departamento" description="Composição da equipe entre os departamentos." accent="#A855F7" secondary="#3C82FF" icon={<Building2 size={16} />}>
          {loading ? <Carregando /> : (
            <CategoriaBreakdown
              data={graficoDepartamento}
              unidade="funcionários"
              formatValue={(n) => `${n.toLocaleString("pt-BR")} funcionário(s)`}
              grupo={{ singular: "departamento", plural: "departamentos", feminino: false }}
              sufixoTotal="no total"
              emptyLabel="Nenhum funcionário cadastrado ainda."
              listaCompleta
            />
          )}
        </SectionCard>
        <SectionCard title="Acessos ao Sistema" description="Distribuição atual por status, entre funcionários com acesso." accent="#22C55E" secondary="#F59E0B" icon={<ShieldCheck size={16} />}>
          {loading ? <Carregando /> : (
            <CategoriaBreakdown
              data={graficoStatusAcesso}
              unidade="usuários"
              formatValue={(n) => `${n.toLocaleString("pt-BR")} usuário(s)`}
              grupo={{ singular: "status", plural: "status", feminino: false }}
              sufixoTotal="com acesso"
              emptyLabel="Nenhum funcionário com acesso ao sistema ainda."
            />
          )}
        </SectionCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SectionCard
          title="Evolução de Cadastros"
          description="Novos colaboradores cadastrados ao longo do período."
          accent="#3C82FF"
          secondary="#38BDF8"
          icon={<TrendingUp size={16} />}
          actions={<SeletorPeriodo opcoes={PERIODOS.map((p) => ({ value: p, label: p }))} valor={periodo} onChange={(p) => setPeriodo(p as Periodo)} />}
        >
          {loading ? <Carregando /> : (
            <TimeSeriesPanel
              data={graficoEvolucao}
              color="#3C82FF"
              altura={160}
              formatValue={(n) => (Number.isInteger(n) ? n.toLocaleString("pt-BR") : n.toLocaleString("pt-BR", { maximumFractionDigits: 1 }))}
              emptyLabel="Nenhum cadastro no período."
            />
          )}
        </SectionCard>
        <SectionCard title="Funcionários por Função" description="Ranking das funções com mais colaboradores." accent="#F59E0B" secondary="#A855F7" icon={<Network size={16} />}>
          {loading ? <Carregando /> : (
            <RankBarChart data={graficoFuncao} color="#F59E0B" formatValue={(n) => `${n.toLocaleString("pt-BR")} func.`} emptyLabel="Nenhum funcionário cadastrado ainda." />
          )}
        </SectionCard>
      </div>
    </div>
  );
};

export default RecursosHumanosDashboard;
