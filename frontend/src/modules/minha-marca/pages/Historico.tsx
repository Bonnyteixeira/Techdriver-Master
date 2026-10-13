import React from "react";
import { History } from "lucide-react";
import { useMarca, ROTULO_CAMPO, FormMarca } from "../MarcaContext";
import { Secao } from "../components/campos";

/* Histórico — cada salvamento da marca fica registrado na auditoria (RN-WL-005),
   com quem alterou e o que mudou. */

const ehCor = (v: unknown): v is string => typeof v === "string" && /^#[0-9A-Fa-f]{3,6}$/.test(v);

const Valor: React.FC<{ campo: string; v: unknown }> = ({ campo, v }) => {
  if (v === null || v === undefined || v === "") return <span className="italic text-neutral-600">vazio</span>;
  if (ehCor(v)) return <span className="inline-flex items-center gap-1.5 font-mono"><span className="h-3 w-3 rounded-full ring-1 ring-white/20" style={{ background: v }} />{v.toUpperCase()}</span>;
  if (typeof v === "boolean") return <span>{v ? "ligado" : "desligado"}</span>;
  if (campo.endsWith("Url")) return <span>imagem</span>;
  return <span className="max-w-[220px] truncate">{String(v)}</span>;
};

const Historico: React.FC = () => {
  const { historico } = useMarca();

  return (
    <div className="max-w-3xl">
      <Secao icone={<History size={17} />} titulo="Histórico de alterações" descricao="Cada salvamento fica registrado na auditoria, com quem alterou e o que mudou." cor="#F59E0B">
        {historico.length === 0 ? (
          <p className="py-6 text-center text-sm text-neutral-500">Nenhuma alteração registrada ainda.</p>
        ) : (
          <ol className="relative space-y-6 border-l border-neutral-800 pl-6">
            {historico.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[30px] top-1 h-3 w-3 rounded-full border-2 border-neutral-950 bg-amber-400 shadow-[0_0_8px_#F59E0B]" />
                <p className="text-sm font-medium text-white">{h.autor ?? "Usuário removido"}</p>
                <p className="text-xs text-neutral-500">{new Date(h.em).toLocaleString("pt-BR", { dateStyle: "long", timeStyle: "short" })}</p>
                <ul className="mt-3 space-y-1.5 rounded-xl border border-neutral-800 bg-neutral-950/60 p-3">
                  {h.camposAlterados.map((c) => {
                    const d = h.diff[c];
                    return (
                      <li key={c} className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-400">
                        <span className="w-32 shrink-0 font-semibold text-neutral-200">{ROTULO_CAMPO[c as keyof FormMarca] ?? c}</span>
                        {d ? <><Valor campo={c} v={d.de} /><span className="text-neutral-600">→</span><span className="text-neutral-200"><Valor campo={c} v={d.para} /></span></> : <span>alterado</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ol>
        )}
      </Secao>
    </div>
  );
};

export default Historico;
