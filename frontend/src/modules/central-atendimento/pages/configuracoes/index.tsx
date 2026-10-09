import React, { useState } from "react";
import { CheckCircle2, SlidersHorizontal, Phone, MessageCircle, CalendarClock, UserPlus, History, Star, Radio, Users, Info, Save } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import { configuracoesAtendimentoService, ConfiguracaoAtendimento } from "../../../../services/central-atendimento.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { CentralAtendimentoPageHeader, CentralAtendimentoTopNav, SectionCard, StatTile, btnPrimario, DemoBadge, ACCENT, CANAL_COR } from "../../components/shared";
import { DEMO_ATIVO } from "../../components/demo-data";
import { useCarregamento } from "../../../../hooks/useCarregamento";

/** Linha de opção: chip de ícone na cor do grupo; ligada = borda e fundo tingidos. */
const OpcaoRow: React.FC<{ icon: React.ReactNode; cor: string; label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }> = ({ icon, cor, label, hint, checked, onChange }) => (
  <label
    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-sm transition-all duration-200"
    style={checked
      ? { borderColor: `${cor}55`, background: `linear-gradient(90deg, ${cor}14, transparent 70%)`, boxShadow: `inset 0 0 0 1px ${cor}1f` }
      : { borderColor: "#262626", background: "#0a0a0a99" }}
  >
    <span className="flex min-w-0 items-center gap-3">
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-all duration-200"
        style={checked
          ? { backgroundColor: `${cor}1F`, color: cor, boxShadow: `inset 0 0 0 1px ${cor}44, 0 0 14px -4px ${cor}` }
          : { backgroundColor: "#171717", color: "#737373", boxShadow: "inset 0 0 0 1px #262626" }}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className={`block font-medium ${checked ? "text-white" : "text-neutral-400"}`}>{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] leading-snug text-neutral-500">{hint}</span>}
      </span>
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

const CONFIG_DEMO: ConfiguracaoAtendimento = {
  tenantId: "demo", permitirTelefone: true, permitirWhatsapp: true, permitirAgendamento: true,
  cadastroAutomaticoCliente: true, historicoEnderecos: true, enderecosFavoritos: false,
};

const ConfiguracoesAtendimentoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracaoAtendimento | null>(null);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const { loading } = useCarregamento(() => {
    setErro(null);
    if (DEMO_ATIVO) {
      setConfig(CONFIG_DEMO);
      return Promise.resolve();
    }
    return configuracoesAtendimentoService.get(rede.tenantId)
      .then(setConfig)
      .catch((err) => setErro((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Não foi possível carregar as configurações."));
  }, [rede.tenantId]);

  const update = <K extends keyof ConfiguracaoAtendimento>(key: K, value: ConfiguracaoAtendimento[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    if (DEMO_ATIVO) { setErro("Modo demonstração — nenhuma alteração é gravada."); return; }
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

  const canaisAtivos = config ? [config.permitirTelefone, config.permitirWhatsapp].filter(Boolean).length : 0;
  const recursosCliente = config ? [config.cadastroAutomaticoCliente, config.historicoEnderecos, config.enderecosFavoritos].filter(Boolean).length : 0;

  return (
    <div className="space-y-6 p-6 text-white">
      <CentralAtendimentoPageHeader icon={<SlidersHorizontal size={20} />} title="Configurações" subtitle="Regras da Central de Atendimento para esta franquia." />
      <CentralAtendimentoTopNav />
      <RedeVisaoBar />
      {DEMO_ATIVO && <DemoBadge />}

      {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}

      {loading || !config ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando configurações...</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-3">
            <StatTile icon={<Radio size={18} />} label="Canais Ativos" value={`${canaisAtivos} de 2`} sub={canaisAtivos === 0 ? "nenhum canal recebe solicitações" : "telefone / WhatsApp"} accent={canaisAtivos === 0 ? "#EF4444" : ACCENT} />
            <StatTile icon={<CalendarClock size={18} />} label="Agendamento" value={config.permitirAgendamento ? "Ativo" : "Inativo"} sub="corridas para data futura" accent={config.permitirAgendamento ? "#A855F7" : "#737373"} />
            <StatTile icon={<Users size={18} />} label="Recursos de Cliente" value={`${recursosCliente} de 3`} sub="cadastro, histórico, favoritos" accent="#00C896" />
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <SectionCard title="Canais de Atendimento" description="Por onde a Central recebe solicitações de corrida." accent={ACCENT} secondary="#00C896" icon={<Radio size={16} />}>
              <div className="space-y-2.5">
                <OpcaoRow icon={<Phone size={16} />} cor={CANAL_COR.TELEFONE} label="Atendimento por Telefone" hint="Operador registra a solicitação durante a ligação." checked={config.permitirTelefone} onChange={(v) => update("permitirTelefone", v)} />
                <OpcaoRow icon={<MessageCircle size={16} />} cor={CANAL_COR.WHATSAPP} label="Atendimento por WhatsApp" hint="Solicitações recebidas por mensagem." checked={config.permitirWhatsapp} onChange={(v) => update("permitirWhatsapp", v)} />
                <OpcaoRow icon={<CalendarClock size={16} />} cor="#A855F7" label="Corridas agendadas" hint="Permite programar a corrida para uma data e hora futuras." checked={config.permitirAgendamento} onChange={(v) => update("permitirAgendamento", v)} />
              </div>
            </SectionCard>

            <SectionCard title="Clientes" description="Como a Central reconhece e agiliza clientes recorrentes." accent="#00C896" secondary="#F59E0B" icon={<Users size={16} />}>
              <div className="space-y-2.5">
                <OpcaoRow icon={<UserPlus size={16} />} cor="#00C896" label="Cadastro automático de cliente frequente" hint="Ao concluir uma solicitação, cria o cliente frequente se ainda não existir." checked={config.cadastroAutomaticoCliente} onChange={(v) => update("cadastroAutomaticoCliente", v)} />
                <OpcaoRow icon={<History size={16} />} cor="#38BDF8" label="Histórico de endereços" hint="Exibe a última corrida do passageiro no card de dados." checked={config.historicoEnderecos} onChange={(v) => update("historicoEnderecos", v)} />
                <OpcaoRow icon={<Star size={16} />} cor="#F59E0B" label="Endereços favoritos" hint="Exibe os endereços do cliente frequente no card de dados." checked={config.enderecosFavoritos} onChange={(v) => update("enderecosFavoritos", v)} />
              </div>
            </SectionCard>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900/60 px-4 py-3 text-xs text-neutral-400">
            <Info size={15} className="mt-px shrink-0 text-[#3C82FF]" />
            <span>Regras de despacho (automático/manual, tempo de aceitação) e de tarifa são configuradas na Central de Despacho e nas Tarifas — a Central de Atendimento apenas consome esses motores.</span>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={() => void salvar()} disabled={salvando} className={btnPrimario}>
              <Save size={15} /> {salvando ? "Salvando..." : "Salvar Configurações"}
            </button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
          </div>
        </>
      )}
    </div>
  );
};

export default ConfiguracoesAtendimentoPage;
