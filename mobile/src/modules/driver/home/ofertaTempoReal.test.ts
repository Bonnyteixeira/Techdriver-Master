import { EventEmitter } from 'events';
import { assinarOfertasEmTempoReal } from './ofertaTempoReal';

describe('COMP-F4-03 — oferta por WS', () => {
  it('ride.offer com corridaId dispara a busca da oferta; payload inválido é ignorado; desassina', () => {
    const socket = new EventEmitter();
    const aoReceber = jest.fn();
    const parar = assinarOfertasEmTempoReal(socket, aoReceber);
    socket.emit('ride.offer', { corridaId: 'c1' });
    socket.emit('ride.offer', { outro: 1 });
    expect(aoReceber).toHaveBeenCalledTimes(1);
    expect(aoReceber).toHaveBeenCalledWith('c1');
    parar();
    socket.emit('ride.offer', { corridaId: 'c2' });
    expect(aoReceber).toHaveBeenCalledTimes(1);
  });
});
