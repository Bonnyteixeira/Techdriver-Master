import { Routes } from '@navigation/routes';
import { rotaDaCorridaPassageiro } from '@modules/passenger/rides/rotaDaCorrida';

// P0-19 / RN-073 / TELA-30 — decisão pura da retomada ao abrir o app: dado o
// que o servidor diz (GET /corridas/minha-ativa) e a tela atual, para onde ir.
// Nunca tira o usuário de uma tela da própria corrida (nem de outra que ele
// abriu de propósito por cima dela, como SOS ou chat).

export interface CorridaAtiva {
  corridaId: string;
  status: string;
  papel: 'PASSAGEIRO' | 'MOTORISTA';
}

// Telas em que o usuário já está "dentro" da corrida — não redireciona.
const TELAS_DA_CORRIDA = new Set<string>([
  Routes.PASSENGER_RIDE_TRACKING, Routes.PASSENGER_RIDE_ACTIVE, Routes.PASSENGER_RIDE_COMPLETED,
  Routes.PASSENGER_SOS, Routes.DRIVER_SOS, Routes.DRIVER_RIDE_ACTIVE,
  Routes.PASSENGER_RIDE_CHAT, Routes.DRIVER_RIDE_CHAT,
  // Etapa 2 — pagamento da corrida (AGUARDANDO_PAGAMENTO): o passageiro está
  // resolvendo o pagamento, a retomada não o tira dali.
  Routes.PASSENGER_PAYMENT_FAILED, Routes.PASSENGER_PIX_PAYMENT, Routes.PASSENGER_PIX_EXPIRED,
]);

export function decidirRetomada(
  ativa: CorridaAtiva | null,
  rotaAtual: string | undefined,
): { rota: string; params?: Record<string, unknown> } | null {
  if (!ativa || (rotaAtual && TELAS_DA_CORRIDA.has(rotaAtual))) return null;
  if (ativa.papel === 'MOTORISTA') return { rota: Routes.DRIVER_RIDE_ACTIVE };
  const rota = rotaDaCorridaPassageiro(ativa.status);
  if (rota !== Routes.PASSENGER_RIDE_TRACKING && rota !== Routes.PASSENGER_RIDE_ACTIVE) return null;
  return { rota, params: { corridaId: ativa.corridaId } };
}
