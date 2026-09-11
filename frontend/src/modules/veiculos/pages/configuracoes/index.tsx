import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesVeiculosService, ConfiguracoesModuloVeiculos } from "../../../../services/veiculos-mock.service";
import { VeiculosPageHeader, VeiculosTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesVeiculos: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesModuloVeiculos | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesVeiculosService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesModuloVeiculos>(key: K, value: ConfiguracoesModuloVeiculos[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesVeiculosService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <VeiculosPageHeader title="Configurações" subtitle="Configurações gerais do módulo de veículos." back />
      <VeiculosTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <SectionCard title="Cadastro" accent>
          <div className="space-y-2">
            <CheckRow label="Permitir Cadastro pelo Aplicativo" checked={config.permitirCadastroAplicativo} onChange={(v) => update("permitirCadastroAplicativo", v)} />
            <CheckRow label="Permitir Cadastro Manual" checked={config.permitirCadastroManual} onChange={(v) => update("permitirCadastroManual", v)} />
            <CheckRow label="Exigir Aprovação" checked={config.exigirAprovacao} onChange={(v) => update("exigirAprovacao", v)} />
          </div>
        </SectionCard>

        <SectionCard title="Documentação" helpKey="veiculos.documentacao" accent>
          <div className="space-y-3">
            <CheckRow label="Controlar Vencimento" checked={config.controlarVencimento} onChange={(v) => update("controlarVencimento", v)} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Avisar com Antecedência</label>
              <div className="flex gap-2">
                {([30, 60, 90] as const).map((d) => {
                  const on = config.avisarDias === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => update("avisarDias", d)}
                      className="flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition-all duration-200"
                      style={
                        on
                          ? { borderColor: "#0047DD", background: "linear-gradient(180deg, #1163ff22, #0044dd15)", color: "#fff", boxShadow: "0 0 14px #3C82FF44, inset 0 0 0 1px #3C82FF55" }
                          : { borderColor: "#404040", background: "#0a0a0a", color: "#a3a3a3" }
                      }
                    >
                      {d} dias
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Bloqueios" accent>
          <div className="space-y-2">
            <CheckRow label="Bloquear Documento Vencido" checked={config.bloquearDocumentoVencido} onChange={(v) => update("bloquearDocumentoVencido", v)} />
            <CheckRow label="Bloquear Veículo Reprovado" checked={config.bloquearVeiculoReprovado} onChange={(v) => update("bloquearVeiculoReprovado", v)} />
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

export default ConfiguracoesVeiculos;
