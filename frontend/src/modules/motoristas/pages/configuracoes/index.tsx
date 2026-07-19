import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesMotoristasService, ConfiguracoesModulo } from "../../../../services/motoristas-mock.service";
import { MotoristasPageHeader, MotoristasTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesMotoristas: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesModulo | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesMotoristasService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesModulo>(key: K, value: ConfiguracoesModulo[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesMotoristasService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <MotoristasPageHeader title="Configurações" subtitle="Configurações gerais do módulo de motoristas." back />
      <MotoristasTopNav />

      <div className="grid gap-4 xl:grid-cols-2">
        {/* CARD 01 — CADASTRO */}
        <SectionCard title="Cadastro">
          <div className="space-y-2">
            <CheckRow label="Permitir Auto Cadastro" checked={config.permitirAutoCadastro} onChange={(v) => update("permitirAutoCadastro", v)} />
            <CheckRow label="Permitir Cadastro Manual" checked={config.permitirCadastroManual} onChange={(v) => update("permitirCadastroManual", v)} />
            <CheckRow label="Exigir Aprovação Manual" checked={config.exigirAprovacaoManual} onChange={(v) => update("exigirAprovacaoManual", v)} />
          </div>
        </SectionCard>

        {/* CARD 02 — DOCUMENTOS */}
        <SectionCard title="Documentos">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Dias para Aviso de Vencimento</label>
              <div className="flex gap-2">
                {([30, 60, 90] as const).map((d) => (
                  <button key={d} type="button" onClick={() => update("diasAvisoVencimento", d)} className={`flex-1 rounded-lg border px-3 py-2 text-sm font-semibold transition ${config.diasAvisoVencimento === d ? "border-blue-500 bg-blue-500/10 text-white" : "border-neutral-700 bg-neutral-950 text-neutral-300"}`}>
                    {d} dias
                  </button>
                ))}
              </div>
            </div>
            <CheckRow label="Bloquear Documento Vencido" checked={config.bloquearDocumentoVencido} onChange={(v) => update("bloquearDocumentoVencido", v)} />
            <CheckRow label="Enviar Notificação Automática" checked={config.enviarNotificacaoAutomatica} onChange={(v) => update("enviarNotificacaoAutomatica", v)} />
          </div>
        </SectionCard>

        {/* CARD 03 — AVALIAÇÕES */}
        <SectionCard title="Avaliações">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col space-y-1.5">
                <label className="min-h-[2rem] text-xs uppercase leading-tight tracking-[0.15em] text-neutral-400">Nota Mínima Permitida</label>
                <input type="number" min={0} max={5} step={0.1} value={config.notaMinimaPermitida} onChange={(e) => update("notaMinimaPermitida", Number(e.target.value))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
              </div>
              <div className="flex flex-col space-y-1.5">
                <label className="min-h-[2rem] text-xs uppercase leading-tight tracking-[0.15em] text-neutral-400">Qtd. Mínima de Avaliações</label>
                <input type="number" min={0} value={config.quantidadeMinimaAvaliacoes} onChange={(e) => update("quantidadeMinimaAvaliacoes", Number(e.target.value))} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
              </div>
            </div>
            <CheckRow label="Bloqueio Automático por Nota Baixa" checked={config.bloqueioAutomaticoNotaBaixa} onChange={(v) => update("bloqueioAutomaticoNotaBaixa", v)} />
          </div>
        </SectionCard>

        {/* CARD 04 — SEGURANÇA */}
        <SectionCard title="Segurança">
          <div className="space-y-2">
            <CheckRow label="Exigir MFA" checked={config.exigirMfa} onChange={(v) => update("exigirMfa", v)} />
            <CheckRow label="Exigir Troca de Senha" checked={config.exigirTrocaSenha} onChange={(v) => update("exigirTrocaSenha", v)} />
            <CheckRow label="Bloquear Tentativas Excessivas" checked={config.bloquearTentativasExcessivas} onChange={(v) => update("bloquearTentativasExcessivas", v)} />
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

export default ConfiguracoesMotoristas;
