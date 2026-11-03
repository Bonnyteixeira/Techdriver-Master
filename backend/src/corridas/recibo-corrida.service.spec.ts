import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { ReciboCorridaService, composicaoDoRecibo } from './recibo-corrida.service';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { EmailService } from '../email/email.service';
import { Role } from '../roles/roles.enum';

const corridaBase = (over: Partial<Corrida> = {}): Corrida => ({
  id: 'a1b2c3d4-0000-0000-0000-000000000001', tenantId: 'tenant-A', passageiroId: 'pass-1', motoristaId: 'mot-1',
  veiculoId: 'vei-1', categoriaId: 'cat-1', status: CorridaStatus.FINALIZADA,
  origemEndereco: 'Rua A', destinoEndereco: 'Rua B', paradas: [{ endereco: 'Rua P', lat: 0, lng: 0 }],
  distanciaKm: 8.4 as any, duracaoMinutos: 21, tarifaBase: '20.00' as any, tarifaDinamicaMultiplicador: '1.2000' as any,
  tarifaDinamicaValorFixo: '1.00' as any, pedagios: '5.50' as any, taxaEspera: '2.00' as any, descontoCupom: '3.00' as any,
  // 20 + (20*0.2 + 1) + servicos 6.00 + 5.50 + 2.00 - 3.00 = 35.50
  valorTotal: '35.50' as any, cupomCodigo: 'BEMVINDO', pagamentoMetodo: 'PIX' as any, finalizadoAt: new Date('2026-11-01T12:00:00Z'),
  ...over,
} as Corrida);

