import React, { useEffect, useState } from "react";
import { CheckCircle2, Car } from "lucide-react";
import { Input } from "../../../../components/ui/input";
import { whiteLabelService, WhiteLabelConfig } from "../../../../services/plataforma-integracoes-mock.service";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ImageUploadArea, ConfirmarSenhaModal } from "../../components/shared";

const WhiteLabel: React.FC = () => {
  const [config, setConfig] = useState<WhiteLabelConfig | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  useEffect(() => { whiteLabelService.get().then(setConfig); }, []);

  const salvar = async () => {
    if (!config) return;
    const novo = await whiteLabelService.update(config);
    setConfig(novo);
    setSalvo(true);
    setTimeout(() => setSalvo(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="White Label" />
        <PlataformaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader title="White Label" subtitle="Configuração visual da marca da plataforma." />
      <PlataformaTopNav />

      <div className="grid gap-4 xl:grid-cols-3">
        <div className="space-y-4 xl:col-span-2">
          <SectionCard title="Identidade Visual">
            <div className="grid gap-4 sm:grid-cols-3">
              <ImageUploadArea label="Logo Principal" value={config.logoPrincipalUrl} onChange={(v) => setConfig({ ...config, logoPrincipalUrl: v })} onClear={() => setConfig({ ...config, logoPrincipalUrl: null })} />
              <ImageUploadArea label="Logo Secundária" value={config.logoSecundariaUrl} onChange={(v) => setConfig({ ...config, logoSecundariaUrl: v })} onClear={() => setConfig({ ...config, logoSecundariaUrl: null })} />
              <ImageUploadArea label="Favicon" value={config.faviconUrl} onChange={(v) => setConfig({ ...config, faviconUrl: v })} onClear={() => setConfig({ ...config, faviconUrl: null })} aspecto="aspect-square" />
            </div>
          </SectionCard>

          <SectionCard title="Nomenclatura">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Input label="Nome Comercial" value={config.nomeComercial} onChange={(e) => setConfig({ ...config, nomeComercial: e.target.value })} />
              <Input label="Nome do Aplicativo" value={config.nomeAplicativo} onChange={(e) => setConfig({ ...config, nomeAplicativo: e.target.value })} />
            </div>
          </SectionCard>

          <SectionCard title="Cores da Marca">
            <div className="grid gap-3.5 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Cor Primária</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={config.corPrimaria} onChange={(e) => setConfig({ ...config, corPrimaria: e.target.value })} className="h-9 w-12 rounded-lg border border-neutral-700 bg-neutral-800" />
                  <Input value={config.corPrimaria} onChange={(e) => setConfig({ ...config, corPrimaria: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-sm font-medium text-neutral-400">Cor Secundária</label>
                <div className="flex items-center gap-2">
                  <input type="color" value={config.corSecundaria} onChange={(e) => setConfig({ ...config, corSecundaria: e.target.value })} className="h-9 w-12 rounded-lg border border-neutral-700 bg-neutral-800" />
                  <Input value={config.corSecundaria} onChange={(e) => setConfig({ ...config, corSecundaria: e.target.value })} />
                </div>
              </div>
            </div>
          </SectionCard>

          <div className="flex items-center gap-3">
            <button onClick={() => setConfirmando(true)} className="rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF]">Salvar White Label</button>
            {salvo && <span className="flex items-center gap-1.5 text-sm text-emerald-400"><CheckCircle2 size={16} /> Salvo com sucesso.</span>}
          </div>
        </div>

        <div className="xl:col-span-1">
          <SectionCard title="Preview" description="Visualização em tempo real.">
            <div className="overflow-hidden rounded-2xl border border-neutral-800" style={{ backgroundColor: config.corSecundaria }}>
              <div className="flex items-center gap-2.5 p-4" style={{ backgroundColor: config.corPrimaria }}>
                {config.logoPrincipalUrl ? <img src={config.logoPrincipalUrl} alt="" className="h-8 w-8 rounded-lg object-contain" /> : <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white/20"><Car size={16} className="text-white" /></div>}
                <span className="font-bold text-white">{config.nomeAplicativo || "Nome do Aplicativo"}</span>
              </div>
              <div className="space-y-2 p-4">
                <p className="text-sm font-semibold text-white">{config.nomeComercial || "Nome Comercial"}</p>
                <div className="h-2 w-2/3 rounded-full bg-white/20" />
                <div className="h-2 w-1/2 rounded-full bg-white/10" />
                <button className="mt-2 w-full rounded-lg py-2 text-xs font-semibold text-white" style={{ backgroundColor: config.corPrimaria }}>Botão de Exemplo</button>
              </div>
            </div>
          </SectionCard>
        </div>
      </div>

      {confirmando && (
        <ConfirmarSenhaModal
          modulo="White Label"
          acao="Atualizou a identidade visual (White Label) da plataforma"
          onCancel={() => setConfirmando(false)}
          onConfirmed={() => { setConfirmando(false); void salvar(); }}
        />
      )}
    </div>
  );
};

export default WhiteLabel;
