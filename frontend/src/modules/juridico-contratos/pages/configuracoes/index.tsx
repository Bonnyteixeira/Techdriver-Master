import React, { useState } from "react";
import { Save } from "lucide-react";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesJuridicoService, ConfiguracoesJuridico } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import AvisoFranquiaObrigatoria from "../../../../components/AvisoFranquiaObrigatoria";
import { useTenantObrigatorio } from "../../../../hooks/useTenantObrigatorio";
import { useRedeVisao } from "../../../../contexts/RedeVisaoContext";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard } from "../../components/shared";
import { useCarregamento } from "../../../../hooks/useCarregamento";

// Auditoria Enterprise Gold Definitiva (Jurídico & Contratos) — achado real:
// esta tela era 100% localStorage (sem tenant, sem RBAC, sem persistência
// corporativa) e nada nunca lia de volta o que era salvo aqui. Agora real:
// por tenant, via backend/src/juridico-documentos (GET/PATCH
// /juridico-configuracoes), e a janela de alerta configurada aqui passa a
// valer de verdade em calcularStatusVencimento() em todas as outras telas
// (ver useJanelaVencimentoDias em components/shared.tsx). Tamanho máximo de
// upload nunca pode passar do teto real do validador de segurança (10MB,
// PDF/JPG/PNG) — a configuração só restringe, nunca amplia.
const UPLOAD_TAMANHO_MAXIMO_ABSOLUTO = 10;

const ALERTAS: { key: keyof ConfiguracoesJuridico; label: string }[] = [
  { key: "alerta90Dias", label: "Alertar 90 dias antes do vencimento" },
  { key: "alerta60Dias", label: "Alertar 60 dias antes do vencimento" },
  { key: "alerta30Dias", label: "Alertar 30 dias antes do vencimento" },
  { key: "alerta15Dias", label: "Alertar 15 dias antes do vencimento" },
  { key: "alerta7Dias", label: "Alertar 7 dias antes do vencimento" },
];

const Configuracoes: React.FC = () => {
  const rede = useRedeVisao();
  const { precisaFranquia } = useTenantObrigatorio();
  const [config, setConfig] = useState<ConfiguracoesJuridico | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useCarregamento(() => {
    setConfig(null);
    if (!rede.tenantId) return;
    return configuracoesJuridicoService.get(rede.tenantId).then(setConfig);
  }, [rede.tenantId]);

  const salvar = async () => {
    if (!config || !rede.tenantId) return;
    setSalvando(true);
    const atualizado = await configuracoesJuridicoService.update(rede.tenantId, config);
    setConfig(atualizado);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Configurações"
        subtitle="Parâmetros de alertas de vencimento e políticas de upload de documentos — por franquia."
        actions={
          <button onClick={() => void salvar()} disabled={salvando || !config} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Save size={15} /> {salvando ? "Salvando..." : salvo ? "Salvo!" : "Salvar Alterações"}
          </button>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      {precisaFranquia && <AvisoFranquiaObrigatoria />}
      {!precisaFranquia && !config && <p className="py-8 text-center text-sm text-neutral-500">Carregando...</p>}

      {config && (
        <>
          <SectionCard title="Alertas de Vencimento" description="Defina quais janelas de aviso ficam ativas para contratos, licenças e autorizações — vale para toda a franquia, em todas as telas do módulo.">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {ALERTAS.map(({ key, label }) => (
                <label key={key} className="flex items-center gap-2.5 rounded-lg border border-neutral-800 bg-neutral-950 px-3.5 py-2.5 text-sm text-neutral-300">
                  <input type="checkbox" checked={config[key] as boolean} onChange={(e) => setConfig({ ...config, [key]: e.target.checked })} className="h-4 w-4 accent-[#0055FF]" />
                  {label}
                </label>
              ))}
            </div>
          </SectionCard>

          <SectionCard title="Upload de Documentos" description="Regras aplicadas a todos os uploads do módulo Jurídico & Contratos.">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tamanho Máximo (MB)</label>
                <NumberInput
                  decimal={false} value={config.uploadTamanhoMaximoMb}
                  onChange={(n) => setConfig({ ...config, uploadTamanhoMaximoMb: Math.min(n, UPLOAD_TAMANHO_MAXIMO_ABSOLUTO) })}
                  className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500"
                />
                <p className="text-xs text-neutral-500">Máximo absoluto do sistema: {UPLOAD_TAMANHO_MAXIMO_ABSOLUTO}MB — esta configuração só pode restringir, nunca ampliar.</p>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Retenção de Arquivos (dias)</label>
                <NumberInput decimal={false} value={config.retencaoArquivosDias} onChange={(n) => setConfig({ ...config, retencaoArquivosDias: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                <p className="text-xs text-neutral-500">Após esse prazo, o arquivo anexado é arquivado automaticamente (o registro e seu histórico continuam existindo).</p>
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipos de Arquivo Permitidos (informativo)</label>
                <input value={config.uploadTiposPermitidos} onChange={(e) => setConfig({ ...config, uploadTiposPermitidos: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
                <p className="text-xs text-neutral-500">O sistema sempre valida o CONTEÚDO real do arquivo (assinatura binária) — apenas PDF, JPG e PNG são aceitos, independente do que for digitado aqui.</p>
              </div>
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
};

export default Configuracoes;
