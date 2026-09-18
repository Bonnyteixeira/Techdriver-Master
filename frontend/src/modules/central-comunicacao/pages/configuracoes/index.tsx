import React, { useEffect, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Switch } from "../../../../components/ui/switch";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesComunicacaoService, ConfiguracoesComunicacao } from "../../../../services/central-comunicacao.service";
import { CentralComunicacaoPageHeader, CentralComunicacaoTopNav, SectionCard } from "../../components/shared";
import GlobalHelp from "../../../../components/help/GlobalHelp";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";

const CheckRow: React.FC<{ label: string; checked: boolean; onChange: (v: boolean) => void; helpKey?: string }> = ({ label, checked, onChange, helpKey }) => (
  <label className="flex items-center justify-between gap-3 rounded-lg border border-neutral-700 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
    <span className="flex items-center gap-1.5">
      {label}
      {helpKey && <GlobalHelp helpKey={helpKey} />}
    </span>
    <Switch checked={checked} onCheckedChange={onChange} />
  </label>
);

// Auditoria Central de Comunicação (2026-09) — achado ALTO: os 10 campos
// viviam em localStorage, por navegador. Agora tenant-scoped de verdade via
// GET/PATCH /messaging/configuracao (mesmo padrão de RedeVisaoBar já usado em
// Central de Atendimento — Matriz precisa escolher uma franquia antes de ver/
// editar a config; franquia sempre opera no próprio tenant, travado no JWT).
const ConfiguracoesComunicacaoPage: React.FC = () => {
  const rede = useRedeVisao();
  const [config, setConfig] = useState<ConfiguracoesComunicacao | null>(null);
  const [loading, setLoading] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setErro(null);
    configuracoesComunicacaoService.get(rede.tenantId)
      .then(setConfig)
      .catch((err) => setErro((err as { response?: { data?: { message?: string } } })?.response?.data?.message || "Não foi possível carregar as configurações."))
      .finally(() => setLoading(false));
  }, [rede.tenantId]);

  const update = <K extends keyof ConfiguracoesComunicacao>(key: K, value: ConfiguracoesComunicacao[K]) => {
    setConfig((c) => (c ? { ...c, [key]: value } : c));
  };

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    setErro(null);
    try {
      const atualizado = await configuracoesComunicacaoService.update(config, rede.tenantId);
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
      <CentralComunicacaoPageHeader title="Configurações" subtitle="Regras gerais da Central de Comunicação para esta franquia." />
      <CentralComunicacaoTopNav />
      <RedeVisaoBar />

      {erro && <p className="rounded-lg border border-red-800/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">{erro}</p>}

      {loading || !config ? (
        <p className="py-10 text-center text-sm text-neutral-500">Carregando configurações...</p>
      ) : (
        <>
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
                  <p className="text-[10px] text-neutral-600">Passado esse prazo, o ANEXO de imagens/arquivos/áudios é arquivado (removido do armazenamento) automaticamente todo dia às 03h — a mensagem e seu texto continuam no Histórico para sempre, só o arquivo pesado é liberado.</p>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite de Arquivos por Conversa</label>
                  <NumberInput decimal={false} value={config.limiteArquivosPorConversa} onChange={(n) => update("limiteArquivosPorConversa", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Limite de Upload (MB)</label>
                  <NumberInput decimal={false} value={config.limiteUploadMb} onChange={(n) => update("limiteUploadMb", n)} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-center text-sm text-white outline-none focus:border-blue-500" />
                  <p className="text-[10px] text-neutral-600">O envio de arquivos usa armazenamento embutido na própria mensagem — o servidor recusa qualquer anexo acima deste limite, em imagens/arquivos/áudios.</p>
                </div>
              </div>
            </SectionCard>
          </div>

          <div className="flex items-center gap-3">
            <button onClick={() => void salvar()} disabled={salvando} className="rounded-lg bg-[#0055FF] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1A6BFF] transition disabled:opacity-50">
              {salvando ? "Salvando..." : "Salvar Configurações"}
            </button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={15} /> Salvo com sucesso!</span>}
          </div>
        </>
      )}
    </div>
  );
};

export default ConfiguracoesComunicacaoPage;
