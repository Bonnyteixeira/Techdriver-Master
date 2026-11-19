// F5-09 / PRD mobile §14.3 — durante a corrida ativa o mapa ocupa 100% da
// tela; o card da etapa fica por cima do rodapé e pode ser recolhido numa
// barra fina para liberar o mapa. Regras puras (testáveis sem React Native).

export type FaseCorridaMotorista = 'en_route' | 'arrived' | 'waiting' | 'parada' | 'in_progress' | 'finish';

const TITULOS: Record<FaseCorridaMotorista, string> = {
  en_route: 'A caminho do embarque',
  arrived: 'No local de embarque',
  waiting: 'Aguardando o passageiro',
  parada: 'Parada no trajeto',
  in_progress: 'Corrida em andamento',
  finish: 'Chegou ao destino — finalize',
};

export function tituloDaFase(fase: string): string {
  return TITULOS[fase as FaseCorridaMotorista] ?? 'Corrida em andamento';
}

/**
 * Estado do card ao mudar de fase. Pedido do dono (2026-11-18): quando a
 * corrida COMEÇA ('in_progress') o card some sozinho e o mapa fica em tela
 * cheia (barra fina "▲ Mostrar" para reabrir). Qualquer outra fase nova reabre
 * o card (há uma ação nova a fazer — Cheguei, Iniciar, Finalizar); na mesma
 * fase vale a escolha do motorista.
 */
export function recolhidoAposMudanca(faseAnterior: string | null, faseAtual: string, recolhidoAtual: boolean): boolean {
  const faseNova = faseAnterior !== faseAtual;
  if (faseNova && faseAtual === 'in_progress') return true;
  if (faseAnterior !== null && faseNova) return false;
  return recolhidoAtual;
}
