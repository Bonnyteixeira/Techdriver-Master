import React from "react";
import { PaginaDeSecoes } from "../components/PaginaDeSecoes";
import { SectionCard, SITE_URL } from "../components/shared";

// Prévia aproximada de como o Google mostra a página (o Google pode cortar
// ou reescrever; os limites de 60/160 caracteres são a referência usual).
const PreviaGoogle: React.FC<{ titulo: string; descricao: string; rota: string }> = ({ titulo, descricao, rota }) => {
  let dominio = SITE_URL;
  try { dominio = new URL(SITE_URL).host; } catch { /* mantém como veio */ }
  return (
    <SectionCard title="Prévia no Google">
      <div className="rounded-lg bg-white p-4 font-[Arial,sans-serif]">
        <p className="truncate text-xs text-[#202124]">{dominio}{rota === "/" ? "" : ` › ${rota.slice(1)}`}</p>
        <p className="mt-1 line-clamp-1 text-lg leading-snug text-[#1a0dab]">{titulo || "Sem título"}</p>
        <p className="mt-1 line-clamp-2 text-sm leading-snug text-[#4d5156]">{descricao || "Sem descrição — o Google escolhe um trecho da página."}</p>
      </div>
      <ul className="mt-3 space-y-1 text-xs text-neutral-400">
        <li className={titulo.length > 60 ? "text-amber-300" : ""}>Título: {titulo.length} caracteres (ideal até 60)</li>
        <li className={descricao.length > 160 ? "text-amber-300" : ""}>Descrição: {descricao.length} caracteres (ideal até 160)</li>
      </ul>
    </SectionCard>
  );
};

const ROTAS: Record<string, string> = {
  "seo.inicio": "/", "seo.franquias": "/franquias", "seo.white-label": "/white-label", "seo.solucoes": "/solucoes",
  "seo.sistema": "/sistema", "seo.funcionalidades": "/funcionalidades", "seo.motorista": "/motorista", "seo.contato": "/contato",
};

const Seo: React.FC = () => (
  <PaginaDeSecoes
    titulo="SEO"
    subtitulo="Título da aba do navegador e o texto que aparece no Google e ao compartilhar cada página."
    filtro={(s) => s.chave.startsWith("seo.")}
    rotuloDaSecao={(_s, nomePagina) => nomePagina}
    extra={(s, c) => <PreviaGoogle titulo={String(c.titulo ?? "")} descricao={String(c.descricao ?? "")} rota={ROTAS[s.chave] ?? "/"} />}
  />
);

export default Seo;
