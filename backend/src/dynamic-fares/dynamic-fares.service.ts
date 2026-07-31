import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { DynamicFareRule, DynamicFareStatus, DynamicFareApplication } from './entities/dynamic-fare-rule.entity';
import { CreateDynamicFareRuleDto, UpdateDynamicFareRuleDto } from './dto/dynamic-fare-rule.dto';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

const DIA_POR_INDICE = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function assertTenantAccess(resourceTenantId: string | null | undefined, requester: RequestingUser): void {
  if (ADMIN_ROLES.includes(requester.role)) return;
  if ((resourceTenantId ?? null) !== (requester.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a recurso de outro tenant');
  }
}

@Injectable()
export class DynamicFaresService {
  constructor(
    @InjectRepository(DynamicFareRule)
    private readonly repo: Repository<DynamicFareRule>,
  ) {}

  async list(tenantId?: string): Promise<DynamicFareRule[]> {
    const q = this.repo.createQueryBuilder('r').orderBy('r.created_at', 'DESC');
    if (tenantId) q.where('r.tenant_id = :tenantId', { tenantId });
    return q.getMany();
  }

  // requester opcional: chamado internamente por update/remove/toggleActive/duplicate
  // sem requester (a checagem já é feita por eles logo em seguida sobre o mesmo registro).
  async findOne(id: string, requester?: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.repo.findOne({ where: { id } });
    if (!rule) throw new NotFoundException('Regra de tarifa dinâmica não encontrada');
    if (requester) assertTenantAccess(rule.tenantId, requester);
    return rule;
  }

  async create(tenantId: string, dto: CreateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    assertTenantAccess(tenantId, requester);
    return this.repo.save(this.repo.create({ ...dto, tenantId }));
  }

  async update(id: string, dto: UpdateDynamicFareRuleDto, requester: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    await this.repo.update(id, { ...dto });
    return this.findOne(id);
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    await this.repo.delete(id);
  }

  async toggleActive(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    const rule = await this.findOne(id);
    assertTenantAccess(rule.tenantId, requester);
    const status = rule.status === DynamicFareStatus.ATIVO ? DynamicFareStatus.INATIVO : DynamicFareStatus.ATIVO;
    await this.repo.update(id, { status });
    return this.findOne(id);
  }

  // Cálculo real do acréscimo (P4 — hardening): mesma lógica de
  // `EstimativaCard.tsx` (dia da semana + janela de horário, com wraparound
  // pra faixas que cruzam a meia-noite), agora também no servidor — antes
  // desta implementação só a estimativa manual do atendimento consultava isso;
  // `CorridasService.finalizar()` nunca lia nenhuma regra, então o acréscimo
  // configurado não tinha nenhum efeito no valor cobrado de uma corrida real.
  //
  // P7 (hardening — certificação nacional): regras `ESPECIFICAS` agora também
  // entram no cálculo, mas só quando `categoriaId` é informado — `Corrida`
  // ganhou a coluna real `categoria_id` (antes só existia um enum simplificado
  // de veículo, sem vínculo com `ServiceCategory`). Sem `categoriaId` (corrida
  // legada ou fluxo que ainda não escolhe categoria), continuamos somando só
  // `TODAS` — aplicar uma regra "específica" sem saber a categoria real seria
  // inventar dado, não corrigir o gap.
  async calcularAcrescimoTotal(tenantId: string, at: Date = new Date(), categoriaId?: string | null): Promise<number> {
    const diaAtual = DIA_POR_INDICE[at.getDay()];
    const minutoAtual = at.getHours() * 60 + at.getMinutes();

    const aplicacoes = categoriaId
      ? [DynamicFareApplication.TODAS, DynamicFareApplication.ESPECIFICAS]
      : [DynamicFareApplication.TODAS];
    const regras = await this.repo.find({
      where: { tenantId, status: DynamicFareStatus.ATIVO, aplicacao: In(aplicacoes) },
    });

    let total = 0;
    for (const regra of regras) {
      if (regra.aplicacao === DynamicFareApplication.ESPECIFICAS && !regra.categoriasIds?.includes(categoriaId as string)) continue;
      if (!regra.dias.includes(diaAtual)) continue;
      for (const faixa of regra.horarios) {
        const inicio = toMinutes(faixa.horaInicio);
        const fim = toMinutes(faixa.horaFim);
        const dentro = inicio <= fim ? minutoAtual >= inicio && minutoAtual < fim : minutoAtual >= inicio || minutoAtual < fim;
        if (dentro) total += Number(faixa.percentual);
      }
    }
    return total;
  }

  async duplicate(id: string, requester: RequestingUser): Promise<DynamicFareRule> {
    const original = await this.findOne(id);
    assertTenantAccess(original.tenantId, requester);
    return this.repo.save(this.repo.create({
      ...original,
      id: undefined,
      nome: `${original.nome} • Cópia`,
      status: DynamicFareStatus.INATIVO,
      createdAt: undefined,
      updatedAt: undefined,
    }));
  }
}
