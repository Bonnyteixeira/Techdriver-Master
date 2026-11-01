import React, { useEffect, useRef, useState } from "react";
import { LayoutGrid, List, Radio } from "lucide-react";
import { useSocket } from "../hooks/useSocket";
import { getSocket } from "../services/socket";
import { marcarCadastrosVistos } from "../hooks/useCadastrosNaoVistos";

/**
 * Peças das listagens de Motoristas e Passageiros: alternância Lista/Cards,
 * card de pessoa com o efeito de cor do sistema e o aviso em tempo real de
 * novos cadastros (evento `cadastro.novo` do EventsGateway).
 */

export type Visualizacao = "lista" | "cards";

/** Lista/Cards: a tela SEMPRE abre em Cards (decisão de produto); a troca vale só durante a visita. */
export const useVisualizacao = (): [Visualizacao, (v: Visualizacao) => void] => useState<Visualizacao>("cards");

export const AlternarVisualizacao: React.FC<{ valor: Visualizacao; onChange: (v: Visualizacao) => void }> = ({ valor, onChange }) => (
  <div role="group" aria-label="Modo de visualização" className="flex shrink-0 overflow-hidden rounded-lg border border-neutral-700 bg-neutral-900">
    {([["lista", List, "Lista"], ["cards", LayoutGrid, "Cards"]] as const).map(([id, Icone, rotulo]) => (
      <button
        key={id}
        type="button"
        aria-pressed={valor === id}
        onClick={() => onChange(id)}
        className={`flex h-[38px] items-center gap-1.5 px-3 text-xs font-semibold transition ${
          valor === id ? "bg-[#0055FF] text-white shadow-[0_0_14px_#3C82FF66]" : "text-neutral-400 hover:bg-neutral-800 hover:text-white"
        }`}
      >
        <Icone size={14} /> {rotulo}
      </button>
    ))}
  </div>
);

/**
 * Escuta novos cadastros (painel, app ou Central de Atendimento) do tipo dado.
 * O evento só traz ids — quem recebe relê a lista pela API (escopo/RBAC
 * reaplicados no servidor). Rajadas são agrupadas em uma releitura.
 */
export const useNovosCadastros = (tipo: "MOTORISTA" | "PASSAGEIRO", aoReceber: (ids: string[]) => void) => {
  const fila = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cb = useRef(aoReceber);
  useEffect(() => { cb.current = aoReceber; });
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  // Listagem aberta = cadastros vistos: apaga o alerta do botão na Sidebar
  // (hooks/useCadastrosNaoVistos) ao entrar e a cada cadastro que chega aqui.
  useEffect(() => { marcarCadastrosVistos(tipo); }, [tipo]);

  const [conectado, setConectado] = useState(() => getSocket().connected);
  useSocket({
    connect: () => setConectado(true),
    disconnect: () => setConectado(false),
    "cadastro.novo": (d: { tipo?: string; id?: string }) => {
      if (d?.tipo !== tipo || !d.id) return;
      marcarCadastrosVistos(tipo);
      fila.current.push(d.id);
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const ids = fila.current;
        fila.current = [];
        cb.current(ids);
      }, 600);
    },
  });
  // Estado inicial já lê a conexão atual (outra tela pode ter conectado antes);
  // depois, os eventos connect/disconnect mantêm o selo em dia.
  return { conectado };
};

/** Selo "ao vivo": a lista se atualiza sozinha quando chegam cadastros. */
export const SeloAoVivo: React.FC<{ conectado: boolean }> = ({ conectado }) => (
  <span
    title={conectado ? "Novos cadastros aparecem automaticamente" : "Sem conexão em tempo real — recarregue para ver novos cadastros"}
    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
      conectado ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400" : "border-neutral-700 bg-neutral-900 text-neutral-500"
    }`}
  >
    <Radio size={12} className={conectado ? "animate-pulse" : ""} /> {conectado ? "Ao vivo" : "Offline"}
  </span>
);

/** Foto pequena com fallback (inicial) — mesma regra da página de detalhes. */
export const AvatarPessoa: React.FC<{ url?: string | null; nome: string; cor: string; tamanho?: "sm" | "lg" }> = ({ url, nome, cor, tamanho = "sm" }) => {
  const [falhou, setFalhou] = useState(false);
  const classe = tamanho === "lg" ? "h-14 w-14 rounded-2xl text-lg" : "h-9 w-9 rounded-full text-sm";
  if (url && !falhou) return <img src={url} alt={`Foto de ${nome}`} onError={() => setFalhou(true)} className={`${classe} shrink-0 object-cover ring-1 ring-white/10`} />;
  return (
    <span aria-label={`${nome} sem foto`} role="img" className={`${classe} flex shrink-0 items-center justify-center font-bold`} style={{ background: `${cor}1f`, color: cor }}>
      {nome.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
};

/** Card de pessoa: barra de cor no topo, brilho de canto, leve elevação no hover. */
export const CardPessoa: React.FC<{
  cor: string;
  novo?: boolean;
  onAbrir?: () => void;
  rotuloAbrir: string;
  topo: React.ReactNode;
  corpo: React.ReactNode;
  rodape: React.ReactNode;
  acoes: React.ReactNode;
}> = ({ cor, novo, onAbrir, rotuloAbrir, topo, corpo, rodape, acoes }) => (
  <article
    onClick={onAbrir}
    title={onAbrir ? rotuloAbrir : undefined}
    className={`group relative flex min-w-0 flex-col overflow-hidden rounded-xl border bg-gradient-to-b from-neutral-900 to-neutral-950 transition-all duration-200 hover:-translate-y-0.5 ${onAbrir ? "cursor-pointer" : ""} ${novo ? "animate-[pulse_1.2s_ease-in-out_2]" : ""}`}
    style={{ borderColor: novo ? "#00C89699" : "#262626", boxShadow: `0 16px 36px -28px ${cor}` }}
  >
    <span className="pointer-events-none absolute inset-x-0 top-0 h-px" style={{ background: `linear-gradient(90deg, transparent, ${cor}, transparent)` }} />
    <span className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full opacity-20 blur-2xl transition-opacity duration-300 group-hover:opacity-45" style={{ background: cor }} />
    {novo && <span className="absolute left-3 top-3 z-10 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-black shadow-[0_0_12px_#00C896]">NOVO</span>}
    <div className="relative flex items-start gap-3 p-4 pb-3">
      {topo}
      {/* Ações: o clique (inclusive no menu, que é portal) não abre os detalhes. */}
      <div className="ml-auto shrink-0" onClick={(e) => e.stopPropagation()}>{acoes}</div>
    </div>
    <div className="relative flex-1 space-y-1.5 px-4 pb-3 text-xs text-neutral-400">{corpo}</div>
    <div className="relative flex items-center justify-between gap-2 border-t border-neutral-800/80 px-4 py-2 text-[11px] text-neutral-500">{rodape}</div>
  </article>
);

/** Linha de informação do card (ícone + valor, com o mesmo "não informado" das demais telas). */
export const InfoLinha: React.FC<{ icone: React.ReactNode; valor?: React.ReactNode }> = ({ icone, valor }) => (
  <p className="flex min-w-0 items-center gap-2">
    <span className="shrink-0 text-neutral-600">{icone}</span>
    {valor === null || valor === undefined || valor === "" ? <span className="text-neutral-600">Não informado</span> : <span className="truncate text-neutral-300">{valor}</span>}
  </p>
);
