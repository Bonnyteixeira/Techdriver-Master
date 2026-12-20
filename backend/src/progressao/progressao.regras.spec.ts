import {
  aplicarDescontoComissao, atualizarNivel, avaliarCriterios, beneficiosAtivos, cicloDe, compararComPrioridade,
  criteriosDaCategoria, decidirManutencao, mesclarPolitica, nivelPorPontos, validarPolitica, veiculoAtende,
} from './progressao.regras';
import { MetricasMotorista, POLITICA_PADRAO, StatusCategoriaMotorista } from './progressao.tipos';

const met = (o: Partial<MetricasMotorista> = {}): MetricasMotorista => ({
  corridasConcluidas: 150, nota: 4.9, avaliacoes: 100, aceitacaoPct: 90, ofertasRespondidas: 200,
  cancelamentoPct: 2, corridasAceitas: 180, diasPlataforma: 120, pontosCiclo: 0, ...o,
});
const aval = POLITICA_PADRAO.avaliacao;
const conforto = POLITICA_PADRAO.perfis.find((p) => p.id === 'CONFORTO')!;

describe('progressão — política', () => {
  it('mescla Matriz e franquia por seção inteira', () => {
    const p = mesclarPolitica(
      { avaliacao: { ...aval, carenciaCorridas: 50 } },
      { ativo: true, perfis: [{ ...conforto, minCorridas: 10 }] },
    );
    expect(p.avaliacao.carenciaCorridas).toBe(50);
    expect(p.ativo).toBe(true);
    expect(p.perfis).toHaveLength(1);
    expect(p.niveis).toEqual(POLITICA_PADRAO.niveis);
  });

  it('não altera o padrão do código ao mesclar', () => {
    const p = mesclarPolitica({ avaliacao: { ...aval, carenciaCorridas: 1 } }, null);
    p.perfis.push({ ...conforto, id: 'X' });
    expect(POLITICA_PADRAO.perfis.some((x) => x.id === 'X')).toBe(false);
    expect(POLITICA_PADRAO.avaliacao.carenciaCorridas).not.toBe(1);
  });

  it('padrão do código é válido', () => {
    expect(validarPolitica(POLITICA_PADRAO)).toEqual([]);
  });

  it('recusa níveis fora de ordem, base diferente de 0 e percentuais inválidos', () => {
    const lista = POLITICA_PADRAO.niveis.lista.map((n) => ({ ...n }));
    lista[0].pontosMin = 5;
    lista[2].pontosMin = 100;
    const erros = validarPolitica({ niveis: { ...POLITICA_PADRAO.niveis, lista }, perfis: [{ ...conforto, notaMin: 7 }] });
    expect(erros.join(' ')).toMatch(/primeiro nível/);
    expect(erros.join(' ')).toMatch(/maiores que os do nível anterior/);
    expect(erros.join(' ')).toMatch(/nota mínima/);
  });

  it('critérios da categoria: personalizado vence o perfil', () => {
    expect(criteriosDaCategoria({ perfilId: 'CONFORTO' }, POLITICA_PADRAO)?.minCorridas).toBe(conforto.minCorridas);
    expect(criteriosDaCategoria({ perfilId: 'CONFORTO', personalizado: { ...conforto, minCorridas: 7 } }, POLITICA_PADRAO)?.minCorridas).toBe(7);
    expect(criteriosDaCategoria({ perfilId: 'NAO_EXISTE' }, POLITICA_PADRAO)).toBeNull();
  });
});

