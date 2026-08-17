import { Injectable, BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { OperationalRule, ModeloOperacao, ModoSaque, TimingRepasse } from './entities/operational-rule.entity';
import { UpsertOperationalRuleDto } from './dto/upsert-operational-rule.dto';
import { Motorista } from '../motoristas/entities/motorista.entity';

// Regra padrão quando a Matriz nunca configurou nada ainda (nem global, nem
// por tenant) — evita que o resto do sistema (bloqueio automático, cálculo de
// repasse) trave por falta de configuração. Mesmo espírito do fallback Asaas
// dry-run do Payment Routing Engine: nunca quebra, só fica no "padrão de
// fábrica" até alguém configurar de verdade.
const REGRA_PADRAO: Omit<OperationalRule, 'id' | 'tenantId' | 'categoria' | 'cidade' | 'createdAt' | 'updatedAt'> = {
  modeloOperacao: ModeloOperacao.PERCENTUAL,
  percentualMotorista: 80, percentualFranquia: 15, percentualMatriz: 5,
  modoSaque: ModoSaque.MANUAL,
  limiteDiario: null, limiteSemanal: null, limiteMensal: null, quantidadeMaximaSaques: null,
  horarioInicioSaque: null, horarioFimSaque: null, valorMinimoAprovacao: null,
  timingRepasse: TimingRepasse.SEMANAL,
  bloqueioSemDocumento: false, bloqueioAssinaturaVencida: false, bloqueioDiariaAtrasada: false, bloqueioContaSuspensa: true,
  ativo: true,
};

@Injectable()
export class OperationalRulesService {
  constructor(
    @InjectRepository(OperationalRule)
    private readonly repo: Repository<OperationalRule>,
    @InjectRepository(Motorista)
    private readonly motoristasRepo: Repository<Motorista>,
  ) {}

  // Menu do Motorista — Carteira ("Modalidade Operacional" / "Repasse
  // Programado"). Reaproveita resolve() (mesma cascata já usada por
  // corridas.service.ts) sem categoria/cidade — é a regra geral do tenant do
  // motorista, sempre com fallback de fábrica, nunca 404.
  async resolveComoMotorista(userId: string): Promise<OperationalRule> {
    const motorista = await this.motoristasRepo.findOne({ where: { userId } });
    if (!motorista) throw new ForbiddenException('Usuário autenticado não corresponde a um motorista');
    return this.resolve(motorista.tenantId, null, null);
  }

  // Cascata do mais específico pro mais genérico: (tenant+categoria+cidade) →
  // (tenant+categoria) → (tenant+cidade) → (tenant) → global (Matriz) → padrão
  // de fábrica se nada foi configurado ainda.
  async resolve(tenantId: string | null, categoria?: string | null, cidade?: string | null): Promise<OperationalRule> {
    const tentativas: Array<{ tenantId: string | null; categoria: string | null; cidade: string | null }> = [];
    if (tenantId && categoria && cidade) tentativas.push({ tenantId, categoria, cidade });
    if (tenantId && categoria) tentativas.push({ tenantId, categoria, cidade: null });
    if (tenantId && cidade) tentativas.push({ tenantId, categoria: null, cidade });
    if (tenantId) tentativas.push({ tenantId, categoria: null, cidade: null });
    tentativas.push({ tenantId: null, categoria: null, cidade: null });

    for (const t of tentativas) {
      const regra = await this.repo.findOne({
        where: { tenantId: t.tenantId ?? IsNull(), categoria: t.categoria ?? IsNull(), cidade: t.cidade ?? IsNull(), ativo: true },
      });
      if (regra) return regra;
    }
    return { id: 'padrao', tenantId: tenantId ?? null, categoria: null, cidade: null, ...REGRA_PADRAO } as OperationalRule;
  }

  async list(tenantId: string | null): Promise<OperationalRule[]> {
    return this.repo.find({ where: { tenantId: tenantId ?? IsNull() }, order: { categoria: 'ASC', cidade: 'ASC' } });
  }

  private validarPercentuais(motorista: number, franquia: number, matriz: number): void {
    const soma = Number(motorista) + Number(franquia) + Number(matriz);
    if (Math.abs(soma - 100) > 0.01) {
      throw new BadRequestException(`Percentual motorista + franquia + matriz deve somar 100% (soma atual: ${soma}%)`);
    }
  }

  async upsert(tenantId: string | null, dto: UpsertOperationalRuleDto): Promise<OperationalRule> {
    const categoria = dto.categoria ?? null;
    const cidade = dto.cidade ?? null;
    const existente = await this.repo.findOne({ where: { tenantId: tenantId ?? IsNull(), categoria: categoria ?? IsNull(), cidade: cidade ?? IsNull() } });

    const percentualMotorista = dto.percentualMotorista ?? existente?.percentualMotorista ?? REGRA_PADRAO.percentualMotorista;
    const percentualFranquia = dto.percentualFranquia ?? existente?.percentualFranquia ?? REGRA_PADRAO.percentualFranquia;
    const percentualMatriz = dto.percentualMatriz ?? existente?.percentualMatriz ?? REGRA_PADRAO.percentualMatriz;
    this.validarPercentuais(percentualMotorista, percentualFranquia, percentualMatriz);

    const payload = { ...REGRA_PADRAO, ...existente, ...dto, tenantId, categoria, cidade, percentualMotorista, percentualFranquia, percentualMatriz };
    delete (payload as any).id; delete (payload as any).createdAt; delete (payload as any).updatedAt;

    if (existente) {
      await this.repo.update(existente.id, payload);
      return (await this.repo.findOne({ where: { id: existente.id } }))!;
    }
    return this.repo.save(this.repo.create(payload));
  }

  async remove(id: string): Promise<void> {
    const regra = await this.repo.findOne({ where: { id } });
    if (!regra) throw new NotFoundException('Regra operacional não encontrada');
    await this.repo.delete(id);
  }
}
