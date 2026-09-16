import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesControladoriaService, ConfiguracoesControladoria } from "../../../../services/controladoria-mock.service";
import { ControladoriaPageHeader, ControladoriaTopNav, SectionCard } from "../../components/shared";
import GlobalHelp from "../../../../components/help/GlobalHelp";

const Toggle: React.FC<{ ativo: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({ ativo, onChange, disabled }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => onChange(!ativo)}
    className={`relative h-6 w-12 rounded-full border transition-all disabled:opacity-40 ${ativo ? "border-[#0047DD] bg-[#0055FF]" : "border-neutral-600 bg-neutral-700"}`}
  >
    <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ativo ? "left-6" : "left-0.5"}`} />
  </button>
);

const Linha: React.FC<{ titulo: string; descricao: string; children: React.ReactNode; helpKey?: string }> = ({ titulo, descricao, children, helpKey }) => (
  <div className="flex items-center justify-between gap-4 py-3">
    <div>
      <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
        {titulo}
        {helpKey && <GlobalHelp helpKey={helpKey} />}
      </p>
      <p className="text-xs text-neutral-500">{descricao}</p>
    </div>
    {children}
  </div>
);

const selectCls = "rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-1.5 text-sm text-white outline-none focus:border-blue-500";

const Configuracoes: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesControladoria | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesControladoriaService.get().then(setConfig); }, []);

  const set = <K extends keyof ConfiguracoesControladoria>(key: K, value: ConfiguracoesControladoria[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    await configuracoesControladoriaService.update(config);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-6 p-6 text-white">
        <ControladoriaPageHeader title="Configurações" />
        <ControladoriaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6 text-white">
      <ControladoriaPageHeader title="Configurações" subtitle="Parâmetros fiscais, financeiros e integrações do módulo." />
      <ControladoriaTopNav />

      <div className="grid gap-5 xl:grid-cols-3">
        <SectionCard title="Fiscal" accent="#F59E0B">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Alíquota Padrão" descricao="Usada no cálculo de impostos da DRE.">
              <div className="flex items-center gap-1">
                <NumberInput value={config.aliquotaPadrao} onChange={(n) => set("aliquotaPadrao", n)} className={`${selectCls} w-20 text-center`} />
                <span className="text-sm text-neutral-400">%</span>
              </div>
            </Linha>
            <Linha titulo="Regime Tributário" descricao="Define a base de cálculo fiscal da rede." helpKey="controladoria.regime_tributario">
              <select value={config.regimeTributario} onChange={(e) => set("regimeTributario", e.target.value as ConfiguracoesControladoria["regimeTributario"])} className={selectCls}>
                <option value="SIMPLES_NACIONAL">Simples Nacional</option>
                <option value="LUCRO_PRESUMIDO">Lucro Presumido</option>
                <option value="LUCRO_REAL">Lucro Real</option>
              </select>
            </Linha>
            <Linha titulo="Competência Fiscal" descricao="Periodicidade de apuração.">
              <select value={config.competenciaFiscal} onChange={(e) => set("competenciaFiscal", e.target.value as ConfiguracoesControladoria["competenciaFiscal"])} className={selectCls}>
                <option value="MENSAL">Mensal</option>
                <option value="TRIMESTRAL">Trimestral</option>
              </select>
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Financeiro" accent="#22C55E">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Moeda" descricao="Moeda padrão dos relatórios.">
              <select value={config.moeda} onChange={(e) => set("moeda", e.target.value as ConfiguracoesControladoria["moeda"])} className={selectCls}>
                <option value="BRL">Real (R$)</option>
                <option value="USD">Dólar (US$)</option>
                <option value="EUR">Euro (€)</option>
              </select>
            </Linha>
            <Linha titulo="Formato Monetário" descricao="Separador decimal exibido.">
              <select value={config.formatoMonetario} onChange={(e) => set("formatoMonetario", e.target.value as ConfiguracoesControladoria["formatoMonetario"])} className={selectCls}>
                <option value="1.234,56">1.234,56</option>
                <option value="1,234.56">1,234.56</option>
              </select>
            </Linha>
            <div className="py-3">
              <p className="mb-1.5 text-sm font-semibold text-white">Centros de Custos Padrão</p>
              <input value={config.centrosCustoPadrao} onChange={(e) => set("centrosCustoPadrao", e.target.value)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3 py-2 text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Taxas de Franquia" description="Entram automaticamente como receita da Matriz e despesa do franqueado — igual aos royalties." accent="#A855F7">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Taxa de Implantação" descricao="Cobrada da franquia ao aderir à plataforma.">
              <div className="flex items-center gap-1">
                <span className="text-sm text-neutral-400">R$</span>
                <NumberInput value={config.taxaImplantacaoPadrao} onChange={(n) => set("taxaImplantacaoPadrao", n)} className={`${selectCls} w-28 text-center`} />
              </div>
            </Linha>
            <Linha titulo="Taxa de Suporte (Mensalidade)" descricao="Cobrada mensalmente de cada franquia ativa.">
              <div className="flex items-center gap-1">
                <span className="text-sm text-neutral-400">R$</span>
                <NumberInput value={config.taxaSuporteMensal} onChange={(n) => set("taxaSuporteMensal", n)} className={`${selectCls} w-28 text-center`} />
              </div>
            </Linha>
          </div>
        </SectionCard>

        <SectionCard title="Integrações" description="Ative ou desative a sincronização automática com os demais módulos." accent="#3C82FF">
          <div className="divide-y divide-neutral-800">
            <Linha titulo="Financeiro" descricao="Sincronização automática de receitas.">
              <Toggle ativo={config.integracaoFinanceiro} onChange={(v) => set("integracaoFinanceiro", v)} />
            </Linha>
            <Linha titulo="Pagamentos" descricao="Conciliação automática de taxas.">
              <Toggle ativo={config.integracaoPagamentos} onChange={(v) => set("integracaoPagamentos", v)} />
            </Linha>
            <Linha titulo="Contabilidade" descricao="Envio automático da DRE ao escritório contábil.">
              <Toggle ativo={config.integracaoContabilidade} onChange={(v) => set("integracaoContabilidade", v)} />
            </Linha>
          </div>
        </SectionCard>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
          {salvando ? "Salvando..." : "Salvar Configurações"}
        </button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configurações salvas.</span>}
      </div>
    </div>
  );
};

export default Configuracoes;
