import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell, BellRing, CheckCheck, ChevronRight, Loader2, Trash2, UserPlus } from "lucide-react";
import { useSocket } from "../hooks/useSocket";
import { useCarregamento } from "../hooks/useCarregamento";
import { useToast } from "./ui/toast";
import { NotificacaoPainel, notificacoesPainelService, rotaDaNotificacao } from "../services/notificacoes-painel.service";

/* Sino de avisos do cabeçalho do painel. Lista as notificações do PRÓPRIO
   usuário (a API filtra por ele). Chegam na hora pelo socket
   (`notification.new`, sala pessoal) — com um toast — e, de reserva, a lista
   é relida a cada 2 minutos e ao abrir o painel. Ex.: "Novo cadastro de
   motorista" leva direto à Análise de Cadastro. */

const RELEITURA_MS = 120_000;

const tempoRelativo = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
};

const NotificacoesPainel: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState<NotificacaoPainel[]>([]);
  const [naoLidas, setNaoLidas] = useState(0);
  const [tique, setTique] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const { loading } = useCarregamento((ativo) =>
    notificacoesPainelService.listar()
      .then((r) => { if (ativo()) { setItens(r.data); setNaoLidas(r.naoLidas); } })
      .catch(() => undefined),
  [tique]);

  // Reserva do tempo real: relê periodicamente e quando a aba volta ao foco.
  useEffect(() => {
    const reler = () => setTique((t) => t + 1);
    const timer = setInterval(reler, RELEITURA_MS);
    const aoVoltar = () => { if (document.visibilityState === "visible") reler(); };
    document.addEventListener("visibilitychange", aoVoltar);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", aoVoltar); };
  }, []);

  useSocket({
    "notification.new": (n: NotificacaoPainel) => {
      if (!n?.id) return;
      setItens((atual) => [n, ...atual.filter((x) => x.id !== n.id)].slice(0, 20));
      setNaoLidas((v) => v + 1);
      toast({ title: n.title, description: n.body });
    },
  });

  // Fecha ao clicar fora ou com Esc.
  useEffect(() => {
    if (!aberto) return;
    const fora = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAberto(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    document.addEventListener("mousedown", fora);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", fora); document.removeEventListener("keydown", esc); };
  }, [aberto]);

  const abrir = (n: NotificacaoPainel) => {
    if (!n.isRead) {
      setItens((atual) => atual.map((x) => (x.id === n.id ? { ...x, isRead: true } : x)));
      setNaoLidas((v) => Math.max(0, v - 1));
      void notificacoesPainelService.marcarLida(n.id).catch(() => undefined);
    }
    const rota = rotaDaNotificacao(n);
    if (rota) { setAberto(false); navigate(rota); }
  };

  const lerTodas = () => {
    setItens((atual) => atual.map((x) => ({ ...x, isRead: true })));
    setNaoLidas(0);
    void notificacoesPainelService.marcarTodasLidas().catch(() => setTique((t) => t + 1));
  };

  // Exclusão otimista: some da lista na hora; se a API falhar, relê e avisa.
  const falhaAoExcluir = () => {
    setTique((t) => t + 1);
    toast({ variant: "destructive", title: "Não foi possível excluir", description: "Tente novamente em instantes." });
  };

  const excluir = (n: NotificacaoPainel) => {
    setItens((atual) => atual.filter((x) => x.id !== n.id));
    if (!n.isRead) setNaoLidas((v) => Math.max(0, v - 1));
    void notificacoesPainelService.excluir(n.id).catch(falhaAoExcluir);
  };

  const excluirLidas = () => {
    setItens((atual) => atual.filter((x) => !x.isRead));
    void notificacoesPainelService.excluirLidas()
      .then(() => setTique((t) => t + 1)) // traz as próximas, se houver mais de 20
      .catch(falhaAoExcluir);
  };

  const temLidas = itens.some((x) => x.isRead);
  const rotuloBadge =naoLidas > 99 ? "99+" : String(naoLidas);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={naoLidas ? `Notificações: ${naoLidas} não lidas` : "Notificações"}
        title="Notificações"
        className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-transparent bg-white/40 text-[#0055FF] transition-all duration-300 hover:border-neutral-300 hover:bg-white/70 dark:bg-white/5 dark:hover:border-neutral-700 dark:hover:bg-white/10"
      >
        {naoLidas ? <BellRing size={18} /> : <Bell size={18} />}
        {naoLidas > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold tabular-nums text-white ring-2 ring-white dark:ring-neutral-950">
            {rotuloBadge}
          </span>
        )}
      </button>

      {aberto && (
        <div role="menu" className="absolute right-0 z-[60] mt-2 w-[360px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xl dark:border-neutral-800 dark:bg-neutral-950">
          <div className="flex items-center justify-between border-b border-neutral-200 px-4 py-3 dark:border-neutral-800">
            <p className="text-sm font-semibold text-neutral-900 dark:text-white">Notificações</p>
            <div className="flex items-center gap-3">
              {naoLidas > 0 && (
                <button type="button" onClick={lerTodas} className="inline-flex items-center gap-1 text-xs font-semibold text-[#3C82FF] hover:text-blue-400">
                  <CheckCheck size={13} /> Marcar todas como lidas
                </button>
              )}
              {temLidas && (
                <button type="button" onClick={excluirLidas} title="Excluir todas as notificações já lidas" className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-500 hover:text-red-500">
                  <Trash2 size={13} /> Excluir lidas
                </button>
              )}
            </div>
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            {loading && itens.length === 0 ? (
              <p className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-500"><Loader2 size={15} className="animate-spin" /> Carregando…</p>
            ) : itens.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
                <Bell size={22} className="text-neutral-400" />
                <p className="text-sm text-neutral-500">Nenhuma notificação por aqui.</p>
              </div>
            ) : (
              <ul>
                {itens.map((n) => {
                  const rota = rotaDaNotificacao(n);
                  return (
                    <li key={n.id} className="group relative border-b border-neutral-100 last:border-0 dark:border-neutral-900">
                      <button
                        type="button"
                        onClick={() => abrir(n)}
                        className={`flex w-full gap-3 px-4 py-3 pr-11 text-left transition hover:bg-neutral-50 dark:hover:bg-neutral-900 ${n.isRead ? "" : "bg-blue-50/60 dark:bg-[#3C82FF]/[0.07]"}`}
                      >
                        <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${n.referenceType === "MOTORISTA_CADASTRO" ? "bg-[#3C82FF]/15 text-[#3C82FF]" : "bg-neutral-200 text-neutral-500 dark:bg-neutral-800"}`}>
                          {n.referenceType === "MOTORISTA_CADASTRO" ? <UserPlus size={15} /> : <Bell size={15} />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-baseline justify-between gap-2">
                            <span className={`truncate text-sm ${n.isRead ? "font-medium text-neutral-700 dark:text-neutral-300" : "font-semibold text-neutral-900 dark:text-white"}`}>{n.title}</span>
                            <span className="shrink-0 text-[11px] text-neutral-500">{tempoRelativo(n.createdAt)}</span>
                          </span>
                          <span className="mt-0.5 line-clamp-2 block text-xs text-neutral-500 dark:text-neutral-400">{n.body}</span>
                          {rota && <span className="mt-1 inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#3C82FF]">Abrir análise <ChevronRight size={12} /></span>}
                        </span>
                        {!n.isRead && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#3C82FF]" aria-label="Não lida" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => excluir(n)}
                        aria-label={`Excluir notificação: ${n.title}`}
                        title="Excluir"
                        className="absolute bottom-2.5 right-2.5 flex h-7 w-7 items-center justify-center rounded-lg text-neutral-400 opacity-0 transition hover:bg-red-500/10 hover:text-red-500 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
                      >
                        <Trash2 size={14} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificacoesPainel;
