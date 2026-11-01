import { useEffect, useSyncExternalStore } from "react";
import { listFranchises, type Tenant } from "../services/franchisees.service";
import { useAuth } from "../contexts/AuthContext";
import { useSocket } from "./useSocket";

/**
 * Operações (franquia, unidade própria ou White Label) que aguardam a Matriz:
 * PENDENTE (cadastrada, franqueado configurando) e EM_ANALISE (pediu
 * homologação). Alimenta o alerta do botão Franquias da Sidebar.
 *
 * Um único store por aba — quem mais usar o hook compartilha a mesma busca. Atualiza
 * na hora quando o backend avisa um tenant novo (`cadastro.novo` tipo OPERACAO),
 * a cada minuto (mudança de status, ex.: pedido de homologação) e ao voltar à aba.
 *
 * "Novas" = aguardando que este usuário ainda não viu na listagem de Franquias
 * (chave id:status, então um pedido de homologação acende de novo). Guardado em
 * localStorage só como conveniência visual — o número aguardando vem do backend.
 */

export interface OperacoesAguardando {
  pendentes: number;
  emAnalise: number;
  total: number;
  /** Aguardando que ainda não foram vistas na listagem de Franquias. */
  novas: number;
}

const STATUS_AGUARDANDO: Tenant["status"][] = ["PENDENTE", "EM_ANALISE"];
const INTERVALO_MS = 60_000;
const VAZIO: OperacoesAguardando = { pendentes: 0, emAnalise: 0, total: 0, novas: 0 };

let aguardando: Tenant[] = [];
let snapshot: OperacoesAguardando = VAZIO;
let usuarioAtual: string | null = null;
let assinantes = 0;
let timer: ReturnType<typeof setInterval> | null = null;
let carregando: Promise<void> | null = null;
const ouvintes = new Set<() => void>();

const chaveVistas = () => `td:operacoes-vistas:${usuarioAtual ?? "anon"}`;
const marca = (t: Tenant) => `${t.id}:${t.status}`;

function lerVistas(): Set<string> {
  try {
    const bruto = localStorage.getItem(chaveVistas());
    return new Set(bruto ? (JSON.parse(bruto) as string[]) : []);
  } catch {
    return new Set();
  }
}

function recalcular() {
  const vistas = lerVistas();
  const pendentes = aguardando.filter((t) => t.status === "PENDENTE").length;
  const emAnalise = aguardando.filter((t) => t.status === "EM_ANALISE").length;
  snapshot = { pendentes, emAnalise, total: pendentes + emAnalise, novas: aguardando.filter((t) => !vistas.has(marca(t))).length };
  ouvintes.forEach((fn) => fn());
}

function carregar(): Promise<void> {
  carregando ??= listFranchises({ page: 1, limit: 200 })
    .then((res) => {
      aguardando = (res.data ?? []).filter((t) => STATUS_AGUARDANDO.includes(t.status));
      recalcular();
    })
    .catch(() => { /* papel sem acesso a /master/franchises ou rede fora — mantém o último estado */ })
    .finally(() => { carregando = null; });
  return carregando;
}

const aoVoltarNaAba = () => { if (document.visibilityState === "visible") void carregar(); };

function iniciar() {
  if (assinantes++ > 0) return;
  void carregar();
  timer = setInterval(() => void carregar(), INTERVALO_MS);
  document.addEventListener("visibilitychange", aoVoltarNaAba);
}

function parar() {
  if (--assinantes > 0) return;
  if (timer) clearInterval(timer);
  timer = null;
  document.removeEventListener("visibilitychange", aoVoltarNaAba);
}

/** Chamado pela listagem de Franquias: o que está na tela deixa de ser "novo". */
export function marcarOperacoesVistas() {
  const vistas = lerVistas();
  aguardando.forEach((t) => vistas.add(marca(t)));
  try { localStorage.setItem(chaveVistas(), JSON.stringify([...vistas])); } catch { /* storage bloqueado */ }
  recalcular();
}

/** Força uma nova leitura (ex.: depois de ativar/cadastrar uma operação). */
export const recarregarOperacoesAguardando = () => carregar();

export function useOperacoesAguardando(ativo: boolean): OperacoesAguardando {
  const { user } = useAuth();

  useEffect(() => {
    if (!ativo) return;
    if (usuarioAtual !== (user?.id ?? null)) {
      usuarioAtual = user?.id ?? null;
      aguardando = [];
      recalcular();
    }
    iniciar();
    return parar;
  }, [ativo, user?.id]);

  useSocket({
    "cadastro.novo": (d: { tipo?: string }) => { if (d?.tipo === "OPERACAO") void carregar(); },
  }, ativo);

  return useSyncExternalStore(
    (fn) => { ouvintes.add(fn); return () => { ouvintes.delete(fn); }; },
    () => (ativo ? snapshot : VAZIO),
  );
}
