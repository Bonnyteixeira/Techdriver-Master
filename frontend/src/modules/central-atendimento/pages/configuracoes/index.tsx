import React, { useEffect, useState } from "react";
import { CheckCircle2, SlidersHorizontal } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesAtendimentoService, ConfiguracaoAtendimento } from "../../../../services/central-atendimento.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, hint, checked, onChange }) => (
  <label className="flex items-start justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>
      {label}
      {hint && <span className="mt-0.5 block text-[11px] text-neutral-500">{hint}</span>}
    </span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

// Só campos com EFEITO real (auditoria A-A4 removeu os decorativos:
// despachoAutomatico e tempoMaximoAceitacao pertencem à Central de Despacho).
const CAMPOS: (keyof ConfiguracaoAtendimento)[] = [
  "permitirTelefone", "permitirWhatsapp", "permitirAgendamento",
  "cadastroAutomaticoCliente", "historicoEnderecos", "enderecosFavoritos",
];

const ConfiguracoesAtendimentoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracaoAtendimento | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(null);
    configuracoesAtendimentoService.get(rede.tenantId)
      .then(setConfig)
      .catch((err) => setErro((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Não foi possível carregar as configurações."))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const update = <K extends keyof ConfiguracaoAtendimento>(key: K, value: ConfiguracaoAtendimento[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    setErro(null);
    try {
      const payload: Partial<ConfiguracaoAtendimento> & { tenantId?: string } = { tenantId: rede.tenantId };
      for (const campo of CAMPOS) (payload as Record<string, unknown>)[campo] = config[campo];
      const atualizado = await configuracoesAtendimentoService.update(payload);
      setConfig(atualizado);
      setSalvo(true);
      setTimeout(() => setSalvo(false), 2000);
    } catch (err) {
      setErro((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralAtendimentoPageHeader icon={<SlidersHorizontal size={20} />} title="Configurações" subtitle="Regras da Central de Atendimento para esta franquia." />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />

      {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}

      {loading || !config ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando configurações...</p>
      ) : (
        <>
          <div className="grid gap-4 xl:grid-cols-2">
            <SectionCard title="Canais de Atendimento" accent>
              <div className="space-y-2">
                <CheckRow label="Permitir atendimento por Telefone" checked={config.permitirTelefone} onChange={(v) => update("permitirTelefone", v)} />
                <CheckRow label="Permitir atendimento por WhatsApp" checked={config.permitirWhatsapp} onChange={(v) => update("permitirWhatsapp", v)} />
                <CheckRow label="Permitir corridas agendadas" checked={config.permitirAgendamento} onChange={(v) => update("permitirAgendamento", v)} />
              </div>
            </SectionCard>

            <SectionCard title="Clientes" accent>
              <div className="space-y-2">
                <CheckRow
                  label="Cadastro automático de cliente frequente"
                  hint="Ao concluir uma solicitação, cria o cliente frequente se ainda não existir."
                  checked={config.cadastroAutomaticoCliente}
                  onChange={(v) => update("cadastroAutomaticoCliente", v)}
                />
                <CheckRow
                  label="Histórico de endereços"
                  hint="Exibe a última corrida do passageiro no card de dados."
                  checked={config.historicoEnderecos}
                  onChange={(v) => update("historicoEnderecos", v)}
                />
                <CheckRow
                  label="Endereços favoritos"
                  hint="Exibe os endereços do cliente frequente no card de dados."
                  checked={config.enderecosFavoritos}
                  onChange={(v) => update("enderecosFavoritos", v)}
                />
              </div>
            </SectionCard>
          </div>

          <p className="text-[11px] text-neutral-500">
            Regras de despacho (automático/manual, tempo de aceitação) e de tarifa são configuradas na Central de Despacho e nas Tarifas — a Central de Atendimento apenas consome esses motores.
          </p>

          <div className="flex items-center gap-3">
            <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
              {salvando ? "Salvando..." : "Salvar Configurações"}
            </button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
          </div>
        </>
      )}
    </div>
  );
};

export default ConfiguracoesAtendimentoPage;
