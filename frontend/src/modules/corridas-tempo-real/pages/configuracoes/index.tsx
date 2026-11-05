import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesCorridasService, ConfiguracoesModuloCorridas } from "../../../../services/corridas-mock.service";
import { CorridasPageHeader, CorridasTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesCorridas: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesModuloCorridas | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesCorridasService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesModuloCorridas>(key: K, value: ConfiguracoesModuloCorridas[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesCorridasService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <CorridasPageHeader title="Configurações" subtitle="Configurações gerais do módulo de corridas." back />
      <CorridasTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Operação" accent>
          <div className="space-y-3">
            <CheckRow label="Permitir Corridas Agendadas" checked={config.permitirCorridasAgendadas} onChange={(v) => update("permitirCorridasAgendadas", v)} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo Máximo de Espera (min)</label>
              <NumberInput decimal={false} value={config.tempoMaximoEsperaMinutos} onChange={(n) => update("tempoMaximoEsperaMinutos", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Card de Corrida Aceita — Duração (seg)</label>
              <NumberInput decimal={false} value={config.tempoCardAceitoSegundos} onChange={(n) => update("tempoCardAceitoSegundos", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Agendar com no mínimo (min)</label>
                <NumberInput decimal={false} value={config.agendamentoAntecedenciaMinimaMinutos} onChange={(n) => update("agendamentoAntecedenciaMinimaMinutos", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Agendar com no máximo (dias)</label>
                <NumberInput decimal={false} value={config.agendamentoAntecedenciaMaximaDias} onChange={(n) => update("agendamentoAntecedenciaMaximaDias", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <CheckRow label="Cancelamento Automático" checked={config.cancelamentoAutomatico} onChange={(v) => update("cancelamentoAutomatico", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Monitoramento" accent>
          <div className="space-y-2">
            <CheckRow label="Atualização em Tempo Real" checked={config.atualizacaoTempoReal} onChange={(v) => update("atualizacaoTempoReal", v)} />
            <CheckRow label="Exibir Rotas" checked={config.exibirRotas} onChange={(v) => update("exibirRotas", v)} />
            <CheckRow label="Exibir Coordenadas" checked={config.exibirCoordenadas} onChange={(v) => update("exibirCoordenadas", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Auditoria" accent>
          <div className="space-y-2">
            <CheckRow label="Salvar Histórico" checked={config.salvarHistorico} onChange={(v) => update("salvarHistorico", v)} />
            <CheckRow label="Salvar Rotas" checked={config.salvarRotas} onChange={(v) => update("salvarRotas", v)} />
            <CheckRow label="Registrar Alterações" checked={config.registrarAlteracoes} onChange={(v) => update("registrarAlteracoes", v)} />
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

export default ConfiguracoesCorridas;
