import React, { useEffect, useState } from "react";
import { Car, ChevronLeft, ChevronRight, Expand, HardDrive } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../../components/ui/dialog";
import { CardGlow } from "../../../components/ui/card-glow";
import { PosicaoFotoVeiculo } from "../../../services/veiculos.service";
import { FotoGaleria } from "./fotos";

const ACCENT = "#3C82FF";

/** Imagem com estado de falha: nunca mostra o ícone de imagem quebrada. */
const Imagem: React.FC<{ src: string; alt: string; className: string }> = ({ src, alt, className }) => {
  const [falhou, setFalhou] = useState(false);
  if (falhou) {
    return <div className={`${className} flex flex-col items-center justify-center gap-1 bg-neutral-900 text-neutral-600`}><Car size={22} /><span className="text-[11px]">Imagem indisponível</span></div>;
  }
  return <img src={src} alt={alt} onError={() => setFalhou(true)} className={className} />;
};

/**
 * Galeria das fotos cadastradas do veículo: a primeira em destaque, as demais
 * em miniaturas; clique abre a visualização ampliada (setas do teclado e
 * botões para navegar). Posições sem foto aparecem como "sem foto" — a
 * quantidade de posições é a do sistema, não inventada pela tela.
 */
export const GaleriaVeiculo: React.FC<{ fotos: FotoGaleria[]; posicoes: PosicaoFotoVeiculo[]; carregando?: boolean }> = ({ fotos, posicoes, carregando }) => {
  const [aberta, setAberta] = useState<number | null>(null);
  const total = fotos.length;
  const ir = (passo: number) => setAberta((i) => (i === null ? i : (i + passo + total) % total));

  useEffect(() => {
    if (aberta === null || total < 2) return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") ir(1);
      if (e.key === "ArrowLeft") ir(-1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [aberta, total]); // eslint-disable-line react-hooks/exhaustive-deps

  const semFoto = posicoes.filter((p) => !fotos.some((f) => f.tipo === p.tipo));
  const atual = aberta !== null ? fotos[aberta] : null;

  return (
    <section className="relative flex flex-col overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 p-4" style={{ boxShadow: `0 16px 40px -26px ${ACCENT}55` }}>
      <CardGlow accent={ACCENT} />
      <div className="relative mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-[0.12em] text-neutral-300">Fotos do veículo</h2>
        <span className="text-xs text-neutral-500">{carregando ? "Carregando…" : `${total} de ${posicoes.length} posições`}</span>
      </div>

      {carregando ? (
        <div className="relative grid gap-3 sm:grid-cols-[2fr_1fr]">
          <div className="aspect-[16/10] animate-pulse rounded-xl bg-neutral-800/60" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-1">{[0, 1].map((i) => <div key={i} className="aspect-[16/10] animate-pulse rounded-xl bg-neutral-800/60" />)}</div>
        </div>
      ) : total === 0 ? (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-neutral-700 py-12 text-center">
          <Car size={28} className="text-neutral-600" />
          <p className="text-sm text-neutral-400">Nenhuma foto cadastrada para este veículo.</p>
          <p className="text-xs text-neutral-600">As fotos são enviadas em Editar → Fotos do Veículo.</p>
        </div>
      ) : (
        <div className="relative space-y-3">
          {/* Destaque */}
          <button type="button" onClick={() => setAberta(0)} className="group relative block w-full overflow-hidden rounded-xl border border-neutral-800 bg-neutral-950 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3C82FF]">
            <Imagem src={fotos[0].url} alt={`Foto ${fotos[0].rotulo.toLowerCase()} do veículo`} className="aspect-[16/9] w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
            <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 to-transparent px-4 pb-3 pt-10 text-left">
              <span className="text-sm font-semibold text-white">{fotos[0].rotulo}</span>
              <span className="flex items-center gap-1.5 rounded-lg bg-black/50 px-2 py-1 text-[11px] text-white opacity-0 transition group-hover:opacity-100"><Expand size={12} /> Ampliar</span>
            </span>
          </button>

          {/* Miniaturas */}
          {(total > 1 || semFoto.length > 0) && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {fotos.slice(1).map((f, i) => (
                <button key={f.tipo} type="button" onClick={() => setAberta(i + 1)} className="group relative overflow-hidden rounded-lg border border-neutral-800 bg-neutral-950 transition hover:-translate-y-0.5 hover:border-[#3C82FF]/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3C82FF]">
                  <Imagem src={f.url} alt={`Foto ${f.rotulo.toLowerCase()} do veículo`} className="aspect-[4/3] w-full object-cover transition duration-300 group-hover:scale-105" />
                  <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent px-2 pb-1.5 pt-5 text-left text-[11px] font-medium text-white">{f.rotulo}</span>
                  {f.local && <span title="Foto guardada só neste navegador — é enviada ao servidor ao salvar a edição" className="absolute right-1.5 top-1.5 rounded-md bg-amber-500/90 p-1 text-black"><HardDrive size={11} /></span>}
                </button>
              ))}
              {semFoto.map((p) => (
                <div key={p.tipo} className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-neutral-800 text-neutral-600">
                  <Car size={16} />
                  <span className="text-[11px]">{p.rotulo}</span>
                  <span className="text-[10px]">sem foto</span>
                </div>
              ))}
            </div>
          )}
          {fotos.some((f) => f.local) && (
            <p className="flex items-start gap-1.5 text-[11px] text-amber-300/90">
              <HardDrive size={12} className="mt-px shrink-0" /> Fotos marcadas foram cadastradas antes da galeria no servidor e existem só neste navegador. Abra Editar e salve para enviá-las.
            </p>
          )}
        </div>
      )}

      <Dialog open={aberta !== null} onOpenChange={(o) => !o && setAberta(null)}>
        {/* z-[70]: acima do menu lateral (z-[60]); a foto ampliada nunca fica parcialmente coberta. */}
        <DialogContent className="z-[70] max-w-5xl border-neutral-800 bg-neutral-950 p-3 sm:p-4">
          {atual && (
            <>
              <DialogTitle className="pr-8 text-base">{atual.rotulo}</DialogTitle>
              <DialogDescription className="sr-only">Foto ampliada do veículo. Use as setas para navegar.</DialogDescription>
              <div className="relative mt-3 flex items-center justify-center overflow-hidden rounded-lg bg-black">
                <Imagem key={atual.url} src={atual.url} alt={`Foto ${atual.rotulo.toLowerCase()} do veículo`} className="max-h-[72vh] w-auto max-w-full animate-fade-in object-contain" />
                {total > 1 && (
                  <>
                    <button type="button" onClick={() => ir(-1)} aria-label="Foto anterior" className="absolute left-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-[#0055FF]"><ChevronLeft size={20} /></button>
                    <button type="button" onClick={() => ir(1)} aria-label="Próxima foto" className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-[#0055FF]"><ChevronRight size={20} /></button>
                  </>
                )}
              </div>
              {total > 1 && (
                <div className="mt-3 flex items-center gap-2 overflow-x-auto pb-1">
                  {fotos.map((f, i) => (
                    <button key={f.tipo} type="button" onClick={() => setAberta(i)} aria-label={`Ver ${f.rotulo}`} className={`shrink-0 overflow-hidden rounded-md border-2 transition ${i === aberta ? "border-[#3C82FF]" : "border-transparent opacity-60 hover:opacity-100"}`}>
                      <Imagem src={f.url} alt="" className="h-12 w-16 object-cover" />
                    </button>
                  ))}
                  <span className="ml-auto shrink-0 pl-2 text-xs tabular-nums text-neutral-500">{(aberta ?? 0) + 1} / {total}</span>
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
};
