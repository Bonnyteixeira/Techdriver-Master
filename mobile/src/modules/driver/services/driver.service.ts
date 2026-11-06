import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

export type MotoristaOnlineStatus = 'ONLINE' | 'OFFLINE' | 'BUSY';

// DOC-11 — este service tinha acceptRide/startRide/completeRide
// (/rides/:id/accept|start|complete), getChargingModel e documentos
// (/drivers/me/...) e perfil/conta (/driver/profile, /driver/account): rotas
// que não existem no backend e nenhuma tela chamava. O ciclo da corrida vive
// em rideLifecycle.service.ts / rideOffer.service.ts (rotas /corridas/...),
// perfil e documentos nos services próprios.
export const driverService = {
  // POST /motoristas/:id/status — persiste o status real e (no backend)
  // abre/fecha a sessão que alimenta o card "Tempo Online" do Histórico.
  async setOnlineStatus(motoristaId: string, status: MotoristaOnlineStatus): Promise<void> {
    await api.post(Endpoints.MOTORISTA_STATUS(motoristaId), { status });
  },
};