describe('P1-08 / RN-069 — recibo da corrida gerado no servidor', () => {
  const corridasRepo = { findOne: jest.fn() };
  const passageirosRepo = { findOne: jest.fn() };
  const motoristasRepo = { findOne: jest.fn() };
  const veiculosRepo = { findOne: jest.fn() };
  const categoriasRepo = { findOne: jest.fn() };
  const emailService = { reciboCorrida: jest.fn().mockResolvedValue(undefined) };
  let service: ReciboCorridaService;

  beforeEach(async () => {
    jest.clearAllMocks();
    const mod = await Test.createTestingModule({
      providers: [
        ReciboCorridaService,
        { provide: getRepositoryToken(Corrida), useValue: corridasRepo },
        { provide: getRepositoryToken(Passageiro), useValue: passageirosRepo },
        { provide: getRepositoryToken(Motorista), useValue: motoristasRepo },
        { provide: getRepositoryToken(Veiculo), useValue: veiculosRepo },
        { provide: getRepositoryToken(ServiceCategory), useValue: categoriasRepo },
        { provide: EmailService, useValue: emailService },
      ],
    }).compile();
    service = mod.get(ReciboCorridaService);
    corridasRepo.findOne.mockResolvedValue(corridaBase());
    passageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass', name: 'Ana', email: 'ana@exemplo.com' });
    motoristasRepo.findOne.mockResolvedValue({ id: 'mot-1', userId: 'user-mot', name: 'Carlos Mendes' });
    veiculosRepo.findOne.mockResolvedValue({ marca: 'Fiat', modelo: 'Argo', cor: 'Prata', placa: 'ABC1D23' });
    categoriasRepo.findOne.mockResolvedValue({ name: 'Econômico' });
  });

  it('composição: tarifa, dinâmica, serviços, pedágio, espera e cupom fecham com o total gravado', () => {
    const { itens, total } = composicaoDoRecibo(corridaBase());
    expect(itens).toEqual([
      { codigo: 'TARIFA_BASE', descricao: 'Tarifa da viagem', valor: 20 },
      { codigo: 'DINAMICA', descricao: 'Tarifa dinâmica', valor: 5 },
      { codigo: 'SERVICOS', descricao: 'Serviços adicionais', valor: 6 },
      { codigo: 'PEDAGIOS', descricao: 'Pedágios', valor: 5.5 },
      { codigo: 'TAXA_ESPERA', descricao: 'Taxa de espera', valor: 2 },
      { codigo: 'DESCONTO_CUPOM', descricao: 'Cupom BEMVINDO', valor: -3 },
    ]);
    expect(total).toBe(35.5);
    expect(+itens.reduce((s, i) => s + i.valor, 0).toFixed(2)).toBe(total);
  });

  it('corrida simples só tem a tarifa', () => {
    const { itens } = composicaoDoRecibo(corridaBase({
      tarifaBase: 18 as any, tarifaDinamicaMultiplicador: 1 as any, tarifaDinamicaValorFixo: 0 as any,
      pedagios: null, taxaEspera: null, descontoCupom: null, valorTotal: 18 as any,
    }));
    expect(itens).toEqual([{ codigo: 'TARIFA_BASE', descricao: 'Tarifa da viagem', valor: 18 }]);
  });

  it('passageiro dono recebe o recibo completo (só o primeiro nome do motorista)', async () => {
    const r = await service.obter('id', { role: Role.PASSENGER, sub: 'user-pass', tenantId: 'tenant-A' } as any);
    expect(r).toEqual(expect.objectContaining({
      codigo: 'A1B2C3D4', total: 35.5, motoristaNome: 'Carlos', categoriaNome: 'Econômico', paradas: ['Rua P'],
      veiculo: { descricao: 'Fiat Argo Prata', placa: 'ABC1D23' }, passageiroNome: 'Ana',
    }));
  });

  it('passageiro de outra corrida → 403', async () => {
    passageirosRepo.findOne.mockResolvedValue({ id: 'pass-OUTRO', userId: 'user-x' });
    await expect(service.obter('id', { role: Role.PASSENGER, sub: 'user-x', tenantId: 'tenant-A' } as any)).rejects.toThrow(ForbiddenException);
  });

  it('motorista que não fez a corrida → 403', async () => {
    motoristasRepo.findOne.mockResolvedValue({ id: 'mot-OUTRO' });
    await expect(service.obter('id', { role: Role.DRIVER, sub: 'user-y', tenantId: 'tenant-A' } as any)).rejects.toThrow(ForbiddenException);
  });

  it('administração de outro tenant → 404 (não revela a corrida)', async () => {
    await expect(service.obter('id', { role: Role.TENANT_ADMIN, sub: 'adm', tenantId: 'tenant-B' } as any)).rejects.toThrow(NotFoundException);
  });

  it('corrida não finalizada não tem recibo → 400', async () => {
    corridasRepo.findOne.mockResolvedValue(corridaBase({ status: CorridaStatus.EM_ANDAMENTO }));
    await expect(service.obter('id', { role: Role.PASSENGER, sub: 'user-pass', tenantId: 'tenant-A' } as any)).rejects.toThrow(BadRequestException);
  });

  it('no fechamento envia o recibo ao e-mail do passageiro', async () => {
    await service.enviarAoFinalizar('id');
    expect(emailService.reciboCorrida).toHaveBeenCalledWith('ana@exemplo.com', expect.objectContaining({ total: 35.5, codigo: 'A1B2C3D4' }));
  });

  it('no fechamento, falha de envio não propaga (best-effort)', async () => {
    emailService.reciboCorrida.mockRejectedValueOnce(new Error('resend fora'));
    await expect(service.enviarAoFinalizar('id')).resolves.toBeUndefined();
  });

  it('reenvio sem e-mail cadastrado → 400; com e-mail devolve o destino mascarado', async () => {
    const user = { role: Role.PASSENGER, sub: 'user-pass', tenantId: 'tenant-A' } as any;
    expect(await service.reenviarAoPassageiro('id', user)).toEqual({ enviadoPara: 'an*@exemplo.com' });
    passageirosRepo.findOne.mockResolvedValue({ id: 'pass-1', userId: 'user-pass', email: null });
    await expect(service.reenviarAoPassageiro('id', user)).rejects.toThrow(BadRequestException);
  });
});
