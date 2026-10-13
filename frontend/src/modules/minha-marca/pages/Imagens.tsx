import React from "react";
import { Image as ImageIcon, LayoutTemplate, ShieldCheck, Smartphone } from "lucide-react";
import { useMarca } from "../MarcaContext";
import { ComPrevia } from "../components/Layout";
import { CampoImagem, RegraImagem, Secao } from "../components/campos";

/* Imagens — logo, ícone e tela de abertura. Cada arquivo é validado (tipo real e
   antivírus) e guardado no servidor no envio; só passa a valer ao salvar a marca. */

const REGRAS: Record<"logo" | "icone" | "splash", RegraImagem> = {
  logo: {
    dica: "PNG com fundo transparente, a partir de 512 px de largura.",
    proporcao: "larga",
    avisos: (w) => (w < 256 ? [`Imagem pequena (${w} px de largura): pode ficar borrada no app. Recomendado ≥ 512 px.`] : []),
  },
  icone: {
    dica: "Quadrado, 1024 × 1024 px, sem transparência.",
    proporcao: "quadrada",
    avisos: (w, h) => [
      ...(Math.abs(w - h) > 2 ? [`O ícone não é quadrado (${w} × ${h} px): as lojas exigem 1:1.`] : []),
      ...(Math.min(w, h) < 512 ? [`Ícone pequeno (${Math.min(w, h)} px). Recomendado 1024 × 1024 px.`] : []),
    ],
  },
  splash: {
    dica: "Vertical, proporção de celular (ex.: 1242 × 2688 px).",
    proporcao: "vertical",
    avisos: (w, h) => (h <= w ? [`A imagem não é vertical (${w} × ${h} px): ficará cortada na abertura do app.`] : []),
  },
};

const Especificacoes: React.FC<{ linhas: [string, string][] }> = ({ linhas }) => (
  <dl className="grid content-start gap-3 sm:grid-cols-2">
    {linhas.map(([k, v]) => (
      <div key={k} className="rounded-xl border border-neutral-800 bg-neutral-950/60 px-3.5 py-2.5">
        <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-500">{k}</dt>
        <dd className="mt-0.5 text-[13px] leading-snug text-neutral-300">{v}</dd>
      </div>
    ))}
  </dl>
);

const Imagens: React.FC = () => {
  const { form: f, set, podeEditar, enviarImagem } = useMarca();

  return (
    <ComPrevia>
      <p className="flex items-start gap-2.5 rounded-xl border border-neutral-800 bg-neutral-900/60 px-4 py-3 text-xs leading-relaxed text-neutral-400">
        <ShieldCheck size={15} className="mt-px shrink-0 text-[#00C896]" />
        Os arquivos são verificados (tipo real e antivírus) e guardados no servidor assim que enviados. Eles passam a valer no app quando você salvar a marca.
      </p>

      <Secao icone={<ImageIcon size={17} />} titulo="Logo" descricao="A marca principal, exibida no topo do app e na abertura." cor="#3C82FF">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,300px)_1fr]">
          <CampoImagem rotulo="Arquivo do logo" valor={f.logoUrl} regra={REGRAS.logo} fundo={f.secondaryColor} desabilitado={!podeEditar} enviar={enviarImagem("LOGO")} onChange={(v) => set("logoUrl", v)} />
          <Especificacoes linhas={[["Formato", "PNG (fundo transparente), JPG ou WEBP"], ["Tamanho", "A partir de 512 px de largura · até 2 MB"], ["Proporção", "Horizontal ou quadrada"], ["Sem logo", "O app mostra a inicial do nome sobre a cor de destaque"]]} />
        </div>
      </Secao>

      <Secao icone={<Smartphone size={17} />} titulo="Ícone do aplicativo" descricao="O ícone na tela inicial do celular e nas lojas de aplicativos." cor="#14B8A6">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,300px)_1fr]">
          <CampoImagem rotulo="Arquivo do ícone" valor={f.iconUrl} regra={REGRAS.icone} fundo={f.primaryColor} desabilitado={!podeEditar} enviar={enviarImagem("ICONE")} onChange={(v) => set("iconUrl", v)} />
          <Especificacoes linhas={[["Formato", "PNG ou JPG, sem transparência"], ["Tamanho", "1024 × 1024 px · até 2 MB"], ["Proporção", "Quadrada (1:1), exigência das lojas"], ["Dica", "Evite texto miúdo: o ícone aparece pequeno"]]} />
        </div>
      </Secao>

      <Secao icone={<LayoutTemplate size={17} />} titulo="Tela de abertura" descricao="Opcional. Sem ela, o app mostra o logo sobre as cores da marca." cor="#EC4899">
        <div className="grid gap-6 2xl:grid-cols-[minmax(0,300px)_1fr]">
          <CampoImagem rotulo="Arquivo da abertura" valor={f.splashUrl} regra={REGRAS.splash} fundo={f.secondaryColor} desabilitado={!podeEditar} enviar={enviarImagem("SPLASH")} onChange={(v) => set("splashUrl", v)} />
          <Especificacoes linhas={[["Formato", "PNG, JPG ou WEBP"], ["Tamanho", "1242 × 2688 px · até 2 MB"], ["Proporção", "Vertical, de celular"], ["Dica", "Mantenha o conteúdo importante no centro"]]} />
        </div>
      </Secao>
    </ComPrevia>
  );
};

export default Imagens;
