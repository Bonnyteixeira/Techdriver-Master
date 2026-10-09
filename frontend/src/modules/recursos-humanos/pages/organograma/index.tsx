import React, { useMemo, useState } from "react";
import { Building2, Crown, Users, UserX, Network } from "lucide-react";
import {
  departamentosService, Departamento,
  funcionariosService, Funcionario,
  funcoesService, Funcao,
} from "../../../../services/recursos-humanos-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { RHPageHeader, RHTopNav, SectionCard, StatTile, EstadoLista, Avatar, corDoIndice, Paginacao, usePaginacao } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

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

const NoFuncionario: React.FC<{ funcionario: Funcionario; porGestor: Map<string | null, Funcionario[]>; nomeFuncao: Map<string, string>; cor: string }> = ({ funcionario, porGestor, nomeFuncao, cor }) => {
  const subordinados = porGestor.get(funcionario.id) ?? [];
  return (
    <li className="relative">
      <div className="flex items-center gap-2.5 rounded-lg border border-neutral-800/80 bg-neutral-950/60 px-3 py-2 transition-colors hover:border-neutral-700">
        <Avatar nome={funcionario.nome} foto={funcionario.foto} size={30} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{funcionario.nome}</p>
          <p className="truncate text-xs text-neutral-500">{(funcionario.funcaoId && nomeFuncao.get(funcionario.funcaoId)) || funcionario.cargo || "—"}</p>
        </div>
        {subordinados.length > 0 && (
          <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold tabular-nums" style={{ color: cor, borderColor: `${cor}44`, backgroundColor: `${cor}12` }}>
            {subordinados.length} subord.
          </span>
        )}
      </div>
      {subordinados.length > 0 && (
        <ul className="ml-4 mt-2 space-y-2 border-l pl-4" style={{ borderColor: `${cor}55` }}>
          {subordinados.map((s) => <NoFuncionario key={s.id} funcionario={s} porGestor={porGestor} nomeFuncao={nomeFuncao} cor={cor} />)}
        </ul>
      )}
    </li>
  );
};

const SemDepartamentoCard: React.FC<{ lista: Funcionario[] }> = ({ lista }) => {
  const pag = usePaginacao(lista, 10);
  return (
    <SectionCard flush title="Sem Departamento" description={`${lista.length} funcionário(s) fora da estrutura`} accent="#94A3B8" icon={<UserX size={16} />}>
      <ul className="grid gap-2 px-4 pb-4 sm:grid-cols-2">
        {pag.itens.map((f) => (
          <li key={f.id} className="flex items-center gap-2.5 rounded-lg border border-neutral-800/80 bg-neutral-950/60 px-3 py-2">
            <Avatar nome={f.nome} foto={f.foto} size={30} />
            <p className="truncate text-sm font-semibold text-white">{f.nome}</p>
          </li>
        ))}
      </ul>
      <Paginacao pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="funcionário(s)" />
    </SectionCard>
  );
};

const Organograma: React.FC = () => {
  const rede = useRedeVisao();
  const [departamentos, setDepartamentos] = useState<Departamento[]>([]);
  const [funcionarios, setFuncionarios] = useState<Funcionario[]>([]);
  const [funcoes, setFuncoes] = useState<Funcao[]>([]);

  const { loading } = useCarregamento(() => {
    return Promise.all([departamentosService.list(rede.tenantId), funcionariosService.list(rede.tenantId), funcoesService.list(rede.tenantId)])
      .then(([d, f, fn]) => { setDepartamentos(d); setFuncionarios(f); setFuncoes(fn); });
  }, [rede.tenantId]);

  const nomeFuncao = useMemo(() => new Map(funcoes.map((f) => [f.id, f.nome])), [funcoes]);
  const nomeFuncionario = useMemo(() => new Map(funcionarios.map((f) => [f.id, f.nome])), [funcionarios]);
  const semDepartamento = useMemo(() => funcionarios.filter((f) => !f.departamentoId), [funcionarios]);
  const gestores = useMemo(() => {
    const ids = new Set(funcionarios.map((f) => f.id));
    return new Set(funcionarios.map((f) => f.gestorResponsavelId).filter((id): id is string => !!id && ids.has(id))).size;
  }, [funcionarios]);
  const pag = usePaginacao(departamentos, 6);

  return (
    <div className="space-y-8 p-6 text-white">
      <RHPageHeader title="Organograma" subtitle="Estrutura hierárquica: Departamento → Gestor → Funcionários." />
      <RHTopNav />
      <RedeVisaoBar />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <StatTile icon={<Building2 size={16} />} label="Departamentos" value={loading ? "—" : departamentos.length} sub="na estrutura" accent="#A855F7" />
        <StatTile icon={<Users size={16} />} label="Funcionários" value={loading ? "—" : funcionarios.length} sub="no organograma" accent="#3C82FF" />
        <StatTile icon={<Crown size={16} />} label="Gestores" value={loading ? "—" : gestores} sub="com subordinados diretos" accent="#F59E0B" />
        <StatTile icon={<UserX size={16} />} label="Sem Departamento" value={loading ? "—" : semDepartamento.length} sub="fora da estrutura" accent="#94A3B8" />
      </div>

      {loading ? (
        <EstadoLista loading />
      ) : departamentos.length === 0 ? (
        <EstadoLista><Network size={22} className="text-neutral-600" /> Nenhum departamento cadastrado.</EstadoLista>
      ) : (
        <>
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {pag.itens.map((d, i) => {
            const cor = corDoIndice((pag.pagina - 1) * pag.porPagina + i);
            const doDepartamento = funcionarios.filter((f) => f.departamentoId === d.id);
            const porGestor = agruparPorGestor(doDepartamento);
            const raizes = porGestor.get(null) ?? [];
            const gestor = d.gestorResponsavelId ? nomeFuncionario.get(d.gestorResponsavelId) : undefined;
            return (
              <SectionCard key={d.id} title={d.nome} description={`${doDepartamento.length} funcionário(s)`} accent={cor} icon={<Building2 size={16} />}>
                {d.gestorResponsavelId && (
                  <div className="mb-3 flex items-center gap-2.5 rounded-lg border border-amber-700/30 bg-amber-500/[0.07] px-3 py-2 shadow-[0_0_16px_-8px_#F59E0B]">
                    {gestor ? <Avatar nome={gestor} size={28} /> : null}
                    <div className="min-w-0">
                      <p className="flex items-center gap-1 text-[10px] uppercase tracking-[0.12em] text-amber-300/80"><Crown size={11} /> Gestor</p>
                      <p className="truncate text-sm font-semibold text-amber-100">{gestor ?? "—"}</p>
                    </div>
                  </div>
                )}
                {raizes.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-neutral-800 py-4 text-center text-sm text-neutral-500">Sem funcionários neste departamento.</p>
                ) : (
                  <ul className="max-h-[420px] space-y-2 overflow-y-auto pr-1 [scrollbar-width:thin]">
                    {raizes.map((f) => <NoFuncionario key={f.id} funcionario={f} porGestor={porGestor} nomeFuncao={nomeFuncao} cor={cor} />)}
                  </ul>
                )}
              </SectionCard>
            );
          })}

        </div>
        <Paginacao solta pagina={pag.pagina} totalItens={pag.totalItens} porPagina={pag.porPagina} onChange={pag.setPagina} rotulo="departamento(s)" />
        </>
      )}

      {!loading && semDepartamento.length > 0 && <SemDepartamentoCard lista={semDepartamento} />}
    </div>
  );
};

export default Organograma;
