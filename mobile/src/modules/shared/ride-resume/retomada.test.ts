import { Routes } from '@navigation/routes';
import { decidirRetomada } from './retomada';
import { rotaDaCorridaPassageiro } from '@modules/passenger/rides/rotaDaCorrida';
import { SalasDaCorrida } from '@core/api/salasDaCorrida';

describe('P0-19 — retomada da corrida ativa e reconexão', () => {
  describe('rotaDaCorridaPassageiro (EST-06: passageiro nunca preso na busca)', () => {
    it('todo status depois da busca leva para fora de RideTrackingScreen', () => {
      expect(rotaDaCorridaPassageiro('BUSCANDO_MOTORISTA')).toBe(Routes.PASSENGER_RIDE_TRACKING);
      for (const st of ['MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO']) {
        expect(rotaDaCorridaPassageiro(st)).toBe(Routes.PASSENGER_RIDE_ACTIVE);
      }
      expect(rotaDaCorridaPassageiro('FINALIZADA')).toBe(Routes.PASSENGER_RIDE_COMPLETED);
      expect(rotaDaCorridaPassageiro('CANCELADA')).toBe(Routes.PASSENGER_HOME);
      expect(rotaDaCorridaPassageiro(undefined)).toBeNull();
    });
  });

  describe('decidirRetomada (ActiveRideResumeGate)', () => {
    it('passageiro na Home com corrida em andamento volta para a corrida', () => {
      expect(decidirRetomada({ corridaId: 'c1', status: 'EM_ANDAMENTO', papel: 'PASSAGEIRO' }, Routes.PASSENGER_HOME))
        .toEqual({ rota: Routes.PASSENGER_RIDE_ACTIVE, params: { corridaId: 'c1' } });
      expect(decidirRetomada({ corridaId: 'c1', status: 'BUSCANDO_MOTORISTA', papel: 'PASSAGEIRO' }, Routes.PASSENGER_HOME))
        .toEqual({ rota: Routes.PASSENGER_RIDE_TRACKING, params: { corridaId: 'c1' } });
    });

    it('motorista volta para o ciclo da corrida', () => {
      expect(decidirRetomada({ corridaId: 'c1', status: 'MOTORISTA_CHEGOU', papel: 'MOTORISTA' }, Routes.DRIVER_HOME))
        .toEqual({ rota: Routes.DRIVER_RIDE_ACTIVE });
    });

    it('não mexe em quem já está na corrida, no SOS, ou sem corrida', () => {
      expect(decidirRetomada({ corridaId: 'c1', status: 'EM_ANDAMENTO', papel: 'PASSAGEIRO' }, Routes.PASSENGER_RIDE_ACTIVE)).toBeNull();
      expect(decidirRetomada({ corridaId: 'c1', status: 'EM_ANDAMENTO', papel: 'PASSAGEIRO' }, Routes.PASSENGER_SOS)).toBeNull();
      expect(decidirRetomada(null, Routes.PASSENGER_HOME)).toBeNull();
    });
  });

  describe('SalasDaCorrida (F5-22: volta às salas depois de reconectar)', () => {
    it('reentra em toda sala ainda em uso a cada reconexão', () => {
      const emitir = jest.fn();
      const salas = new SalasDaCorrida(emitir);
      salas.entrar('r1');
      salas.entrar('r2');
      salas.sair('r2');
      emitir.mockClear();
      salas.reentrarTodas();
      expect(emitir.mock.calls).toEqual([['ride.join', { rideId: 'r1' }]]);
    });

    it('troca de fase com duas telas da mesma corrida não sai da sala antes da hora', () => {
      const emitir = jest.fn();
      const salas = new SalasDaCorrida(emitir);
      salas.entrar('r1'); // tela da fase nova monta
      salas.entrar('r1');
      salas.sair('r1'); // tela da fase antiga desmonta
      expect(emitir).not.toHaveBeenCalledWith('ride.leave', expect.anything());
      salas.sair('r1');
      expect(emitir).toHaveBeenLastCalledWith('ride.leave', { rideId: 'r1' });
      expect(salas.ativas()).toEqual([]);
      salas.sair('r1'); // sair a mais não emite nada
      expect(emitir).toHaveBeenCalledTimes(2);
    });
  });
});

describe('P0-19 + Etapa 2 — retomada com pagamento pendente', () => {
  it('AGUARDANDO_PAGAMENTO volta para a busca (que leva à falha de pagamento), sem tirar o passageiro das telas de pagamento', () => {
    const ativa = { corridaId: 'c1', status: 'AGUARDANDO_PAGAMENTO', papel: 'PASSAGEIRO' as const };
    expect(decidirRetomada(ativa, Routes.PASSENGER_HOME)).toEqual({ rota: Routes.PASSENGER_RIDE_TRACKING, params: { corridaId: 'c1' } });
    expect(decidirRetomada(ativa, Routes.PASSENGER_PAYMENT_FAILED)).toBeNull();
  });
});
