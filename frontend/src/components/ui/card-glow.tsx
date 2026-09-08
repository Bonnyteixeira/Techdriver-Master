import React from "react";
import { cn } from "../../lib/utils";

/**
 * Camada decorativa de "efeito em cores" dos cards do painel — uma única
 * implementação, reaproveitada (Dashboard: barra de filtros, Visualização da
 * Rede, Mapa Operacional, Categorias Mais Utilizadas).
 *
 * Composição (do mais nítido ao mais difuso):
 *  1. núcleo de 1px no topo + halo desfocado logo abaixo (o "fio luminoso", agora
 *     com bloom em vez de linha chapada);
 *  2. um ou dois focos radiais de canto, bem suaves (mesh), não círculos sólidos;
 *  3. anel interno tênue na cor de destaque, dando volume à borda;
 *  4. leve vinheta no topo pra assentar o conteúdo.
 *
 * Uso: o container precisa ser `relative overflow-hidden rounded-*`; jogue
 * <CardGlow accent="#3C82FF" /> como primeiro filho e o conteúdo real dentro de
 * um wrapper `relative`.
 */
export const CardGlow: React.FC<{
  /** Cor principal do efeito. */
  accent?: string;
  /** Segundo foco radial (canto oposto) — opcional, ainda mais sutil. */
  secondary?: string;
  className?: string;
}> = ({ accent = "#3C82FF", secondary, className }) => (
  <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]", className)}>
    {/* 1 — fio no topo: núcleo + bloom */}
    <span className="absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent 6%, ${accent}cc 50%, transparent 94%)` }} />
    <span className="absolute inset-x-[12%] -top-3 h-6 opacity-50 blur-lg" style={{ background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

    {/* 2 — mesh de canto (radiais suaves, não círculos sólidos) */}
    <span
      className="absolute -right-24 -top-24 h-64 w-64 rounded-full blur-2xl"
      style={{ background: `radial-gradient(circle at center, ${accent}40, ${accent}14 45%, transparent 72%)` }}
    />
    {secondary && (
      <span
        className="absolute -bottom-28 -left-20 h-64 w-80 rounded-full blur-2xl"
        style={{ background: `radial-gradient(circle at center, ${secondary}2e, transparent 70%)` }}
      />
    )}

    {/* 3 — anel interno + 4 — vinheta superior */}
    <span
      className="absolute inset-0 rounded-[inherit]"
      style={{ boxShadow: `inset 0 1px 0 0 ${accent}33, inset 0 0 0 1px ${accent}12, inset 0 40px 60px -50px ${accent}66` }}
    />
  </div>
);

export default CardGlow;