describe('progressão — critérios', () => {
  it('acesso exige corridas e qualidade', () => {
    expect(avaliarCriterios(met(), conforto, aval, 'acesso').atende).toBe(true);
    expect(avaliarCriterios(met({ corridasConcluidas: 99 }), conforto, aval, 'acesso').atende).toBe(false);
    expect(avaliarCriterios(met({ nota: 4.7 }), conforto, aval, 'acesso').atende).toBe(false);
    expect(avaliarCriterios(met({ cancelamentoPct: 11 }), conforto, aval, 'acesso').atende).toBe(false);
  });

  it('manutenção ignora corridas/dias (só qualidade derruba)', () => {
    expect(avaliarCriterios(met({ corridasConcluidas: 0, diasPlataforma: 0 }), { ...conforto, diasMin: 30 }, aval, 'manutencao').atende).toBe(true);
    expect(avaliarCriterios(met({ nota: 4.5 }), conforto, aval, 'manutencao').atende).toBe(false);
  });

  it('sem amostra mínima a taxa/nota não é cobrada', () => {
    const r = avaliarCriterios(met({ nota: 3, avaliacoes: 2, cancelamentoPct: null }), conforto, aval, 'acesso');
    expect(r.atende).toBe(true);
    expect(r.itens.find((i) => i.criterio === 'NOTA')?.semAmostra).toBe(true);
    expect(r.itens.find((i) => i.criterio === 'CANCELAMENTO')?.semAmostra).toBe(true);
  });
});

describe('progressão — veículo', () => {
  const carro = { ano: 2020, marca: 'Toyota', modelo: 'Corolla', cor: 'Preto', carroceria: 'SEDAN', tipoBase: 'CARRO' };
  it('moto não atende categoria de carro e vice-versa', () => {
    expect(veiculoAtende({ ...carro, carroceria: 'MOTO', tipoBase: 'MOTO' }, 'CARRO', null).ok).toBe(false);
    expect(veiculoAtende(carro, 'MOTO', null).ok).toBe(false);
    expect(veiculoAtende(carro, 'SUV', null).ok).toBe(true);
  });
  it('ano, modelo, cor e carroceria (sem acento/maiúscula)', () => {
    const req = { anoMinimo: 2018, modelosAceitos: ['corolla', 'Civic'], coresAceitas: ['preto', 'Prata'], carroceriasAceitas: ['SEDAN'] };
    expect(veiculoAtende(carro, 'CARRO', req).ok).toBe(true);
    expect(veiculoAtende({ ...carro, ano: 2015 }, 'CARRO', req).motivos[0]).toMatch(/Ano mínimo/);
    expect(veiculoAtende({ ...carro, modelo: 'Onix', marca: 'Chevrolet' }, 'CARRO', req).ok).toBe(false);
    expect(veiculoAtende({ ...carro, cor: 'Branco' }, 'CARRO', req).ok).toBe(false);
    expect(veiculoAtende({ ...carro, cor: 'PRÉTO' }, 'CARRO', req).ok).toBe(true);
    expect(veiculoAtende({ ...carro, carroceria: 'COMPACTO' }, 'CARRO', req).ok).toBe(false);
  });
});

describe('progressão — manutenção com carência', () => {
  const base = { status: StatusCategoriaMotorista.ATIVA, ehEntrada: false, fixada: false, atendeManutencao: true, corridasDesdeAviso: 0, carenciaCorridas: 80 };
  it('ATIVA ok → mantém; ATIVA abaixo → aviso', () => {
    expect(decidirManutencao(base)).toBe('MANTER');
    expect(decidirManutencao({ ...base, atendeManutencao: false })).toBe('AVISAR');
  });
  it('AVISO recupera, aguarda a carência e rebaixa ao fim dela', () => {
    const aviso = { ...base, status: StatusCategoriaMotorista.AVISO };
    expect(decidirManutencao(aviso)).toBe('RECUPERAR');
    expect(decidirManutencao({ ...aviso, atendeManutencao: false, corridasDesdeAviso: 79 })).toBe('MANTER');
    expect(decidirManutencao({ ...aviso, atendeManutencao: false, corridasDesdeAviso: 80 })).toBe('REBAIXAR');
  });
  it('entrada e fixada nunca rebaixam', () => {
    expect(decidirManutencao({ ...base, ehEntrada: true, atendeManutencao: false })).toBe('MANTER');
    expect(decidirManutencao({ ...base, fixada: true, status: StatusCategoriaMotorista.AVISO, atendeManutencao: false, corridasDesdeAviso: 999 })).toBe('RECUPERAR');
  });
});

