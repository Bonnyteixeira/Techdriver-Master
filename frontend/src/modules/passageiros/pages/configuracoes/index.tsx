import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesPassageirosService, ConfiguracoesModuloPassageiros } from "../../../../services/passageiros-mock.service";
import { PassageirosPageHeader, PassageirosTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesPassageiros: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesModuloPassageiros | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesPassageirosService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesModuloPassageiros>(key: K, value: ConfiguracoesModuloPassageiros[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesPassageirosService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <PassageirosPageHeader title="Configurações" subtitle="Configurações gerais do módulo de passageiros." back />
      <PassageirosTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Cadastro">
          <div className="space-y-2">
            <CheckRow label="Permitir Auto Cadastro" checked={config.permitirAutoCadastro} onChange={(v) => update("permitirAutoCadastro", v)} />
            <CheckRow label="Permitir Cadastro Manual" checked={config.permitirCadastroManual} onChange={(v) => update("permitirCadastroManual", v)} />
            <CheckRow label="Exigir Aprovação Manual" checked={config.exigirAprovacaoManual} onChange={(v) => update("exigirAprovacaoManual", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Segurança">
          <div className="space-y-2">
            <CheckRow label="Exigir MFA" checked={config.exigirMfa} onChange={(v) => update("exigirMfa", v)} />
            <CheckRow label="Exigir Validação de Telefone" checked={config.exigirValidacaoTelefone} onChange={(v) => update("exigirValidacaoTelefone", v)} />
            <CheckRow label="Exigir Validação de E-mail" checked={config.exigirValidacaoEmail} onChange={(v) => update("exigirValidacaoEmail", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Bloqueios">
          <div className="space-y-2">
            <CheckRow label="Permitir Bloqueio Manual" checked={config.permitirBloqueioManual} onChange={(v) => update("permitirBloqueioManual", v)} />
            <CheckRow label="Permitir Suspensão Temporária" checked={config.permitirSuspensaoTemporaria} onChange={(v) => update("permitirSuspensaoTemporaria", v)} />
            <CheckRow label="Enviar Notificações Automáticas" checked={config.enviarNotificacoesAutomaticas} onChange={(v) => update("enviarNotificacoesAutomaticas", v)} />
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

export default ConfiguracoesPassageiros;
