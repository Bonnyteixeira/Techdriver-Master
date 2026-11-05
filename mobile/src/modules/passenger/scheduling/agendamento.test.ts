jest.mock('@core/api/axios', () => ({ api: { get: jest.fn(), post: jest.fn(), delete: jest.fn() } }));

import { api } from '@core/api/axios';
import {
  agendamentoService, diasDisponiveis, horariosDoDia, montarAgendadoPara, mensagemErroAgendamento,
  ordenarAgendamentos, rotuloQuando, AgendamentoDto,
} from './agendamento';

// RN-078 / TELA-13 e TELA-14 — agendamento pelo passageiro no app.
describe('RN-078 — agendamento pelo passageiro (app)', () => {
  const agora = new Date(2026, 10, 5, 14, 7); // 05/11/2026 14:07 local

  it('oferece hoje + 6 dias, com rótulos Hoje/Amanhã', () => {
    const dias = diasDisponiveis(agora);
    expect(dias).toHaveLength(7);
    expect(dias[0].rotulo).toBe('Hoje');
    expect(dias[1].rotulo).toBe('Amanhã');
    expect(dias[0].chave).toBe('2026-11-05');
    expect(dias[6].chave).toBe('2026-11-11');
  });

  it('não oferece horário antes de agora + antecedência (de 15 em 15 min)', () => {
    const hoje = horariosDoDia(diasDisponiveis(agora)[0].dia, agora, 30);
    expect(hoje[0].rotulo).toBe('14:45'); // 14:07 + 30 = 14:37 → próximo passo 14:45
    expect(hoje[hoje.length - 1].rotulo).toBe('23:45');
    const amanha = horariosDoDia(diasDisponiveis(agora)[1].dia, agora, 30);
    expect(amanha).toHaveLength(96);
    expect(amanha[0].rotulo).toBe('00:00');
  });

  it('o mesmo instante ISO vai na estimativa e no agendamento', () => {
    const iso = montarAgendadoPara(diasDisponiveis(agora)[1].dia, 9, 30);
    expect(new Date(iso).getTime()).toBe(new Date(2026, 10, 6, 9, 30).getTime());
    expect(iso).toMatch(/Z$/);
  });

  it('mensagens de erro: código do servidor, antecedência com a mensagem dele e fallback', () => {
    const erro = (data: unknown) => ({ response: { data } });
    expect(mensagemErroAgendamento(erro({ code: 'CATEGORIA_NAO_AGENDAVEL', message: 'x' }))).toMatch(/não aceita agendamento/);
    expect(mensagemErroAgendamento(erro({ code: 'AGENDAMENTO_ANTECEDENCIA', message: 'Agende com pelo menos 60 minutos de antecedência.' })))
      .toBe('Agende com pelo menos 60 minutos de antecedência.');
    expect(mensagemErroAgendamento(erro({ code: 'AGENDAMENTO_DESATIVADO' }))).toMatch(/não está aceitando/);
    expect(mensagemErroAgendamento(erro({ message: ['agendadoPara must be a valid ISO 8601 date string'] }))).toMatch(/ISO 8601/);
    expect(mensagemErroAgendamento(new Error('rede'))).toMatch(/Não foi possível agendar/);
  });

  it('lista: próximos primeiro (do mais cedo), encerrados depois', () => {
    const base: Omit<AgendamentoDto, 'id' | 'status' | 'agendadoPara'> = {
      data: '2026-11-06', hora: '10:00', origem: 'A', destino: 'B', paradas: [], categoriaId: null, categoria: null,
      pagamentoMetodo: null, valorCotado: null, corridaId: null, podeCancelar: false,
    };
    const l: AgendamentoDto[] = [
      { ...base, id: '1', status: 'CANCELADA', agendadoPara: '2026-11-07T13:00:00.000Z' },
      { ...base, id: '2', status: 'AGENDADA', agendadoPara: '2026-11-08T13:00:00.000Z' },
      { ...base, id: '3', status: 'AGENDADA', agendadoPara: '2026-11-06T13:00:00.000Z' },
    ];
    expect(ordenarAgendamentos(l).map((a) => a.id)).toEqual(['3', '2', '1']);
    expect(rotuloQuando({ agendadoPara: null, data: '2026-11-06', hora: '10:00:00' })).toBe('06/11/2026 às 10:00');
  });

  it('chama as rotas do próprio passageiro', async () => {
    (api.get as jest.Mock).mockResolvedValue({ data: { data: [] } });
    (api.delete as jest.Mock).mockResolvedValue({ data: { data: { id: 'a1' } } });
    await agendamentoService.listar();
    await agendamentoService.cancelar('a1');
    expect(api.get).toHaveBeenCalledWith('/corridas/agendadas/minhas');
    expect(api.delete).toHaveBeenCalledWith('/corridas/agendadas/minhas/a1');
  });
});
