import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesComunicacaoService, ConfiguracoesComunicacao } from "../../../../services/comunicacao-mock.service";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard } from "../../components/shared";
import GlobalHelp from "../../../../components/help/GlobalHelp";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; helpKey?: string }> = ({ label, checked, onChange, helpKey }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span className="flex items-center gap-1.5">
      {label}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesComunicacaoPage: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesComunicacao | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesComunicacaoService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesComunicacao>(key: K, value: ConfiguracoesComunicacao[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesComunicacaoService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralComunicacaoPageHeader title="Configurações" subtitle="Regras gerais da Central de Comunicação." />
      <CentralComunicacaoTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Comunicação">
          <div className="space-y-2">
            <CheckRow label="Permitir Comunicação Entre Franquias" checked={config.permitirEntreFranquias} onChange={(v) => update("permitirEntreFranquias", v)} />
            <CheckRow label="Permitir Áudios" checked={config.permitirAudios} onChange={(v) => update("permitirAudios", v)} />
            <CheckRow label="Permitir Imagens" checked={config.permitirImagens} onChange={(v) => update("permitirImagens", v)} />
            <CheckRow label="Permitir Arquivos" checked={config.permitirArquivos} onChange={(v) => update("permitirArquivos", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Notificações">
          <div className="space-y-2">
            <CheckRow label="Notificações em Tempo Real" checked={config.notificacoesTempoReal} onChange={(v) => update("notificacoesTempoReal", v)} />
            <CheckRow label="Som de Notificação" checked={config.somNotificacao} onChange={(v) => update("somNotificacao", v)} />
            <CheckRow label="Alertas Prioritários" checked={config.alertasPrioritarios} onChange={(v) => update("alertasPrioritarios", v)} helpKey="central_comunicacao.prioridade" />
          </div>
        </SectionCard>

        <SectionCard title="Retenção">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo de Armazenamento (dias)</label>
              <NumberInput decimal={false} value={config.tempoArmazenamentoDias} onChange={(n) => update("tempoArmazenamentoDias", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite de Arquivos por Conversa</label>
              <NumberInput decimal={false} value={config.limiteArquivosPorConversa} onChange={(n) => update("limiteArquivosPorConversa", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite de Upload (MB)</label>
              <NumberInput decimal={false} value={config.limiteUploadMb} onChange={(n) => update("limiteUploadMb", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
              <p className="text-[10px] text-neutral-600">O envio de arquivos usa armazenamento embutido na própria mensagem — limite prático de 8 MB por arquivo.</p>
            </div>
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

export default ConfiguracoesComunicacaoPage;
