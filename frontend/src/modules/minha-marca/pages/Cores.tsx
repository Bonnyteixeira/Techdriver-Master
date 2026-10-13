import React from "react";
import { Check, Eye, Palette, Wand2 } from "lucide-react";
import { useMarca } from "../MarcaContext";
import { ComPrevia } from "../components/Layout";
import { CampoCor, Secao } from "../components/campos";
import { avaliarContraste, PALETAS_SUGERIDAS, textoSobre } from "../components/cores";

/* Cores — as três cores da marca, a legibilidade de cada combinação e paletas prontas. */

const Cores: React.FC = () => {
  const { form: f, set, aplicar, podeEditar } = useMarca();

  const combinacoes = [
    { titulo: "Botões", uso: "Texto sobre a cor primária", fundo: f.primaryColor, amostra: "Chamar motorista" },
    { titulo: "Selos e promoções", uso: "Texto sobre a cor de destaque", fundo: f.accentColor, amostra: "10% OFF" },
    { titulo: "Abertura (tema escuro)", uso: "Nome do app sobre a cor secundária", fundo: f.secondaryColor, amostra: f.appName.trim() || "Seu App" },
  ].map((c) => ({ ...c, texto: textoSobre(c.fundo), nota: avaliarContraste(textoSobre(c.fundo), c.fundo) }));

  return (
    <ComPrevia>
      <Secao icone={<Palette size={17} />} titulo="Cores da marca" descricao="Clique na amostra para escolher ou digite o código hexadecimal." cor="#EC4899">
        <div className="grid gap-6 md:grid-cols-3">
          <CampoCor rotulo="Primária" uso="Botões, topo do app e ícone" valor={f.primaryColor} desabilitado={!podeEditar} onChange={(v) => set("primaryColor", v)} />
          <CampoCor rotulo="Secundária" uso="Fundo da abertura e do mapa" valor={f.secondaryColor} desabilitado={!podeEditar} onChange={(v) => set("secondaryColor", v)} />
          <CampoCor rotulo="Destaque" uso="Promoções, selos e indicadores" valor={f.accentColor} desabilitado={!podeEditar} onChange={(v) => set("accentColor", v)} />
        </div>
      </Secao>

      <Secao icone={<Eye size={17} />} titulo="Legibilidade" descricao="Contraste do texto em cada combinação usada no app. O mínimo recomendado é 4,5:1 (WCAG AA)." cor="#00C896">
        <ul className="divide-y divide-neutral-800/80">
          {combinacoes.map((c) => (
            <li key={c.titulo} className="flex flex-wrap items-center gap-4 py-3.5 first:pt-0 last:pb-0">
              <span className="flex h-10 w-36 shrink-0 items-center justify-center truncate rounded-lg px-3 text-xs font-bold" style={{ background: c.fundo, color: c.texto, fontFamily: `"${f.fontFamily}", Inter, sans-serif` }}>{c.amostra}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-white">{c.titulo}</span>
                <span className="block text-xs text-neutral-500">{c.uso}</span>
              </span>
              <span className="flex items-center gap-2.5">
                <span className="font-mono text-sm tabular-nums text-neutral-300">{c.nota.razao.toFixed(1)}:1</span>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${c.nota.ok ? "bg-emerald-500/15 text-emerald-300" : "bg-amber-500/15 text-amber-300"}`}>{c.nota.nivel}</span>
              </span>
            </li>
          ))}
        </ul>
        {combinacoes.some((c) => !c.nota.ok) && (
          <p className="mt-4 rounded-xl border border-amber-700/40 bg-amber-500/5 px-4 py-2.5 text-xs text-amber-200">
            Alguma combinação está abaixo do recomendado: escureça ou clareie a cor indicada para o texto ficar fácil de ler.
          </p>
        )}
      </Secao>

      <Secao icone={<Wand2 size={17} />} titulo="Paletas sugeridas" descricao="Ponto de partida rápido. Aplica as três cores de uma vez — ajuste depois se quiser." cor="#A855F7">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {PALETAS_SUGERIDAS.map((pal) => {
            const ativa = pal.primaria === f.primaryColor && pal.secundaria === f.secondaryColor && pal.destaque === f.accentColor;
            return (
              <button
                key={pal.nome}
                type="button"
                disabled={!podeEditar}
                onClick={() => aplicar({ primaryColor: pal.primaria, secondaryColor: pal.secundaria, accentColor: pal.destaque })}
                className={`group overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-50 ${ativa ? "border-[#A855F7] shadow-[0_0_18px_-6px_#A855F7]" : "border-neutral-800 hover:border-neutral-600"}`}
              >
                <span className="flex h-12">
                  <span className="flex-[3]" style={{ background: pal.primaria }} />
                  <span className="flex-[2]" style={{ background: pal.secundaria }} />
                  <span className="flex-1" style={{ background: pal.destaque }} />
                </span>
                <span className="flex items-center justify-between bg-neutral-950 px-3 py-2.5 text-xs font-medium text-neutral-300 group-hover:text-white">
                  {pal.nome}
                  {ativa && <Check size={14} className="text-[#A855F7]" />}
                </span>
              </button>
            );
          })}
        </div>
      </Secao>
    </ComPrevia>
  );
};

export default Cores;
