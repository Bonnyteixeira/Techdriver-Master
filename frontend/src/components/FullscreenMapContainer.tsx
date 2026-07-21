import React, { useEffect, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { cn } from "../lib/utils";

// Wrapper reutilizável para qualquer tela com mapa — adiciona um botão de
// "ver em tela cheia" (Esc para sair) sem duplicar a lógica em cada módulo.
export const FullscreenMapContainer: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = "relative h-[70vh] min-h-[420px] overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950" }) => {
  const [expandido, setExpandido] = useState(false);

  useEffect(() => {
    if (!expandido) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === "Escape") setExpandido(false); };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [expandido]);

  return (
    <div className={expandido ? "fixed inset-0 z-50 h-screen w-screen overflow-hidden bg-neutral-950" : cn("relative", className)}>
      {children}
      <button
        onClick={() => setExpandido((v) => !v)}
        title={expandido ? "Sair da tela cheia" : "Ver mapa em tela cheia"}
        className="absolute bottom-3 right-3 z-10 flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-800 bg-neutral-950/95 text-neutral-300 backdrop-blur transition hover:border-[#0055FF] hover:text-white"
      >
        {expandido ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
    </div>
  );
};

export default FullscreenMapContainer;
