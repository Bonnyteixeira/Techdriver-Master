import { useEffect } from 'react';
import { connectSocket, getSocket } from '@core/api/socket';

export type UrbanUpdatedResource = 'strategic_point' | 'urban_event' | 'geofence';
interface UrbanUpdatedEvent { resource: UrbanUpdatedResource; id: string }

// Reflete em tempo real as mudanças feitas no Painel Master (BR-CIU-008) —
// escuta `urban.updated` (emitido por GeofencesService/UrbanIntelligenceService
// ao criar/editar/excluir Zona/Área Operacional/Ponto Estratégico/Evento) e
// invalida só o cache da aba correspondente, sem polling. O socket já entra
// automaticamente na sala `tenant:<id>` no handshake (EventsGateway.handleConnection)
// e eventos de rede (tenantId null) chegam via broadcastGlobal — nenhum
// `.emit('join')` extra é necessário aqui, diferente de useRideSocket.
export function useUrbanUpdates(onUpdate: (resource: UrbanUpdatedResource) => void) {
  useEffect(() => {
    const socket = getSocket();
    connectSocket();

    const handler = (evt: UrbanUpdatedEvent) => onUpdate(evt.resource);
    socket.on('urban.updated', handler);

    return () => {
      socket.off('urban.updated', handler);
    };
  }, [onUpdate]);
}
