import React, { useEffect, useMemo, useState } from "react";
import { Users, UserPlus, UserMinus, UserX, Info } from "lucide-react";
import {
  funcionariosService, Funcionario,
  departamentosService, Departamento,
  funcoesService, Funcao,
} from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDate } from "../../../../lib/utils";
import { ContabPageHeader, ContabTopNav, SectionCard, StatTile } from "../../components/shared";

function dentroDeDias(iso: string, dias: number): boolean {
  return Date.now() - new Date(iso).getTime() <= dias * 24 * 3600 * 1000;
}

const FolhaPagamento: React.FC = () => {
  const rede = useRedeVisao();
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      funcionariosService.list(rede.tenantId),
      departamentosService.list(rede.tenantId),
      funcoesService.list(rede.tenantId),
    ]).then(([f, d, fn]) => { setFuncionarios(f); setDepartamentos(d); setFuncoes(fn); }).finally(() => setLoading(false));
  }, [rede.tenantId]);

  const nomeDepartamento = useMemo(() => new Map(departamentos.map((d) => [d.id, d.nome])), [departamentos]);
  const nomeFuncao = useMemo(() => new Map(funcoes.map((f) => [f.id, f.nome])), [funcoes]);

  const admissoes = funcionarios.filter((f) => dentroDeDias(f.dataAdmissao, 30)).length;
  const demissoes = funcionarios.filter((f) => f.status === "INATIVO").length;
  const afastamentos = funcionarios.filter((f) => f.status === "AFASTADO").length;

  return (
    <div className="space-y-4 p-6 text-white">
      <ContabPageHeader title="Folha de Pagamento" subtitle="Dados reais integrados diretamente do módulo Recursos Humanos." />
      <ContabTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile icon={<Users size={18} />} label="Funcionários" value={loading ? "—" : funcionarios.length} accent="text-[#3C82FF]" />
        <StatTile icon={<UserPlus size={18} />} label="Admissões (30d)" value={loading ? "—" : admissoes} accent="text-emerald-400" />
        <StatTile icon={<UserMinus size={18} />} label="Demissões" value={loading ? "—" : demissoes} accent="text-red-400" />
        <StatTile icon={<UserX size={18} />} label="Afastamentos" value={loading ? "—" : afastamentos} accent="text-amber-400" />
      </div>

      <div className="flex items-start gap-2.5 rounded-xl border border-blue-800/40 bg-blue-500/10 px-4 py-3 text-xs text-blue-200">
        <Info size={15} className="mt-0.5 shrink-0" />
        <p>Controle de férias ainda não é modelado no módulo Recursos Humanos — assim que existir, aparecerá aqui automaticamente.</p>
      </div>

      <SectionCard title="Funcionários" description="Base para processamento da folha de pagamento pelo escritório contábil.">
        <div className="overflow-x-auto rounded-lg border border-neutral-800">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 bg-neutral-900 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-4 py-2.5">Nome</th>
                <th className="px-4 py-2.5">Departamento</th>
                <th className="px-4 py-2.5">Função</th>
                <th className="px-4 py-2.5">Admissão</th>
                <th className="px-4 py-2.5">Vínculo</th>
                <th className="px-4 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-500">Carregando...</td></tr>
              ) : funcionarios.length === 0 ? (
                <tr><td colSpan={6} className="px-4 py-8 text-center text-neutral-400">Nenhum funcionário cadastrado no RH.</td></tr>
              ) : funcionarios.map((f) => (
                <tr key={f.id} className="border-b border-neutral-800">
                  <td className="px-4 py-2.5 font-semibold text-white">{f.nome}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{(f.departamentoId && nomeDepartamento.get(f.departamentoId)) ?? "—"}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{(f.funcaoId && nomeFuncao.get(f.funcaoId)) ?? "—"}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{fmtDate(f.dataAdmissao)}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.tipoVinculo}</td>
                  <td className="px-4 py-2.5 text-neutral-400">{f.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default FolhaPagamento;
