import React from "react";
import { textoSobre } from "./cores";
import { MarcaPrevia } from "./PreviaApp";

/**
 * Miniatura do painel administrativo com a marca (logo, nome, fonte e cor
 * primária). Desligada (`ativo=false`), aparece esmaecida: o painel segue com a
 * marca TechDriver.
 */
export const PreviaPainel: React.FC<{ marca: MarcaPrevia; ativo: boolean; compacta?: boolean }> = ({ marca: f, ativo, compacta }) => {
  const nome = f.appName.trim() || "Seu App";
  const sobreP = textoSobre(f.primaryColor);
  const menu = compacta ? ["Dashboard", "Corridas", "Motoristas", "Financeiro"] : ["Dashboard", "Corridas", "Motoristas", "Financeiro", "Relatórios"];

  return (
    <div
      aria-label="Miniatura do painel com a marca"
      className={`overflow-hidden rounded-2xl border border-neutral-800 bg-neutral-950 shadow-2xl transition duration-300 ${ativo ? "" : "opacity-50 grayscale"}`}
      style={{ fontFamily: `"${f.fontFamily}", Inter, sans-serif` }}
    >
      <div className={`flex items-center justify-between border-b border-neutral-800 ${compacta ? "h-9 px-3" : "h-10 px-4"}`}>
        <span className="flex min-w-0 items-center gap-2">
          {f.logoUrl ? <img src={f.logoUrl} alt="" className="h-5 w-5 shrink-0 object-contain" /> : <span className="h-5 w-5 shrink-0 rounded" style={{ background: f.primaryColor }} />}
          <span className="truncate text-xs font-bold text-white">{nome}</span>
        </span>
        <span className="h-2.5 w-14 shrink-0 rounded bg-neutral-800" />
      </div>
      <div className="flex">
        <div className={`space-y-1.5 border-r border-neutral-800 ${compacta ? "w-24 p-2" : "w-32 p-3"}`}>
          {menu.map((m, i) => (
            <span key={m} className="block truncate rounded-md px-2 py-1.5 text-[10px] font-semibold" style={{ background: i === 0 ? f.primaryColor : "transparent", color: i === 0 ? sobreP : "#a3a3a3" }}>{m}</span>
          ))}
        </div>
        <div className={`flex-1 space-y-2.5 ${compacta ? "p-2.5" : "p-4"}`}>
          <div className="grid grid-cols-3 gap-2">
            {[0, 1, 2].map((i) => <span key={i} className={`rounded-lg border border-neutral-800 bg-neutral-900 ${compacta ? "h-10" : "h-14"}`} style={{ boxShadow: `inset 0 2px 0 ${f.primaryColor}` }} />)}
          </div>
          <span className={`block rounded-lg border border-neutral-800 bg-neutral-900 ${compacta ? "h-16" : "h-24"}`} />
          <span className="inline-block rounded-md px-3 py-1.5 text-[10px] font-bold" style={{ background: f.primaryColor, color: sobreP }}>Salvar</span>
        </div>
      </div>
    </div>
  );
};
