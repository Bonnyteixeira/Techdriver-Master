import { useEffect, useSyncExternalStore } from "react";
import { estatisticasMotoristas, listarMotoristas } from "../services/motoristas.service";
import { listarPassageiros } from "../services/passageiros.service";
import { useAuth } from "../contexts/AuthContext";
import { useSocket } from "./useSocket";

/**
 * Alerta dos botões Motoristas e Passageiros da Sidebar (mesmo visual do alerta
 * de Franquias, hooks/useOperacoesAguardando):
 *  - `novos`: cadastrados desde a última vez que este usuário abriu a listagem
 *    (acende o pulso);
 *  - `pendentes` (só motorista): aguardando o admin conferir os documentos e
 *    liberar — mesma contagem do card "Motoristas Pendentes" do Dashboard
 *    (`/motoristas/stats`). Fica no contador até o motorista ser liberado.
 *
 * A API já escopa por tenant: franquia vê só os próprios cadastros, a Matriz vê a
 * rede. Atualiza na hora com `cadastro.novo` (todos os caminhos de cadastro — painel,
 * app, Central de Atendimento), a cada minuto e ao voltar para a aba.
 *
 * "Visto até" fica em localStorage por usuário — conveniência visual; a lista de
 * cadastros vem do backend. No primeiro uso começa em "agora", para não acender
 * com todo o histórico.
 */

export type TipoCadastro = "MOTORISTA" | "PASSAGEIRO";

/** Lê a 1ª página (ordenada por created_at DESC no backend); acima disso o badge mostra "50+". */
const LIMITE = 50;
const INTERVALO_MS = 60_000;

export interface CadastrosAlerta { novos: number; pendentes: number }
const ZERO: CadastrosAlerta = { novos: 0, pendentes: 0 };

type Leitura = { recentes: { createdAt: string }[]; pendentes: number };
const buscar: Record<TipoCadastro, () => Promise<Leitura>> = {
  MOTORISTA: () =>
    Promise.all([listarMotoristas({ page: 1, limit: LIMITE }), estatisticasMotoristas()])
      .then(([lista, stats]) => ({ recentes: lista.data ?? [], pendentes: Number(stats?.pendentes ?? 0) })),
  PASSAGEIRO: () =>
    listarPassageiros({ page: 1, limit: LIMITE }).then((r) => ({ recentes: r.data ?? [], pendentes: 0 })),
};

interface Estado { leitura: Leitura; snapshot: CadastrosAlerta; carregando: Promise<void> | null }
const estados: Record<TipoCadastro, Estado> = {
  MOTORISTA: { leitura: { recentes: [], pendentes: 0 }, snapshot: ZERO, carregando: null },
  PASSAGEIRO: { leitura: { recentes: [], pendentes: 0 }, snapshot: ZERO, carregando: null },
};
let usuarioAtual: string | null = null;
let assinantes = 0;
let timer: ReturnType<typeof setInterval> | null = null;
const ouvintes = new Set<() => void>();

const chave = (tipo: TipoCadastro) => `td:cadastros-vistos:${tipo}:${usuarioAtual ?? "anon"}`;

function vistoAte(tipo: TipoCadastro): number {
  try {
    const bruto = localStorage.getItem(chave(tipo));
    if (bruto) return Number(bruto);
    const agora = Date.now();
    localStorage.setItem(chave(tipo), String(agora));
    return agora;
  } catch {
    return Date.now();
  }
}

function recalcular(tipo: TipoCadastro) {
  const limite = vistoAte(tipo);
  const e = estados[tipo];
  e.snapshot = {
    novos: e.leitura.recentes.filter((c) => new Date(c.createdAt).getTime() > limite).length,
    pendentes: e.leitura.pendentes,
  };
  ouvintes.forEach((fn) => fn());
}

function carregar(tipo: TipoCadastro): Promise<void> {
  const e = estados[tipo];
  e.carregando ??= buscar[tipo]()
    .then((leitura) => { e.leitura = leitura; recalcular(tipo); })
    .catch(() => { /* sem acesso ao módulo ou rede fora — mantém o último estado */ })
    .finally(() => { e.carregando = null; });
  return e.carregando;
}

const tipos = Object.keys(estados) as TipoCadastro[];
const carregarTodos = () => tipos.forEach((t) => void carregar(t));
const aoVoltarNaAba = () => { if (document.visibilityState === "visible") carregarTodos(); };

function iniciar() {
  if (assinantes++ > 0) return;
  carregarTodos();
  timer = setInterval(carregarTodos, INTERVALO_MS);
  document.addEventListener("visibilitychange", aoVoltarNaAba);
}

function parar() {
  if (--assinantes > 0) return;
  if (timer) clearInterval(timer);
  timer = null;
  document.removeEventListener("visibilitychange", aoVoltarNaAba);
}

/** Chamado pelas listagens de Motoristas/Passageiros: o pulso apaga e o contador
 *  de pendentes é relido (pega uma liberação feita na tela de detalhes). */
export function marcarCadastrosVistos(tipo: TipoCadastro) {
  try { localStorage.setItem(chave(tipo), String(Date.now())); } catch { /* storage bloqueado */ }
  recalcular(tipo);
  if (assinantes > 0) void carregar(tipo);
}

/** Alerta por tipo (só busca os tipos com `ativo`). */
export function useCadastrosNaoVistos(ativo: Record<TipoCadastro, boolean>): Record<TipoCadastro, CadastrosAlerta> {
  const { user } = useAuth();
  const algum = ativo.MOTORISTA || ativo.PASSAGEIRO;

  useEffect(() => {
    if (!algum) return;
    if (usuarioAtual !== (user?.id ?? null)) {
      usuarioAtual = user?.id ?? null;
      tipos.forEach((t) => { estados[t].leitura = { recentes: [], pendentes: 0 }; recalcular(t); });
    }
    iniciar();
    return parar;
  }, [algum, user?.id]);

  useSocket({
    "cadastro.novo": (d: { tipo?: string }) => {
      if (d?.tipo === "MOTORISTA" || d?.tipo === "PASSAGEIRO") void carregar(d.tipo);
    },
  }, algum);

  const motoristas = useSyncExternalStore(
    (fn) => { ouvintes.add(fn); return () => { ouvintes.delete(fn); }; },
    () => (ativo.MOTORISTA ? estados.MOTORISTA.snapshot : ZERO),
  );
  const passageiros = useSyncExternalStore(
    (fn) => { ouvintes.add(fn); return () => { ouvintes.delete(fn); }; },
    () => (ativo.PASSAGEIRO ? estados.PASSAGEIRO.snapshot : ZERO),
  );
  return { MOTORISTA: motoristas, PASSAGEIRO: passageiros };
}

export const LIMITE_CADASTROS_NAO_VISTOS = LIMITE;
