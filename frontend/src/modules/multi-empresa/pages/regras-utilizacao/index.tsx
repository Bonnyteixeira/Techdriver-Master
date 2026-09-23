import React, { useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { useAuth } from "../../../../contexts/AuthContext";
import { Switch } from "../../../../components/ui/switch";
import {
  Empresa, empresasService, PermissoesUtilizacao, RegraUtilizacao, regrasUtilizacaoService,
} from "../../../../services/corporativo-mock.service";
import { CorporativoPageHeader, CorporativoTopNav, SectionCard } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

const PERMISSOES_LABEL: Record<keyof PermissoesUtilizacao, string> = {
  urbanas: "Corridas Urbanas", intermunicipais: "Viagens Intermunicipais", aeroporto: "Aeroporto",
  executivo: "Executivo", black: "Black", personalizados: "Serviços Personalizados",
};

const DIAS_SEMANA = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

const RegrasUtilizacaoPage: React.FC = () => {
  const rede = useRedeVisao();
  const { user } = useAuth();
  const [empresas, setEmpresas] = useState<Empresa[]>([]);
  const [empresaId, setEmpresaId] = useState("");
  const [regra, setRegra] = useState<RegraUtilizacao | null>(null);
  const [salvo, setSalvo] = useState(false);

  const { loading } = useCarregamento(() => {
    return empresasService.list(rede.tenantId).then((emp) => { setEmpresas(emp); if (emp[0]) setEmpresaId(emp[0].id); });
  }, [rede.tenantId]);

  useCarregamento(() => {
    if (!empresaId || !rede.tenantId) { setRegra(null); return; }
    return regrasUtilizacaoService.get(empresaId, rede.tenantId).then(setRegra);
  }, [empresaId, rede.tenantId]);

  const empresaAtual = useMemo(() => empresas.find((e) => e.id === empresaId), [empresas, empresaId]);

  const atualizarPermissao = (chave: keyof PermissoesUtilizacao, valor: boolean) => {
    if (!regra) return;
    setRegra({ ...regra, permissoes: { ...regra.permissoes, [chave]: valor } });
  };

  const toggleDia = (dia: number) => {
    if (!regra) return;
    const dias = regra.restricoes.diasSemana.includes(dia) ? regra.restricoes.diasSemana.filter((d) => d !== dia) : [...regra.restricoes.diasSemana, dia];
    setRegra({ ...regra, restricoes: { ...regra.restricoes, diasSemana: dias } });
  };

  const salvar = async () => {
    if (!regra) return;
    const atualizada = await regrasUtilizacaoService.update(regra, user?.name ?? "Sistema");
    setRegra(atualizada);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 1800);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CorporativoPageHeader title="Regras de Utilização" subtitle="Política de uso da plataforma por empresa conveniada." />
      <CorporativoTopNav />
      <RedeVisaoBar />

      <div className="flex flex-wrap items-end gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900 p-3.5">
        <div className="space-y-1">
          <label className="text-xs uppercase tracking-[0.15em] text-neutral-500">Empresa</label>
          <select value={empresaId} onChange={(e) => setEmpresaId(e.target.value)} className="min-w-[220px] rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500">
            <option value="">Selecione...</option>
            {empresas.map((e) => <option key={e.id} value={e.id}>{e.nomeFantasia}</option>)}
          </select>
        </div>
      </div>

      {loading ? (
        <p className="p-6 text-sm text-neutral-400">Carregando...</p>
      ) : !empresaAtual ? (
        <SectionCard title="Nenhuma empresa selecionada"><p className="text-sm text-neutral-400">Cadastre uma empresa em "Empresas" para configurar as regras de utilização.</p></SectionCard>
      ) : !regra ? (
        <p className="p-6 text-sm text-neutral-400">Carregando regras...</p>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Permissões" description="Categorias de serviço liberadas para essa empresa." accent="#34D399">
              <div className="space-y-2">
                {(Object.keys(PERMISSOES_LABEL) as (keyof PermissoesUtilizacao)[]).map((chave) => (
                  <label key={chave} className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
                    <span>{PERMISSOES_LABEL[chave]}</span>
                    <Switch checked={regra.permissoes[chave]} onCheckedChange={(v) => atualizarPermissao(chave, v)} />
                  </label>
                ))}
              </div>
            </SectionCard>

            <SectionCard title="Restrições" description="Horários, dias e limite financeiro mensal." accent="#FBBF24">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Horário Início</label>
                    <input type="time" value={regra.restricoes.horarioInicio} onChange={(e) => setRegra({ ...regra, restricoes: { ...regra.restricoes, horarioInicio: e.target.value } })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Horário Fim</label>
                    <input type="time" value={regra.restricoes.horarioFim} onChange={(e) => setRegra({ ...regra, restricoes: { ...regra.restricoes, horarioFim: e.target.value } })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Dias da Semana</label>
                  <div className="flex flex-wrap gap-1.5">
                    {DIAS_SEMANA.map((label, idx) => (
                      <button key={idx} type="button" onClick={() => toggleDia(idx)} className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${regra.restricoes.diasSemana.includes(idx) ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}>{label}</button>
                    ))}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite Financeiro Mensal (R$)</label>
                  <input type="number" min={0} step="0.01" value={regra.restricoes.limiteFinanceiroMensal} onChange={(e) => setRegra({ ...regra, restricoes: { ...regra.restricoes, limiteFinanceiroMensal: +e.target.value } })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Salvar Regras</button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
          </div>
        </>
      )}
    </div>
  );
};

export default RegrasUtilizacaoPage;
