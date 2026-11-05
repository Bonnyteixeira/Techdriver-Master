import { resumoAtributos, atributosDetalhados } from './categoryAttributes';

// RN-077 / TELA-15 — capacidade, bagagem e pet da categoria no app.
describe('RN-077 — atributos da categoria', () => {
  it('resumo do card: só o que a franquia informou', () => {
    expect(resumoAtributos({ maxPassengers: 4, maxLuggage: 2, allowsPets: true })).toBe('4 lugares · Pet');
    expect(resumoAtributos({ maxPassengers: 1, maxLuggage: null, allowsPets: false })).toBe('1 lugar');
    expect(resumoAtributos({ maxPassengers: null, maxLuggage: null, allowsPets: false })).toBeNull();
    expect(resumoAtributos({})).toBeNull();
  });

  it('detalhe: bagagem 0 é "sem espaço", não informado some; pet e agendamento sempre aparecem', () => {
    expect(atributosDetalhados({ maxPassengers: 4, maxLuggage: 0, allowsPets: false, allowsScheduling: true })).toEqual([
      { rotulo: 'Passageiros', valor: 'até 4' },
      { rotulo: 'Bagagens', valor: 'Sem espaço para bagagem' },
      { rotulo: 'Pet', valor: 'Não aceita' },
      { rotulo: 'Agendamento', valor: 'Disponível' },
    ]);
    expect(atributosDetalhados({ maxPassengers: null, maxLuggage: null, allowsPets: true, allowsScheduling: false }).map((a) => a.rotulo))
      .toEqual(['Pet', 'Agendamento']);
  });
});
