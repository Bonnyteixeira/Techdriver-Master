import { Armazenamento, classificarFalha, enfileirar, lerFila, processarFila } from './filaAcoesCorrida';

const memoria = (): Armazenamento & { dados: Map<string, string> } => {
  const dados = new Map<string, string>();
  return { dados, getItem: async (k) => dados.get(k) ?? null, setItem: async (k, v) => { dados.set(k, v); } };
};
const semRede = () => Object.assign(new Error('Network Error'), {});
const http = (status: number) => ({ response: { status } });

describe('T-03 — fila offline de chegar/iniciar/finalizar', () => {
  it('classifica rede, 409 (já aplicada), 4xx (recusada) e 5xx (tenta de novo)', () => {
    expect(classificarFalha(semRede())).toBe('SEM_REDE');
    expect(classificarFalha(http(409))).toBe('JA_APLICADA');
    expect(classificarFalha(http(400))).toBe('RECUSADA');
    expect(classificarFalha(http(503))).toBe('SEM_REDE');
  });

  it('persiste e não duplica a mesma ação da mesma corrida', async () => {
    const arm = memoria();
    await enfileirar(arm, { corridaId: 'c1', tipo: 'CHEGAR', payload: { lat: 1 } });
    await enfileirar(arm, { corridaId: 'c1', tipo: 'CHEGAR', payload: { lat: 2 } });
    await enfileirar(arm, { corridaId: 'c1', tipo: 'INICIAR', payload: {} });
    const fila = await lerFila(arm);
    expect(fila.map((a) => a.tipo)).toEqual(['CHEGAR', 'INICIAR']);
    expect(fila[0].payload).toEqual({ lat: 1 });
  });

  it('reenvia em ordem; 409 conta como enviada; para no primeiro sem rede', async () => {
    const arm = memoria();
    await enfileirar(arm, { corridaId: 'c1', tipo: 'CHEGAR', payload: {} });
    await enfileirar(arm, { corridaId: 'c1', tipo: 'INICIAR', payload: {} });
    await enfileirar(arm, { corridaId: 'c1', tipo: 'FINALIZAR', payload: {} });
    const executar = jest.fn()
      .mockRejectedValueOnce(http(409)) // CHEGAR já tinha chegado ao servidor
      .mockRejectedValueOnce(semRede()); // INICIAR: a rede caiu de novo
    const r = await processarFila(arm, executar);
    expect(r.enviadas.map((a) => a.tipo)).toEqual(['CHEGAR']);
    expect(r.pendentes.map((a) => a.tipo)).toEqual(['INICIAR', 'FINALIZAR']);
    expect(executar).toHaveBeenCalledTimes(2); // FINALIZAR não passou à frente
    expect((await lerFila(arm))[0].tentativas).toBe(1);

    const r2 = await processarFila(arm, jest.fn().mockResolvedValue({}));
    expect(r2.enviadas.map((a) => a.tipo)).toEqual(['INICIAR', 'FINALIZAR']);
    expect(await lerFila(arm)).toEqual([]);
  });

  it('recusa definitiva do servidor sai da fila e é reportada', async () => {
    const arm = memoria();
    await enfileirar(arm, { corridaId: 'c1', tipo: 'INICIAR', payload: { pin: '0000' } });
    const r = await processarFila(arm, jest.fn().mockRejectedValue(http(400)));
    expect(r.recusadas).toHaveLength(1);
    expect(await lerFila(arm)).toEqual([]);
  });
});
