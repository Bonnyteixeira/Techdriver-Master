import React from "react";
import { Check, LayoutDashboard, Monitor } from "lucide-react";
import { useMarca } from "../MarcaContext";
import { Secao } from "../components/campos";
import { PreviaPainel } from "../components/PreviaPainel";

/* Painel — opcionalmente aplica a marca também ao painel administrativo da operação
   (logo, nome, título da aba e cor primária). A Matriz sempre vê a marca TechDriver. */

const COR = "#38BDF8";

const Painel: React.FC = () => {
  const { form: f, set, podeEditar } = useMarca();
  const ligado = f.painelUsaMarca;

  return (
    <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      <Secao icone={<LayoutDashboard size={17} />} titulo="Marca no painel administrativo" descricao="Opcional: a equipe da operação vê o painel com o logo, o nome e as cores do cliente." cor={COR}>
        <button
          type="button"
          role="switch"
          aria-checked={ligado}
          disabled={!podeEditar}
          onClick={() => set("painelUsaMarca", !ligado)}
          className={`flex w-full items-center gap-4 rounded-xl border px-5 py-4 text-left transition disabled:opacity-60 ${ligado ? "border-[#38BDF8]/60 bg-[#38BDF8]/10" : "border-neutral-700 bg-neutral-950 hover:border-neutral-600"}`}
        >
          <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${ligado ? "bg-[#38BDF8]" : "bg-neutral-700"}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ligado ? "left-[22px]" : "left-0.5"}`} />
          </span>
          <span>
            <span className="block text-sm font-semibold text-white">Aplicar a marca também no painel</span>
            <span className="block text-xs text-neutral-400">{ligado ? "Ligado: ao entrar, a equipe da operação vê o painel com esta marca." : "Desligado: o painel continua com a marca TechDriver."}</span>
          </span>
        </button>

        <ul className="mt-6 space-y-3 text-sm text-neutral-300">
          {[
            "Troca o logo e o nome no menu lateral e o título da aba do navegador.",
            "Usa a cor primária nos botões, menus e destaques do painel.",
            "Vale só para os usuários desta operação — a Matriz sempre vê a marca TechDriver.",
          ].map((t) => (
            <li key={t} className="flex gap-2.5"><Check size={15} className="mt-0.5 shrink-0 text-[#38BDF8]" /> {t}</li>
          ))}
        </ul>
      </Secao>

      {/* Miniatura do painel com a marca */}
      <section aria-label="Miniatura do painel com a marca" className="space-y-3">
        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-neutral-400"><Monitor size={13} /> Prévia do painel</p>
        <PreviaPainel marca={f} ativo={ligado} />
        {!ligado && <p className="text-xs text-neutral-500">Ligue a opção ao lado para aplicar.</p>}
      </section>
    </div>
  );
};

export default Painel;
