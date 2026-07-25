import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesPagamentosService, ConfiguracoesPagamentos, detalheGateway } from "../../../../services/pagamentos-mock.service";
import { franquias } from "../../../franquias/data";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { fmtDateTime } from "../../../../lib/utils";
import { PagamentosPageHeader, PagamentosTopNav, SectionCard } from "../../components/shared";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void }> = ({ label, checked, onChange }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

function ambienteDaChave(chave: string): "Produção" | "Sandbox" {
  return /live|prod/i.test(chave) ? "Produção" : "Sandbox";
}

const ConfiguracoesPagamentosPage: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracoesPagamentos | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => {
    configuracoesPagamentosService.get().then(setConfig).finally(() => setLoading(false));
  }, []);

  const gateways = useMemo(
    () => franquias.filter((f) => !rede.tenantId || f.tenantId === rede.tenantId),
    [rede.tenantId]
  );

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

      <SectionCard title="Gateways" description="Gateways cadastrados no Wizard de Integrações de cada franquia." helpKey="pagamentos.gateway">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-neutral-800 text-xs uppercase tracking-[0.15em] text-neutral-400">
              <tr>
                <th className="px-3 py-2">Nome</th>
                <th className="px-3 py-2">Franquia</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2">Ambiente</th>
                <th className="px-3 py-2">Webhook</th>
                <th className="px-3 py-2">Última Conexão</th>
              </tr>
            </thead>
            <tbody>
              {gateways.length === 0 ? (
                <tr><td colSpan={6} className="px-3 py-6 text-center text-neutral-500">Nenhum gateway configurado no escopo selecionado.</td></tr>
              ) : gateways.map((f) => {
                const overlay = detalheGateway(f.integracoes.gateway, f.tenantId);
                return (
                  <tr key={f.id} className="border-b border-neutral-800/60">
                    <td className="px-3 py-2.5 text-white">{f.integracoes.gateway || "—"}</td>
                    <td className="px-3 py-2.5 text-neutral-400">{f.nome}</td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${f.status === "Ativa" ? "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" : "text-neutral-400 bg-neutral-800 border-neutral-700"}`}>{f.status}</span>
                    </td>
                    <td className="px-3 py-2.5 text-neutral-300">{ambienteDaChave(f.integracoes.gatewayKey)}</td>
                    <td className="px-3 py-2.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${overlay.webhookAtivo ? "text-emerald-300 bg-emerald-500/10 border-emerald-800/40" : "text-red-300 bg-red-500/10 border-red-800/40"}`}>{overlay.webhookAtivo ? "Ativo" : "Inativo"}</span>
                    </td>
                    <td className="px-3 py-2.5 text-neutral-400">{fmtDateTime(overlay.ultimaConexao)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <SectionCard title="Processamento">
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

        <SectionCard title="Segurança">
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