describe('progressão — níveis', () => {
  const niveis = POLITICA_PADRAO.niveis;
  it('ciclo trimestral alinhado ao calendário', () => {
    expect(cicloDe('2026-02-15', 3)).toEqual({ inicio: '2026-01-01', fim: '2026-03-31', fimProximo: '2026-06-30' });
    expect(cicloDe('2026-12-19', 3)).toEqual({ inicio: '2026-10-01', fim: '2026-12-31', fimProximo: '2027-03-31' });
    expect(cicloDe('2028-02-10', 1)).toEqual({ inicio: '2028-02-01', fim: '2028-02-29', fimProximo: '2028-03-31' });
  });
  it('nível por pontos', () => {
    expect(nivelPorPontos(0, niveis).codigo).toBe('BRONZE');
    expect(nivelPorPontos(300, niveis).codigo).toBe('PRATA');
    expect(nivelPorPontos(5000, niveis).codigo).toBe('DIAMANTE');
  });
  it('sobe na hora com garantia até o fim do próximo ciclo; só cai depois da garantia', () => {
    const subiu = atualizarNivel({ atual: 'BRONZE', garantidoAte: null, conquistado: nivelPorPontos(900, niveis), hoje: '2026-02-01', fimProximoCiclo: '2026-06-30', niveis });
    expect(subiu).toEqual({ codigo: 'OURO', garantidoAte: '2026-06-30', mudanca: 'SUBIU' });
    const garantido = atualizarNivel({ atual: 'OURO', garantidoAte: '2026-06-30', conquistado: nivelPorPontos(10, niveis), hoje: '2026-05-10', fimProximoCiclo: '2026-09-30', niveis });
    expect(garantido).toEqual({ codigo: 'OURO', garantidoAte: '2026-06-30', mudanca: null });
    const caiu = atualizarNivel({ atual: 'OURO', garantidoAte: '2026-06-30', conquistado: nivelPorPontos(350, niveis), hoje: '2026-07-01', fimProximoCiclo: '2026-12-31', niveis });
    expect(caiu).toEqual({ codigo: 'PRATA', garantidoAte: '2026-12-31', mudanca: 'CAIU' });
  });
  it('reconquistar o mesmo nível estende a garantia', () => {
    const r = atualizarNivel({ atual: 'PRATA', garantidoAte: '2026-06-30', conquistado: nivelPorPontos(320, niveis), hoje: '2026-05-01', fimProximoCiclo: '2026-09-30', niveis });
    expect(r).toEqual({ codigo: 'PRATA', garantidoAte: '2026-09-30', mudanca: null });
  });
  it('benefícios pausam fora da faixa de qualidade do nível', () => {
    const ouro = niveis.lista.find((n) => n.codigo === 'OURO')!;
    expect(beneficiosAtivos(ouro, met(), aval).ativos).toBe(true);
    const r = beneficiosAtivos(ouro, met({ aceitacaoPct: 40 }), aval);
    expect(r.ativos).toBe(false);
    expect(r.motivo).toMatch(/aceitação abaixo de/);
  });
});

describe('progressão — despacho e comissão', () => {
  it('prioridade só desempata dentro da tolerância', () => {
    expect(compararComPrioridade({ distanciaKm: 1.5, prioridade: 2 }, { distanciaKm: 1.0, prioridade: 0 }, 1)).toBeLessThan(0);
    expect(compararComPrioridade({ distanciaKm: 3, prioridade: 2 }, { distanciaKm: 1.0, prioridade: 0 }, 1)).toBeGreaterThan(0);
    expect(compararComPrioridade({ distanciaKm: null, prioridade: 2 }, { distanciaKm: 5, prioridade: 0 }, 1)).toBeGreaterThan(0);
  });
  it('desconto de comissão em pontos percentuais, nunca negativo', () => {
    expect(aplicarDescontoComissao(100, 20, 3)).toEqual({ percentual: 17, comissao: 17, valorMotorista: 83 });
    expect(aplicarDescontoComissao(50, 2, 5)).toEqual({ percentual: 0, comissao: 0, valorMotorista: 50 });
  });
});
