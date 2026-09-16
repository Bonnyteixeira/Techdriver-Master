import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesPagamentosService, ConfiguracoesPagamentos, ultimaConexaoGateway } from "../../../../services/pagamentos-mock.service";
import { fmtDateTime } from "../../../../lib/utils";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

const ConfiguracoesPagamentosPage: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesPagamentos | null>(null);
  const [ultimaConexao, setUltimaConexao] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    Promise.all([configuracoesPagamentosService.get(), ultimaConexaoGateway()])
      .then(([c, u]) => { setConfig(c); setUltimaConexao(u); })
      .finally(() => setLoading(false));
  }, []);

  const update = <K extends keyof ConfiguracoesPagamentos>(key: K, value: ConfiguracoesPagamentos[K]) => {
    if (!config) return;
    setConfig({ ...config, [key]: value });
  };

  const salvar = async () => {
    if (!config) return;
    const atualizado = await configuracoesPagamentosService.update(config);
    setConfig(atualizado);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2000);
  };

  if (loading || !config) return <div className="p-6 text-white">Carregando configurações...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <PagamentosPageHeader title="Configurações" subtitle="Gateways, regras de processamento e segurança do módulo Pagamentos." />
      <PagamentosTopNav />

      <SectionCard title="Gateway" description="A plataforma processa pagamentos por uma única integração Asaas (não por franquia) — configurada em Plataforma & Integrações › Gateways." helpKey="pagamentos.gateway" accent="#0055FF">
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-neutral-700 bg-neutral-950 px-4 py-3">
          <span className="text-sm font-semibold text-white">Asaas</span>
          <span className="text-xs text-neutral-400">Último webhook recebido: <span className="text-neutral-200">{ultimaConexao ? fmtDateTime(ultimaConexao) : "Nenhum recebido ainda"}</span></span>
        </div>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Processamento" accent="#FBBF24">
          <div className="space-y-3">
            <CheckRow label="Reprocessamento Automático" checked={config.reprocessamentoAutomatico} onChange={(v) => update("reprocessamentoAutomatico", v)} />
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tempo de Expiração PIX (min)</label>
              <NumberInput decimal={false} value={config.tempoExpiracaoPixMinutos} onChange={(n) => update("tempoExpiracaoPixMinutos", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tentativas Automáticas</label>
              <NumberInput decimal={false} value={config.tentativasAutomaticas} onChange={(n) => update("tentativasAutomaticas", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
            </div>
          </div>
        </SectionCard>

        <SectionCard title="Segurança" accent="#C084FC">
          <div className="space-y-2">
            <CheckRow label="Logs Completos" checked={config.logsCompletos} onChange={(v) => update("logsCompletos", v)} />
            <CheckRow label="Validação de Webhook" checked={config.validacaoWebhook} onChange={(v) => update("validacaoWebhook", v)} />
            <CheckRow label="Proteção Contra Duplicidade" checked={config.protecaoDuplicidade} onChange={(v) => update("protecaoDuplicidade", v)} />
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

export default ConfiguracoesPagamentosPage;
