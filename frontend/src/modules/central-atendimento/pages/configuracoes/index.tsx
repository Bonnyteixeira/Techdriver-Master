import React, { useEffect, useState } from "react";
import { CheckCircle2, SlidersHorizontal } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesAtendimentoService, ConfiguracoesAtendimento } from "../../../../services/central-atendimento-mock.service";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesAtendimentoPage: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesAtendimento | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesAtendimentoService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesAtendimento>(key: K, value: ConfiguracoesAtendimento[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesAtendimentoService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader icon={<SlidersHorizontal size={20} />} title="Configurações" subtitle="Regras gerais do módulo Central de Atendimento." />
      <CentralAtendimentoTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Atendimento" accent>
          <div className="space-y-2">
            <CheckRow label="Permitir Atendimento Telefônico" checked={config.permitirTelefone} onChange={(v) => update("permitirTelefone", v)} />
            <CheckRow label="Permitir Atendimento WhatsApp" checked={config.permitirWhatsapp} onChange={(v) => update("permitirWhatsapp", v)} />
            <CheckRow label="Permitir Corridas Agendadas" checked={config.permitirAgendadas} onChange={(v) => update("permitirAgendadas", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Despacho" accent>
          <div className="space-y-3">
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => update("despachoAutomatico", true)}
                className={`flex-1 rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${config.despachoAutomatico ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
              >
                Despacho Automático
              </button>
              <button
                type="button"
                onClick={() => update("despachoAutomatico", false)}
                className={`flex-1 rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${!config.despachoAutomatico ? "border-[#0047DD] bg-[#0055FF] text-white" : "border-neutral-700 bg-neutral-800 text-neutral-300 hover:border-[#0055FF]"}`}
              >
                Despacho Manual
              </button>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo Máximo de Aceitação (min)</label>
              <NumberInput decimal={false} value={config.tempoMaximoAceitacaoMinutos} onChange={(n) => update("tempoMaximoAceitacaoMinutos", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Clientes" accent>
          <div className="space-y-2">
            <CheckRow label="Cadastro Automático" checked={config.cadastroAutomaticoCliente} onChange={(v) => update("cadastroAutomaticoCliente", v)} />
            <CheckRow label="Histórico de Endereços" checked={config.historicoEnderecos} onChange={(v) => update("historicoEnderecos", v)} />
            <CheckRow label="Endereços Favoritos" checked={config.enderecosFavoritos} onChange={(v) => update("enderecosFavoritos", v)} />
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

export default ConfiguracoesAtendimentoPage;
