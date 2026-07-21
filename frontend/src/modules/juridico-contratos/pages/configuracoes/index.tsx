import React, { useEffect, useState } from "react";
import { Save } from "lucide-react";
import NumberInput from "../../../../components/ui/number-input";
import { configuracoesJuridicoService, ConfiguracoesJuridico } from "../../../../services/juridico-mock.service";
import RedeVisaoBar from "../../../../components/RedeVisaoBar";
import { JuridicoPageHeader, JuridicoTopNav, SectionCard } from "../../components/shared";

const ALERTAS: { key: keyof ConfiguracoesJuridico; label: string }[] = [
  { key: "alerta90Dias", label: "Alertar 90 dias antes do vencimento" },
  { key: "alerta60Dias", label: "Alertar 60 dias antes do vencimento" },
  { key: "alerta30Dias", label: "Alertar 30 dias antes do vencimento" },
  { key: "alerta15Dias", label: "Alertar 15 dias antes do vencimento" },
  { key: "alerta7Dias", label: "Alertar 7 dias antes do vencimento" },
];

const Configuracoes: React.FC = () => {
  const [config, setConfig] = useState<ConfiguracoesJuridico | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { configuracoesJuridicoService.get().then(setConfig); }, []);

  const salvar = async () => {
    if (!config) return;
    setSalvando(true);
    const atualizado = await configuracoesJuridicoService.update(config);
    setConfig(atualizado);
    setSalvando(false);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) return <div className="p-6 text-neutral-400">Carregando...</div>;

  return (
    <div className="space-y-4 p-6 text-white">
      <JuridicoPageHeader
        title="Configurações"
        subtitle="Parâmetros de alertas de vencimento e políticas de upload de documentos."
        actions={
          <button onClick={() => void salvar()} disabled={salvando} className="inline-flex items-center gap-2 rounded-xl bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Save size={15} /> {salvando ? "Salvando..." : salvo ? "Salvo!" : "Salvar Alterações"}
          </button>
        }
      />
      <JuridicoTopNav />
      <RedeVisaoBar />

      <SectionCard title="Alertas de Vencimento" description="Defina quais janelas de aviso ficam ativas para contratos, licenças e autorizações.">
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
            <NumberInput decimal={false} value={config.uploadTamanhoMaximoMB} onChange={(n) => setConfig({ ...config, uploadTamanhoMaximoMB: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Retenção de Arquivos (dias)</label>
            <NumberInput decimal={false} value={config.retencaoArquivosDias} onChange={(n) => setConfig({ ...config, retencaoArquivosDias: n })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs uppercase tracking-[0.15em] text-neutral-400">Tipos de Arquivo Permitidos</label>
            <input value={config.uploadTiposPermitidos} onChange={(e) => setConfig({ ...config, uploadTiposPermitidos: e.target.value })} className="w-full rounded-lg border border-neutral-700 bg-neutral-800 px-3.5 py-2.5 text-sm text-white outline-none focus:border-blue-500" />
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

export default Configuracoes;
