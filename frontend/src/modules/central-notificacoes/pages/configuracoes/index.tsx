import React, { useEffect, useState } from "react";
import { CheckCircle2, PlugZap } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../../../components/ui/select";
import { fmtDateTime } from "../../../../lib/utils";
import { configuracoesNotificacoesService, ConfiguracoesNotificacoes, ProviderNotificacao } from "../../../../services/central-notificacoes-mock.service";
import { CentralNotifPageHeader, CentralNotifTopNav, SectionCard, StatTile } from "../../components/shared";

const STATUS_CFG: Record<ConfiguracoesNotificacoes["status"], { label: string; cls: string }> = {
  CONECTADA: { label: "Conectada", cls: "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" },
  NAO_TESTADA: { label: "Não testada", cls: "text-neutral-400 bg-neutral-800 border-neutral-700" },
  ERRO: { label: "Erro na conexão", cls: "text-red-300 bg-red-500/10 border-red-800/40" },
};

const Configuracoes: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesNotificacoes | null>(null);
  const [testando, setTestando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesNotificacoesService.get().then(setConfig); }, []);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    const novo = await configuracoesNotificacoesService.update({ provider: config.provider, apiKey: config.apiKey });
    setConfig(novo);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  const testar = async () => {
    if (!config) return;
    setTestando(true);
    const novo = await configuracoesNotificacoesService.testarIntegracao();
    setConfig(novo);
    setTestando(false);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <CentralNotifPageHeader title="Configurações" />
        <CentralNotifTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  const statusCfg = STATUS_CFG[config.status];

  return (
    <div className="space-y-4 p-6 text-white">
      <CentralNotifPageHeader title="Configurações" subtitle="Integração com o provedor de Push Notifications." helpKey="central_notificacoes.push" />
      <CentralNotifTopNav />

      <SectionCard title="Integrações" description="Firebase Cloud Messaging (FCM) ou OneSignal.">
        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-neutral-400">Provider</label>
            <Select value={config.provider} onValueChange={(v) => setConfig({ ...config, provider: v as ProviderNotificacao })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="FCM">Firebase Cloud Messaging (FCM)</SelectItem>
                <SelectItem value="ONESIGNAL">OneSignal</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <Input label="API Key" type="password" value={config.apiKey} onChange={(e) => setConfig({ ...config, apiKey: e.target.value })} placeholder="Cole a chave do provedor" />
        </div>

        <div className="mt-3.5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile icon={<PlugZap size={18} />} label="Status" value={statusCfg.label} accent={config.status === "CONECTADA" ? "text-emerald-400" : config.status === "ERRO" ? "text-red-400" : "text-neutral-400"} />
          <StatTile icon={<CheckCircle2 size={18} />} label="Último Teste" value={config.ultimoTeste ? fmtDateTime(config.ultimoTeste) : "—"} accent="text-amber-400" />
          <StatTile icon={<CheckCircle2 size={18} />} label="Última Sincronização" value={config.ultimaSincronizacao ? fmtDateTime(config.ultimaSincronizacao) : "—"} accent="text-[#3C82FF]" />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">{salvando ? "Salvando..." : "Salvar Configuração"}</button>
          <button onClick={() => void testar()} disabled={testando || !config.apiKey} className="rounded-lg border border-neutral-700 bg-neutral-900 px-4 py-2 text-sm font-semibold text-neutral-200 transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50">{testando ? "Testando..." : "Testar Integração"}</button>
          {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Configuração salva.</span>}
        </div>
      </SectionCard>
    </div>
  );
};

export default Configuracoes;
