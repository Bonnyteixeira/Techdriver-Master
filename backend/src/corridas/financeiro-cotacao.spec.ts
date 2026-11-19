import { getRepositoryToken } from '@nestjs/typeorm';
import { montarComMocks } from '../../test/unit/fabrica-de-mocks';
import { CorridasService } from './corridas.service';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { TrackingService } from '../tracking/tracking.service';
import { CategoryPricingEngine } from '../pricing-engine/category-pricing.engine';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { SettingsService } from '../settings/settings.service';
import { CotacaoService } from './cotacao/cotacao.service';

// RN-041 — achado no teste de ponta a ponta no aparelho (2026-11-18): o
// passageiro confirmou R$ 14,20 (cotação pela rota real) e, depois do aceite,
// a tela da corrida mostrava "Valor estimado: R$ 12,20" — a visão recalculava
// a tarifa em linha reta em vez de usar o preço travado na cotação.
describe('RN-041 — telas da corrida usam o preço travado na cotação', () => {
  const corrida = (over: Partial<Corrida> = {}): Corrida => ({
    id: 'c1', tenantId: 't1', passageiroId: 'p1', motoristaId: 'm1', status: CorridaStatus.MOTORISTA_ACEITO,
    origemEndereco: 'A', destinoEndereco: 'B', origemLat: -21.16, origemLng: -48.96, destinoLat: -21.13, destinoLng: -48.97,
    exigePinEmbarque: false, exigeCodigoEmbarque: false, paradas: null, serviceOptionIds: null, veiculoId: null as any,
    cotacaoId: 'q1', valorCotado: 14.2 as any,
    ...over,
  } as Corrida);

  async function montar(c: Corrida, cotacao: any) {
    const { servico, mock } = await montarComMocks(CorridasService);
    mock(getRepositoryToken(Corrida)).findOne.mockResolvedValue(c);
    mock(getRepositoryToken(Motorista)).findOne.mockResolvedValue({ id: 'm1', userId: 'u-mot', tenantId: 't1', name: 'M', rating: 5, totalRides: 1 });
    mock(getRepositoryToken(Passageiro)).findOne.mockResolvedValue({ id: 'p1', userId: 'u-pas', name: 'Ana', rating: 5, totalRides: 3 });
    mock(TrackingService).getDriverPositions.mockResolvedValue([]);
    mock(PricingRulesService).calculateFare.mockResolvedValue(null);
    mock(DynamicFaresService).calcularAcrescimoTotal.mockResolvedValue(0);
    // O recálculo em linha reta daria R$ 12,20 — o valor que NÃO pode aparecer.
    mock(CategoryPricingEngine).computeFare.mockResolvedValue({
      tarifaBase: 12.2, acrescimoPercentual: 0, acrescimoFixo: 0, taxasAdicionais: 0, totalServicos: 0, total: 12.2, servicosSolicitados: [],
    });
    mock(SettingsService).findAll.mockResolvedValue({});
    mock(CotacaoService).daCorrida.mockResolvedValue(cotacao);
    return { servico, mock };
  }

  it('visão do passageiro: total e detalhamento vêm da cotação', async () => {
    const { servico, mock } = await montar(corrida(), {
      id: 'q1', distanciaKm: 4.6, tempoMin: 9, tarifaBase: 14.2, totalServicos: 0, taxasAdicionais: 0, total: 14.2,
    });
    const dto = await servico.getCorridaComoPassageiro('c1', 'u-pas');
    expect(dto.financeiro.total).toBe(14.2);
    expect(dto.financeiro.tarifaBase).toBe(14.2);
    expect(mock(CotacaoService).daCorrida).toHaveBeenCalledWith('q1', 't1');
  });

  it('cotação indisponível: usa ao menos o valor cotado gravado na corrida', async () => {
    const { servico } = await montar(corrida(), null);
    const dto = await servico.getCorridaComoPassageiro('c1', 'u-pas');
    expect(dto.financeiro.total).toBe(14.2);
  });

  it('corrida sem cotação (painel/atendimento) continua com o cálculo da tarifa', async () => {
    const { servico } = await montar(corrida({ cotacaoId: null, valorCotado: null as any }), null);
    const dto = await servico.getCorridaComoPassageiro('c1', 'u-pas');
    expect(dto.financeiro.total).toBe(12.2);
  });
});
