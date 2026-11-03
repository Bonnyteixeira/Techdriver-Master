import { ForbiddenException, Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Corrida, CorridaStatus } from './entities/corrida.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Veiculo } from '../veiculos/entities/veiculo.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { EmailService } from '../email/email.service';
import { Role } from '../roles/roles.enum';
import type { RequestingUser } from './corridas.service';

// ─────────────────────────────────────────────────────────────────────────────
//  P1-08 / RN-069 — recibo detalhado gerado pelo servidor.
//  Antes, o app montava o "comprovante" sozinho (só o total e o que tinha em
//  memória) e o passageiro não recebia nada por e-mail — só o motorista. Agora
//  a composição do valor sai daqui, a partir do que finalizar() PERSISTIU
//  (tarifa base, dinâmica, pedágios, espera, cupom), e é a mesma no app, no
//  PDF e no e-mail. A soma dos itens fecha sempre com `valorTotal`.
// ─────────────────────────────────────────────────────────────────────────────

export type ReciboItemCodigo = 'TARIFA_BASE' | 'DINAMICA' | 'SERVICOS' | 'PEDAGIOS' | 'TAXA_ESPERA' | 'DESCONTO_CUPOM';

export interface ReciboItem {
  codigo: ReciboItemCodigo;
  descricao: string;
  valor: number; // negativo para desconto
}

export interface ReciboCorrida {
  rideId: string;
  codigo: string;
  emitidoEm: Date;
  iniciadoAt: Date | null;
  finalizadoAt: Date | null;
  origemEndereco: string;
  destinoEndereco: string;
  paradas: string[];
  distanciaKm: number | null;
  duracaoMinutos: number | null;
  categoriaNome: string | null;
  passageiroNome: string | null;
  motoristaNome: string | null;
  veiculo: { descricao: string; placa: string } | null;
  pagamentoMetodo: string | null;
  pagamentoStatus: string | null;
  cupomCodigo: string | null;
  itens: ReciboItem[];
  total: number;
}

const r2 = (v: number) => Math.round(v * 100) / 100;
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v) || 0);

/**
 * Composição do valor a partir das colunas gravadas no fechamento. Serviços
 * personalizados não têm coluna própria — são o que sobra do total depois de
 * tarifa+dinâmica+pedágios+espera−cupom (mesma conta de finalizar()), o que
 * também absorve o arredondamento e garante soma(itens) = total.
 */
export function composicaoDoRecibo(c: Pick<Corrida,
  'tarifaBase' | 'tarifaDinamicaMultiplicador' | 'tarifaDinamicaValorFixo' | 'pedagios' | 'taxaEspera' | 'descontoCupom' | 'valorTotal' | 'cupomCodigo'>): { itens: ReciboItem[]; total: number } {
  const total = r2(num(c.valorTotal));
  const tarifaBase = r2(num(c.tarifaBase));
  const mult = num(c.tarifaDinamicaMultiplicador) || 1;
  const dinamica = r2(tarifaBase * (mult - 1) + num(c.tarifaDinamicaValorFixo));
  const pedagios = r2(num(c.pedagios));
  const espera = r2(num(c.taxaEspera));
  const desconto = r2(num(c.descontoCupom));
  const servicos = r2(total + desconto - tarifaBase - dinamica - pedagios - espera);

  const itens: ReciboItem[] = [{ codigo: 'TARIFA_BASE', descricao: 'Tarifa da viagem', valor: tarifaBase }];
  if (Math.abs(dinamica) >= 0.01) itens.push({ codigo: 'DINAMICA', descricao: 'Tarifa dinâmica', valor: dinamica });
  if (Math.abs(servicos) >= 0.01) itens.push({ codigo: 'SERVICOS', descricao: 'Serviços adicionais', valor: servicos });
  if (pedagios >= 0.01) itens.push({ codigo: 'PEDAGIOS', descricao: 'Pedágios', valor: pedagios });
  if (espera >= 0.01) itens.push({ codigo: 'TAXA_ESPERA', descricao: 'Taxa de espera', valor: espera });
  if (desconto >= 0.01) itens.push({ codigo: 'DESCONTO_CUPOM', descricao: c.cupomCodigo ? `Cupom ${c.cupomCodigo}` : 'Desconto', valor: -desconto });
  return { itens, total };
}

@Injectable()
export class ReciboCorridaService {
  private readonly logger = new Logger(ReciboCorridaService.name);

  constructor(
    @InjectRepository(Corrida) private readonly corridasRepo: Repository<Corrida>,
    @InjectRepository(Passageiro) private readonly passageirosRepo: Repository<Passageiro>,
    @InjectRepository(Motorista) private readonly motoristasRepo: Repository<Motorista>,
    @InjectRepository(Veiculo) private readonly veiculosRepo: Repository<Veiculo>,
    @InjectRepository(ServiceCategory) private readonly categoriasRepo: Repository<ServiceCategory>,
    private readonly emailService: EmailService,
  ) {}

  /** Recibo para quem pode ver a corrida: o passageiro dono, o motorista dela ou a administração do tenant. */
  async obter(id: string, requester: RequestingUser & { sub?: string }): Promise<ReciboCorrida> {
    const corrida = await this.corridaVisivel(id, requester);
    return this.montar(corrida);
  }

