import React, { useEffect, useMemo, useState } from "react";
import { Building2, User, Crown } from "lucide-react";
import {
  departamentosService, Departamento,
  funcionariosService, Funcionario,
  funcoesService, Funcao,
} from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard } from "../../components/shared";

function agruparPorGestor(lista: Funcionario[]): Map<string | null, Funcionario[]> {
  const porGestor = new Map<string | null, Funcionario[]>();
  const idsNoGrupo = new Set(lista.map((f) => f.id));
  lista.forEach((f) => {
    const gestorId = f.gestorResponsavelId && idsNoGrupo.has(f.gestorResponsavelId) ? f.gestorResponsavelId : null;
    const grupo = porGestor.get(gestorId) ?? [];
    grupo.push(f);
    porGestor.set(gestorId, grupo);
  });
  return porGestor;
}

const NoFuncionario: React.FC<{ funcionario: Funcionario; porGestor: Map<string | null, Funcionario[]>; nomeFuncao: Map<string, string> }> = ({ funcionario, porGestor, nomeFuncao }) => {
  const subordinados = porGestor.get(funcionario.id) ?? [];
  return (
    <li>
      <div className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-800 text-neutral-400"><User size={13} /></span>
        <div>
          <p className="text-sm font-semibold text-white">{funcionario.nome}</p>
          <p className="text-xs text-neutral-500">{(funcionario.funcaoId && nomeFuncao.get(funcionario.funcaoId)) || funcionario.cargo || "—"}</p>
        </div>
      </div>
      {subordinados.length > 0 && (
        <ul className="ml-4 mt-2 space-y-2 border-l border-neutral-800 pl-4">
          {subordinados.map((s) => <NoFuncionario key={s.id} funcionario={s} porGestor={porGestor} nomeFuncao={nomeFuncao} />)}
        </ul>
      )}
    </li>
  );
};

const Organograma: React.FC = () => {
  const rede = useRedeVisao();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.all([departamentosService.list(rede.tenantId), funcionariosService.list(rede.tenantId), funcoesService.list(rede.tenantId)])
      .then(([d, f, fn]) => { setDepartamentos(d); setFuncionarios(f); setFuncoes(fn); })
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const nomeFuncao = useMemo(() => new Map(funcoes.map((f) => [f.id, f.nome])), [funcoes]);
  const nomeFuncionario = useMemo(() => new Map(funcionarios.map((f) => [f.id, f.nome])), [funcionarios]);
  const semDepartamento = useMemo(() => funcionarios.filter((f) => !f.departamentoId), [funcionarios]);

  return (
    <div className="space-y-4 p-6 text-white">
      <RHPageHeader title="Organograma" subtitle="Estrutura hierárquica: Departamento → Gestor → Funcionários." />
      <RHTopNav />
      <RedeVisaoBar />

      {loading ? (
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      ) : departamentos.length === 0 ? (
        <p className="py-10 text-center text-neutral-400">Nenhum departamento cadastrado.</p>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {departamentos.map((d) => {
            const doDepartamento = funcionarios.filter((f) => f.departamentoId === d.id);
            const porGestor = agruparPorGestor(doDepartamento);
            const raizes = porGestor.get(null) ?? [];
            return (
              <SectionCard key={d.id} title={d.nome} description={`${doDepartamento.length} funcionário(s)`}>
                {d.gestorResponsavelId && (
                  <p className="mb-3 flex items-center gap-1.5 text-xs text-amber-300"><Crown size={13} /> Gestor: {nomeFuncionario.get(d.gestorResponsavelId) ?? "—"}</p>
                )}
                {raizes.length === 0 ? (
                  <p className="py-4 text-center text-sm text-neutral-500">Sem funcionários neste departamento.</p>
                ) : (
                  <ul className="space-y-2">
                    {raizes.map((f) => <NoFuncionario key={f.id} funcionario={f} porGestor={porGestor} nomeFuncao={nomeFuncao} />)}
                  </ul>
                )}
              </SectionCard>
            );
          })}

          {semDepartamento.length > 0 && (
            <SectionCard title="Sem Departamento" description={`${semDepartamento.length} funcionário(s)`}>
              <ul className="space-y-2">
                {semDepartamento.map((f) => (
                  <li key={f.id} className="flex items-center gap-2 rounded-lg border border-neutral-800 bg-neutral-950/60 px-3 py-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-neutral-800 text-neutral-400"><Building2 size={13} /></span>
                    <p className="text-sm font-semibold text-white">{f.nome}</p>
                  </li>
                ))}
              </ul>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
};

export default Organograma;
