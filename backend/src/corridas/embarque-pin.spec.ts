import { BadRequestException } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { lastValueFrom, of } from 'rxjs';
import { montarComMocks } from '../../test/unit/fabrica-de-mocks';
import { CorridasService } from './corridas.service';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { EventsGateway } from '../events/events.gateway';
import { TrackingService } from '../tracking/tracking.service';
import { CategoryPricingEngine } from '../pricing-engine/category-pricing.engine';
import { PricingRulesService } from '../pricing-rules/pricing-rules.service';
import { DynamicFaresService } from '../dynamic-fares/dynamic-fares.service';
import { Role } from '../roles/roles.enum';
import { RideEventsService } from '../ride-events/ride-events.service';
import { SettingsService } from '../settings/settings.service';
import {
  PIN_MAX_TENTATIVAS, conferirEmbarque, embarqueParaPassageiro, gerarCodigoEmbarque, gerarPinEmbarque, semSegredosDeEmbarque,
} from './embarque-pin';
import { OcultarSegredosEmbarqueInterceptor } from './ocultar-segredos-embarque.interceptor';

describe('P0-20 — PIN de embarque', () => {
  describe('regras puras', () => {
    it('gera PIN de 4 dígitos e código de 6 caracteres sem 0/O/1/I', () => {
      for (let i = 0; i < 200; i++) {
        expect(gerarPinEmbarque()).toMatch(/^[1-9]\d{3}$/);
        expect(gerarCodigoEmbarque()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
      }
    });

    it('confere PIN e código (código sem diferenciar maiúsculas)', () => {
      const c = { exigePinEmbarque: true, pinEmbarque: '4821', exigeCodigoEmbarque: true, codigoEmbarque: 'K7PQ2M' };
      expect(conferirEmbarque(c, '4821', 'k7pq2m')).toBe(true);
      expect(conferirEmbarque(c, '4820', 'K7PQ2M')).toBe(false);
      expect(conferirEmbarque(c, '4821', undefined)).toBe(false);
      expect(conferirEmbarque({ ...c, exigeCodigoEmbarque: false }, '4821', undefined)).toBe(true);
    });

    it('remove PIN, código e contador em qualquer profundidade (envelope, listas)', () => {
      const corpo = {
        success: true,
        data: [{ id: 'c1', pinEmbarque: '1234', codigoEmbarque: 'ABCDEF', pinTentativas: 2, aceitoAt: new Date(0), nested: { pinEmbarque: 'x' } }],
      };
      const limpo = semSegredosDeEmbarque(corpo);
      expect(limpo.data[0]).toEqual({ id: 'c1', aceitoAt: new Date(0), nested: {} });
      expect(corpo.data[0].pinEmbarque).toBe('1234'); // não muta o original
    });

    it('passageiro vê o PIN só até o embarque', () => {
      const base = { exigePinEmbarque: true, pinEmbarque: '4821', exigeCodigoEmbarque: false, codigoEmbarque: null };
      expect(embarqueParaPassageiro({ ...base, status: 'MOTORISTA_CHEGOU' }).pin).toBe('4821');
      expect(embarqueParaPassageiro({ ...base, status: 'EM_ANDAMENTO' }).pin).toBeNull();
      expect(embarqueParaPassageiro({ ...base, status: 'EM_ANDAMENTO' }).exigePin).toBe(true);
    });
  });

  describe('OcultarSegredosEmbarqueInterceptor', () => {
    const contexto = (role: Role) => ({
      getType: () => 'http',
      switchToHttp: () => ({ getRequest: () => ({ user: { role } }) }),
    }) as any;
    const corpo = { success: true, data: { id: 'c1', pinEmbarque: '1234', codigoEmbarque: 'ABCDEF' } };

    it('DRIVER nunca recebe PIN/código na resposta', async () => {
      const saida: any = await lastValueFrom(new OcultarSegredosEmbarqueInterceptor().intercept(contexto(Role.DRIVER), { handle: () => of(corpo) }));
      expect(saida.data).toEqual({ id: 'c1' });
    });

    it('outros papéis recebem o corpo intacto', async () => {
      const saida: any = await lastValueFrom(new OcultarSegredosEmbarqueInterceptor().intercept(contexto(Role.TENANT_ADMIN), { handle: () => of(corpo) }));
      expect(saida.data.pinEmbarque).toBe('1234');
    });
  });

  describe('CorridasService', () => {
    const corrida = (over: Partial<Corrida> = {}): Corrida => ({
      id: 'c1', tenantId: 't1', passageiroId: 'p1', motoristaId: 'm1', status: CorridaStatus.MOTORISTA_CHEGOU,
      origemEndereco: 'A', destinoEndereco: 'B', exigePinEmbarque: true, pinEmbarque: '4821',
      exigeCodigoEmbarque: false, codigoEmbarque: null, pinTentativas: 0, paradas: null, serviceOptionIds: null,
      ...over,
    } as Corrida);

    async function montar() {
      const { servico, mock } = await montarComMocks(CorridasService);
      const repo = mock(getRepositoryToken(Corrida));
      mock(getRepositoryToken(Motorista)).findOne.mockResolvedValue({ id: 'm1', userId: 'u-mot', tenantId: 't1' });
      mock(getRepositoryToken(Passageiro)).findOne.mockResolvedValue({ id: 'p1', userId: 'u-pas', name: 'Ana', profilePhotoUrl: null, rating: 5, totalRides: 3 });
      mock(getRepositoryToken(Passageiro)).find.mockResolvedValue([]);
      mock(getRepositoryToken(Corrida)).increment.mockResolvedValue({});
      mock(RideEventsService).registrar.mockResolvedValue(undefined);
      return { servico, mock, repo };
    }

    it('findOneComoMotorista não devolve o PIN (antes: entidade inteira com pinEmbarque)', async () => {
      const { servico, repo } = await montar();
      repo.findOne.mockResolvedValue(corrida());
      const dto: any = await servico.findOneComoMotorista('c1', 'u-mot');
      expect(dto.pinEmbarque).toBeUndefined();
      expect(dto.codigoEmbarque).toBeUndefined();
      expect(dto.exigePinEmbarque).toBe(true);
    });

    it('a visão do passageiro traz o PIN', async () => {
      const { servico, repo, mock } = await montar();
      repo.findOne.mockResolvedValue(corrida({ status: CorridaStatus.MOTORISTA_A_CAMINHO, veiculoId: null as any }));
      mock(TrackingService).getDriverPositions.mockResolvedValue([]);
      mock(PricingRulesService).calculateFare.mockResolvedValue(null);
      mock(DynamicFaresService).calcularAcrescimoTotal.mockResolvedValue(0);
      mock(CategoryPricingEngine).computeFare.mockResolvedValue({
        tarifaBase: 10, acrescimoPercentual: 0, acrescimoFixo: 0, taxasAdicionais: 0, totalServicos: 0, total: 10, servicosSolicitados: [],
      });
      mock(SettingsService).findAll.mockResolvedValue({}); // RN-058: regra da espera na visão
      const dto = await servico.getCorridaComoPassageiro('c1', 'u-pas');
      expect(dto.embarque).toEqual({ exigePin: true, pin: '4821', exigeCodigo: false, codigo: null });
    });

    it('PIN errado conta a tentativa e, no limite, sorteia PIN novo e avisa a sala', async () => {
      const { servico, repo, mock } = await montar();
      repo.findOne
        .mockResolvedValueOnce(corrida()) // findOne(id) do iniciar
        .mockResolvedValueOnce({ id: 'c1', pinTentativas: PIN_MAX_TENTATIVAS }); // releitura do contador
      await expect(servico.iniciar('c1', { role: Role.DRIVER, sub: 'u-mot', tenantId: 't1' }, '0000'))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(repo.increment).toHaveBeenCalledWith({ id: 'c1' }, 'pinTentativas', 1);
      const patch = repo.update.mock.calls.find(([, p]: any) => 'pinTentativas' in p)?.[1];
      expect(patch.pinTentativas).toBe(0);
      expect(patch.pinEmbarque).toMatch(/^\d{4}$/);
      expect(mock(EventsGateway).broadcastToRide).toHaveBeenCalledWith('c1', 'ride.pin_regenerated', { corridaId: 'c1' });
    });

    it('PIN errado abaixo do limite não troca o PIN', async () => {
      const { servico, repo } = await montar();
      repo.findOne.mockResolvedValueOnce(corrida()).mockResolvedValueOnce({ id: 'c1', pinTentativas: 2 });
      await expect(servico.iniciar('c1', { role: Role.DRIVER, sub: 'u-mot', tenantId: 't1' }, '0000')).rejects.toThrow();
      expect(repo.update).not.toHaveBeenCalled();
    });
  });
});
