// P0-22 / EST-03 — o app passa a distinguir "nenhum motorista encontrado"
// (fim da janela de despacho, CancelamentoMotivo.MOTORISTA_NAO_ENCONTRADO)
// dos demais cancelamentos. Lógica pura (sem React) para ser testável no
// jest-expo; usada por RideTrackingScreen, NoDriverFoundScreen e pelo toque
// no push (usePushNotifications).

export const MOTIVO_SEM_MOTORISTA = 'MOTORISTA_NAO_ENCONTRADO';

export type DestinoCancelamento =
  | { tipo: 'SEM_MOTORISTA' }
  | { tipo: 'HOME'; aviso: string | null };

// Texto mostrado ao passageiro quando a corrida foi cancelada por outra
// pessoa/regra (o próprio cancelamento dele não gera aviso).
const AVISO_POR_MOTIVO: Record<string, string> = {
  MOTORISTA_CANCELOU: 'O motorista cancelou a corrida. Nenhuma cobrança foi mantida — você pode solicitar de novo.',
  TEMPO_ESGOTADO: 'O tempo da solicitação se esgotou. Você pode solicitar de novo.',
  PROBLEMA_TECNICO: 'Tivemos um problema técnico e a corrida foi cancelada. Você pode solicitar de novo.',
  PASSAGEIRO_AUSENTE: 'A corrida foi cancelada porque o motorista não encontrou você no embarque.',
  FRANQUIA_SUSPENSA: 'A operação da sua cidade está temporariamente indisponível.',
  REJEITADA_OPERACIONALMENTE: 'A operação não aprovou esta corrida.',
};

export function destinoAposCancelamento(motivo: string | null | undefined): DestinoCancelamento {
  if (motivo === MOTIVO_SEM_MOTORISTA) return { tipo: 'SEM_MOTORISTA' };
  if (!motivo || motivo === 'PASSAGEIRO_CANCELOU') return { tipo: 'HOME', aviso: null };
  return { tipo: 'HOME', aviso: AVISO_POR_MOTIVO[motivo] ?? 'A corrida foi cancelada.' };
}

// Toque no push do passageiro: NO_DRIVER_FOUND abre a tela dedicada (tentar
// de novo); o resto segue o detalhe da notificação (comportamento anterior).
export function rotaDoPushPassageiro(data: Record<string, unknown> | null | undefined): { corridaId: string } | null {
  if (data?.type !== 'NO_DRIVER_FOUND') return null;
  const corridaId = typeof data.rideId === 'string' ? data.rideId : null;
  return corridaId ? { corridaId } : null;
}

type Ponto = { address: string; lat: number; lng: number };

export interface CorridaParaRepetir {
  origemEndereco?: string | null;
  origemLat?: number | string | null;
  origemLng?: number | string | null;
  destinoEndereco?: string | null;
  destinoLat?: number | string | null;
  destinoLng?: number | string | null;
  paradas?: { endereco: string; lat: number | null; lng: number | null }[] | null;
  categoriaId?: string | null;
}

// Mesmos campos de RideRequestPrefillParams (RideRequestScreen) — o
// "Tentar de novo" leva o passageiro direto à cotação com a mesma rota.
export function prefillParaTentarDeNovo(c: CorridaParaRepetir | null | undefined): {
  prefillOrigin?: Ponto; prefillDestination: Ponto; prefillStops: Ponto[]; prefillCategoriaId?: string;
} | null {
  if (!c || c.destinoLat == null || c.destinoLng == null) return null;
  return {
    prefillOrigin: c.origemLat != null && c.origemLng != null
      ? { address: c.origemEndereco ?? '', lat: Number(c.origemLat), lng: Number(c.origemLng) }
      : undefined,
    prefillDestination: { address: c.destinoEndereco ?? '', lat: Number(c.destinoLat), lng: Number(c.destinoLng) },
    prefillStops: (c.paradas ?? [])
      .filter((p) => p.lat != null && p.lng != null)
      .map((p) => ({ address: p.endereco, lat: Number(p.lat), lng: Number(p.lng) })),
    prefillCategoriaId: c.categoriaId ?? undefined,
  };
}
