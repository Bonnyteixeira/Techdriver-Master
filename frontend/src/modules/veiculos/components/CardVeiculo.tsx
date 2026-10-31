import React, { useState } from "react";
import { CalendarDays, Car, Layers, Palette, UserRound, UserX } from "lucide-react";
import { Veiculo } from "../../../services/veiculos.service";
import { PlacaVeiculo, VeiculoStatusBadge } from "./shared";

// Cor do card por situação — mesma leitura dos badges de status.
const COR_STATUS: Record<Veiculo["status"], string> = {
  ATIVO: "#00C896", INATIVO: "#737373", EM_MANUTENCAO: "#F59E0B", BLOQUEADO: "#EF4444",
};

/**
 * Card de veículo da listagem: foto principal em destaque (com fallback, nunca
 * imagem quebrada), placa, situação e motorista. Mesmo vocabulário visual do
 * CardPessoa (fio de cor no topo, brilho de canto, elevação no hover).
 */
export const CardVeiculo: React.FC<{
  veiculo: Veiculo;
  categoria: string;
  motorista?: string | null;
  onAbrir: () => void;
  acoes: React.ReactNode;
}> = ({ veiculo: v, categoria, motorista, onAbrir, acoes }) => {
  const [fotoFalhou, setFotoFalhou] = useState(false);
  const cor = COR_STATUS[v.status] ?? "#3C82FF";
  return (
    <article
      onClick={onAbrir}
      onKeyDown={(e) => { if (e.key === "Enter") onAbrir(); }}
      tabIndex={0}
      aria-label={`Ver detalhes do veículo ${v.placa}`}
      className="group relative flex min-w-0 cursor-pointer flex-col overflow-hidden rounded-xl border border-neutral-800 bg-gradient-to-b from-neutral-900 to-neutral-950 transition-all duration-200 hover:-translate-y-0.5 hover:border-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#3C82FF]"
      style={{ boxShadow: `0 16px 36px -28px ${cor}` }}
    >
      <span className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />

      {/* Foto principal */}
      <div className="relative aspect-[16/9] overflow-hidden bg-neutral-900">
        {v.fotoUrl && !fotoFalhou ? (
          <img src={v.fotoUrl} alt={`Foto do veículo ${v.placa}`} onError={() => setFotoFalhou(true)} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-neutral-600">
            <Car size={30} />
            <span className="text-[11px]">{v.fotoUrl ? "Imagem indisponível" : "Sem foto"}</span>
          </div>
        )}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-neutral-950 to-transparent" />
        <PlacaVeiculo valor={v.placa} className="absolute bottom-2 left-3" />
        <div className="absolute right-2 top-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>{acoes}</div>
      </div>

      <div className="relative flex-1 space-y-2 p-4 pb-3">
        <span className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-15 blur-2xl transition-opacity duration-300 group-hover:opacity-40" style={{ background: cor }} />
        <div className="relative flex items-start justify-between gap-2">
          <p className="line-clamp-2 break-words font-semibold leading-snug text-white">{v.marca} {v.modelo} <span className="font-normal text-neutral-500">{v.ano}</span></p>
          <VeiculoStatusBadge status={v.status} />
        </div>
        <div className="relative space-y-1.5 text-xs">
          <p className="flex min-w-0 items-center gap-2">
            {motorista ? <UserRound size={13} className="shrink-0 text-neutral-600" /> : <UserX size={13} className="shrink-0 text-neutral-600" />}
            <span className={`truncate ${motorista ? "text-neutral-300" : "text-neutral-600"}`}>{motorista ?? (v.motoristaId ? "Motorista não encontrado" : "Sem motorista vinculado")}</span>
          </p>
          <p className="flex items-center gap-2"><Layers size={13} className="shrink-0 text-neutral-600" /><span className="text-neutral-300">{categoria}</span></p>
          <p className="flex items-center gap-2"><Palette size={13} className="shrink-0 text-neutral-600" /><span className="truncate text-neutral-300">{v.cor}</span></p>
        </div>
      </div>
      <div className="relative flex items-center justify-between gap-2 border-t border-neutral-800/80 px-4 py-2 text-[11px] text-neutral-500">
        <span className="flex items-center gap-1"><CalendarDays size={12} /> {new Date(v.createdAt).toLocaleDateString("pt-BR")}</span>
        <span className="text-[#6B9BFF] opacity-0 transition group-hover:opacity-100">Ver detalhes →</span>
      </div>
    </article>
  );
};
