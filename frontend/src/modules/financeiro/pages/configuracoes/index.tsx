import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesFinanceiroService, ConfiguracoesFinanceiro } from "../../../../services/financeiro-mock.service";
import { FinanceiroPageHeader, FinanceiroTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesFinanceiroPage: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesFinanceiro | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesFinanceiroService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesFinanceiro>(key: K, value: ConfiguracoesFinanceiro[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesFinanceiroService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <FinanceiroPageHeader title="Configurações" subtitle="Regras gerais do módulo Financeiro." />
      <FinanceiroTopNav />

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Assinaturas" accent>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Parcelamento Máximo</label>
              <select
                value={config.parcelamentoMaximoAssinatura}
                onChange={(e) => update("parcelamentoMaximoAssinatura", Number(e.target.value) as ConfiguracoesFinanceiro["parcelamentoMaximoAssinatura"])}
                className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500"
              >
                {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}x</option>)}
              </select>
            </div>
            <CheckRow label="Controle de Juros" checked={config.controleJurosAssinatura} onChange={(v) => update("controleJurosAssinatura", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Diárias" accent>
          <div className="space-y-2">
            <CheckRow label="PIX Obrigatório" checked={config.pixObrigatorioDiarias} onChange={(v) => update("pixObrigatorioDiarias", v)} />
            <CheckRow label="Liberação Automática" checked={config.liberacaoAutomaticaDiarias} onChange={(v) => update("liberacaoAutomaticaDiarias", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Royalties" accent>
          <div className="space-y-2">
            <CheckRow label="Controle Automático" checked={config.royaltiesControleAutomatico} onChange={(v) => update("royaltiesControleAutomatico", v)} />
            <CheckRow label="Fechamento Mensal" checked={config.royaltiesFechamentoMensal} onChange={(v) => update("royaltiesFechamentoMensal", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Relatórios" accent>
          <div className="space-y-2">
            <CheckRow label="Exportação PDF" checked={config.exportacaoPdf} onChange={(v) => update("exportacaoPdf", v)} />
            <CheckRow label="Exportação Excel" checked={config.exportacaoExcel} onChange={(v) => update("exportacaoExcel", v)} />
            <CheckRow label="Exportação CSV" checked={config.exportacaoCsv} onChange={(v) => update("exportacaoCsv", v)} />
          </div>
        </SectionCard>
      </div>

      <div className="flex items-center gap-3">
        <button onClick={() => void salvar()} className="rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition">Salvar Configurações</button>
        {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
      </div>
    </div>
  );
};

export default ConfiguracoesFinanceiroPage;