  /** Reenvio pedido pelo próprio passageiro (botão "Enviar por e-mail"). */
  async reenviarAoPassageiro(id: string, requester: RequestingUser & { sub?: string }): Promise<{ enviadoPara: string }> {
    const corrida = await this.corridaVisivel(id, requester);
    const destino = await this.enviar(corrida);
    if (!destino) throw new BadRequestException('Cadastre um e-mail no seu perfil para receber o recibo');
    return { enviadoPara: mascararEmail(destino) };
  }

  /** Disparo automático no fechamento (best-effort: falha só vai para o log). */
  async enviarAoFinalizar(id: string): Promise<void> {
    try {
      const corrida = await this.corridasRepo.findOne({ where: { id } });
      if (corrida) await this.enviar(corrida);
    } catch (err) {
      this.logger.warn(`Recibo da corrida ${id} não enviado: ${(err as Error).message}`);
    }
  }

  private async enviar(corrida: Corrida): Promise<string | null> {
    if (corrida.status !== CorridaStatus.FINALIZADA) throw new BadRequestException('O recibo só existe para corrida finalizada');
    const passageiro = await this.passageirosRepo.findOne({ where: { id: corrida.passageiroId } });
    if (!passageiro?.email) return null;
    const recibo = await this.montar(corrida, passageiro);
    await this.emailService.reciboCorrida(passageiro.email, recibo);
    return passageiro.email;
  }

  private async corridaVisivel(id: string, requester: RequestingUser & { sub?: string }): Promise<Corrida> {
    const corrida = await this.corridasRepo.findOne({ where: { id } });
    if (!corrida) throw new NotFoundException('Corrida não encontrada');
    if (requester.role === Role.PASSENGER) {
      const p = await this.passageirosRepo.findOne({ where: { userId: requester.sub } });
      if (!p || corrida.passageiroId !== p.id) throw new ForbiddenException('Esta corrida não pertence ao passageiro autenticado');
    } else if (requester.role === Role.DRIVER) {
      const m = await this.motoristasRepo.findOne({ where: { userId: requester.sub } });
      if (!m || corrida.motoristaId !== m.id) throw new ForbiddenException('Esta corrida não pertence ao motorista autenticado');
    } else if (requester.role !== Role.MASTER_ADMIN && requester.role !== Role.SUPER_ADMIN && corrida.tenantId !== requester.tenantId) {
      // Não revela a existência da corrida de outro tenant.
      throw new NotFoundException('Corrida não encontrada');
    }
    if (corrida.status !== CorridaStatus.FINALIZADA) throw new BadRequestException('O recibo só existe para corrida finalizada');
    return corrida;
  }

  private async montar(corrida: Corrida, passageiroPronto?: Passageiro | null): Promise<ReciboCorrida> {
    const [passageiro, motorista, veiculo, categoria] = await Promise.all([
      passageiroPronto !== undefined ? passageiroPronto : this.passageirosRepo.findOne({ where: { id: corrida.passageiroId } }),
      corrida.motoristaId ? this.motoristasRepo.findOne({ where: { id: corrida.motoristaId } }) : null,
      corrida.veiculoId ? this.veiculosRepo.findOne({ where: { id: corrida.veiculoId } }) : null,
      corrida.categoriaId ? this.categoriasRepo.findOne({ where: { id: corrida.categoriaId } }) : null,
    ]);
    const { itens, total } = composicaoDoRecibo(corrida);
    return {
      rideId: corrida.id,
      codigo: corrida.id.slice(0, 8).toUpperCase(),
      emitidoEm: new Date(),
      iniciadoAt: corrida.iniciadoAt ?? null,
      finalizadoAt: corrida.finalizadoAt ?? null,
      origemEndereco: corrida.origemEndereco,
      destinoEndereco: corrida.destinoEndereco,
      paradas: (corrida.paradas ?? []).map((p) => p.endereco),
      distanciaKm: corrida.distanciaKm != null ? Number(corrida.distanciaKm) : null,
      duracaoMinutos: corrida.duracaoMinutos != null ? Number(corrida.duracaoMinutos) : null,
      categoriaNome: categoria?.name ?? null,
      passageiroNome: passageiro?.name ?? null,
      // Só o primeiro nome do motorista: o recibo também vai por e-mail.
      motoristaNome: motorista?.name ? motorista.name.split(' ')[0] : null,
      veiculo: veiculo ? { descricao: [veiculo.marca, veiculo.modelo, veiculo.cor].filter(Boolean).join(' '), placa: veiculo.placa } : null,
      pagamentoMetodo: corrida.pagamentoMetodo ?? null,
      pagamentoStatus: corrida.pagamentoStatus ?? null,
      cupomCodigo: corrida.cupomCodigo ?? null,
      itens,
      total,
    };
  }
}

function mascararEmail(email: string): string {
  const [user, dominio] = email.split('@');
  if (!dominio) return email;
  return `${user.slice(0, 2)}${'*'.repeat(Math.max(user.length - 2, 1))}@${dominio}`;
}
