import { Routes } from '@navigation/routes';

// P0-19 / EST-06 — para qual tela do passageiro cada status da corrida leva.
// Antes cada tela tratava só os status "da vez": RideTrackingScreen olhava só
// MOTORISTA_ACEITO/A_CAMINHO e prendia o passageiro na busca se o poll já
// visse MOTORISTA_CHEGOU, EM_ANDAMENTO ou FINALIZADA (app em segundo plano,
// rede lenta, motorista rápido). Um mapa único, usado pelas telas e pela
// retomada ao abrir o app (ActiveRideResumeGate).

export type RotaCorridaPassageiro =
  | typeof Routes.PASSENGER_RIDE_TRACKING
  | typeof Routes.PASSENGER_RIDE_ACTIVE
  | typeof Routes.PASSENGER_RIDE_COMPLETED
  | typeof Routes.PASSENGER_HOME;

export function rotaDaCorridaPassageiro(status: string | null | undefined): RotaCorridaPassageiro | null {
  switch (status) {
    case 'SOLICITADA':
    // Etapa 2 — cartão recusado/Pix pendente: a tela de busca leva à falha
    // de pagamento (nova tentativa na mesma corrida).
    case 'AGUARDANDO_PAGAMENTO':
    case 'BUSCANDO_MOTORISTA':
      return Routes.PASSENGER_RIDE_TRACKING;
    case 'MOTORISTA_ACEITO':
    case 'MOTORISTA_A_CAMINHO':
    case 'MOTORISTA_CHEGOU':
    case 'EM_ANDAMENTO':
      return Routes.PASSENGER_RIDE_ACTIVE;
    case 'FINALIZADA':
      return Routes.PASSENGER_RIDE_COMPLETED;
    case 'CANCELADA':
      return Routes.PASSENGER_HOME;
    default:
      return null;
  }
}
