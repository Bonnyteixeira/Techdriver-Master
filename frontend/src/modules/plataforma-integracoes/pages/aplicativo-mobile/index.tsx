import React, { useEffect, useState } from "react";
import { CheckCircle2, Rocket } from "lucide-react";
import { aplicativoMobileService, AplicativoMobileConfig } from "../../../../services/plataforma-integracoes-mock.service";
import { fmtDateTime } from "../../../../lib/utils";
import { PlataformaPageHeader, PlataformaTopNav, SectionCard, ImageUploadArea } from "../../components/shared";

const AplicativoMobile: React.FC = () => {
  const [config, setConfig] = useState<AplicativoMobileConfig | null>(null);
  const [publicando, setPublicando] = useState(false);
  const [publicado, setPublicado] = useState(false);

  useEffect(() => { aplicativoMobileService.get().then(setConfig); }, []);

  const salvarCampo = async (campo: keyof AplicativoMobileConfig, valor: string | null) => {
    const novo = await aplicativoMobileService.update({ [campo]: valor });
    setConfig(novo);
  };

  const publicar = async () => {
    setPublicando(true);
    const novo = await aplicativoMobileService.publicar();
    setConfig(novo);
    setPublicando(false);
    setPublicado(true);
    setTimeout(() => setPublicado(false), 2500);
  };

  if (!config) {
    return (
      <div className="space-y-4 p-6 text-white">
        <PlataformaPageHeader title="Aplicativo Mobile" />
        <PlataformaTopNav />
        <p className="py-10 text-center text-neutral-500">Carregando...</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 p-6 text-white">
      <PlataformaPageHeader
        title="Aplicativo Mobile"
        subtitle="Gerenciamento visual das telas iniciais do aplicativo."
        actions={
          <button onClick={() => void publicar()} disabled={publicando} className="flex items-center gap-2 rounded-lg bg-[#0055FF] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#1A6BFF] disabled:opacity-50">
            <Rocket size={15} /> {publicando ? "Publicando..." : "Publicar Alterações"}
          </button>
        }
      />
      <PlataformaTopNav />

      {publicado && (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-800/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-300">
          <CheckCircle2 size={16} /> Alterações publicadas com sucesso.
        </div>
      )}
      {config.publicadoEm && <p className="text-xs text-neutral-500">Última publicação: {fmtDateTime(config.publicadoEm)}</p>}

      <SectionCard title="Splash Screen" description="Tela de abertura exibida ao iniciar o aplicativo.">
        <div className="mx-auto max-w-xs">
          <ImageUploadArea label="Imagem Splash" value={config.splashUrl} onChange={(v) => void salvarCampo("splashUrl", v)} onClear={() => void salvarCampo("splashUrl", null)} aspecto="aspect-[9/16]" />
        </div>
      </SectionCard>

      <SectionCard title="Tela de Boas-Vindas">
        <div className="mx-auto max-w-xs">
          <ImageUploadArea label="Imagem Welcome" value={config.welcomeUrl} onChange={(v) => void salvarCampo("welcomeUrl", v)} onClear={() => void salvarCampo("welcomeUrl", null)} aspecto="aspect-[9/16]" />
        </div>
      </SectionCard>

      <SectionCard title="País e Cidade" description="Tela de seleção de localização.">
        <div className="mx-auto max-w-xs">
          <ImageUploadArea label="Imagem Seleção de País e Cidade" value={config.paisCidadeUrl} onChange={(v) => void salvarCampo("paisCidadeUrl", v)} onClear={() => void salvarCampo("paisCidadeUrl", null)} aspecto="aspect-[9/16]" />
        </div>
      </SectionCard>

      <SectionCard title="Escolha de Perfil" description="Tela de seleção entre motorista e passageiro.">
        <div className="mx-auto max-w-xs">
          <ImageUploadArea label="Imagem Escolha de Perfil" value={config.perfilUrl} onChange={(v) => void salvarCampo("perfilUrl", v)} onClear={() => void salvarCampo("perfilUrl", null)} aspecto="aspect-[9/16]" />
        </div>
      </SectionCard>
    </div>
  );
};

export default AplicativoMobile;
