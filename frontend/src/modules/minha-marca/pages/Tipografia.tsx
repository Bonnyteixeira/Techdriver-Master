import React from "react";
import { Check, Type } from "lucide-react";
import { FONTES_HOMOLOGADAS } from "../../../services/branding.service";
import { useMarca } from "../MarcaContext";
import { ComPrevia } from "../components/Layout";
import { Secao } from "../components/campos";

/* Tipografia — fonte do aplicativo, entre as homologadas (as mesmas aceitas pelo servidor). */

const COR = "#14B8A6";

const Tipografia: React.FC = () => {
  const { form: f, set, podeEditar } = useMarca();
  const nome = f.appName.trim() || "Seu App";

  return (
    <ComPrevia>
      <Secao icone={<Type size={17} />} titulo="Fonte do aplicativo" descricao="Usada em todos os textos do app. Só fontes homologadas, para garantir leitura em qualquer celular." cor={COR}>
        <div role="radiogroup" aria-label="Fonte do aplicativo" className="grid gap-3 sm:grid-cols-2">
          {FONTES_HOMOLOGADAS.map((fonte) => {
            const ativa = f.fontFamily === fonte;
            const familia = `"${fonte}", sans-serif`;
            return (
              <button
                key={fonte}
                type="button"
                role="radio"
                aria-checked={ativa}
                disabled={!podeEditar}
                onClick={() => set("fontFamily", fonte)}
                className="relative flex flex-col gap-3 rounded-xl border p-4 text-left transition-all duration-200 hover:-translate-y-0.5 disabled:pointer-events-none"
                style={ativa ? { borderColor: COR, background: `${COR}14`, boxShadow: `0 0 18px -6px ${COR}` } : { borderColor: "#262626", background: "#0a0a0a" }}
              >
                <span className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-neutral-400">{fonte}</span>
                  {ativa && <span className="flex h-5 w-5 items-center justify-center rounded-full" style={{ background: COR }}><Check size={12} className="text-black" /></span>}
                </span>
                <span className="text-3xl font-bold text-white" style={{ fontFamily: familia }}>Aa Bb 123</span>
                <span className="truncate text-sm text-neutral-300" style={{ fontFamily: familia }}>{nome} · Para onde vamos?</span>
              </button>
            );
          })}
        </div>
      </Secao>
    </ComPrevia>
  );
};

export default Tipografia;
