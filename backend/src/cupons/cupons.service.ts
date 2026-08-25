import {
  Injectable, NotFoundException, ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Cupom, CupomStatus, TipoDesconto } from './entities/cupom.entity';
import { CreateCupomDto } from './dto/create-cupom.dto';
import { UpdateCupomDto } from './dto/update-cupom.dto';
import { ValidarCupomDto } from './dto/validar-cupom.dto';

@Injectable()
export class CuponsService {
  constructor(
    @InjectRepository(Cupom)
    private readonly repo: Repository<Cupom>,
  ) {}

  async create(dto: CreateCupomDto): Promise<Cupom> {
    const codigo = dto.codigo.toUpperCase().trim();
    const existing = await this.repo.findOne({ where: { codigo } });
    if (existing) throw new ConflictException(`Código "${codigo}" já está em uso`);

    const cupom = this.repo.create({
      ...dto,
      codigo,
      validoDe:  dto.validoDe  ? new Date(dto.validoDe)  : null,
      validoAte: dto.validoAte ? new Date(dto.validoAte) : null,
    });
    return this.repo.save(cupom);
  }

  async findAll(params?: {
    tenantId?: string;
    status?: CupomStatus;
    page?: number;
    limit?: number;
  }) {
    const { tenantId, status, page = 1, limit = 20 } = params ?? {};
    const q = this.repo.createQueryBuilder('c');
    if (tenantId) q.andWhere('(c.tenant_id = :tenantId OR c.tenant_id IS NULL)', { tenantId });
    if (status)   q.andWhere('c.status = :status', { status });
    const total = await q.getCount();
    const data  = await q.skip((page - 1) * limit).take(limit).orderBy('c.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findOne(id: string): Promise<Cupom> {
    const cupom = await this.repo.findOne({ where: { id } });
    if (!cupom) throw new NotFoundException('Cupom não encontrado');
    return cupom;
  }

  async update(id: string, dto: UpdateCupomDto): Promise<Cupom> {
    const cupom = await this.findOne(id);

    if (dto.codigo && dto.codigo.toUpperCase().trim() !== cupom.codigo) {
      const existing = await this.repo.findOne({ where: { codigo: dto.codigo.toUpperCase().trim() } });
      if (existing) throw new ConflictException(`Código "${dto.codigo}" já está em uso`);
    }

    const payload: Partial<Cupom> = { ...dto as any };
    if (dto.codigo)   payload.codigo   = dto.codigo.toUpperCase().trim();
    if (dto.validoDe) payload.validoDe = new Date(dto.validoDe);
    if (dto.validoAte) payload.validoAte = new Date(dto.validoAte);

    await this.repo.update(id, payload);
    return this.findOne(id);
  }

  async ativar(id: string): Promise<Cupom> {
    await this.findOne(id);
    await this.repo.update(id, { status: CupomStatus.ATIVO });
    return this.findOne(id);
  }

  async desativar(id: string): Promise<Cupom> {
    await this.findOne(id);
    await this.repo.update(id, { status: CupomStatus.INATIVO });
    return this.findOne(id);
  }

  async remover(id: string): Promise<void> {
    await this.findOne(id);
    await this.repo.delete(id);
  }

  async validar(dto: ValidarCupomDto): Promise<{
    valido: boolean;
    desconto: number;
    mensagem: string;
    cupom?: Cupom;
  }> {
    const codigo = dto.codigo.toUpperCase().trim();
    const cupom  = await this.repo.findOne({ where: { codigo } });

    if (!cupom) return { valido: false, desconto: 0, mensagem: 'Cupom não encontrado' };
    if (cupom.status !== CupomStatus.ATIVO) return { valido: false, desconto: 0, mensagem: 'Cupom inativo ou expirado' };

    const agora = new Date();
    if (cupom.validoDe && agora < cupom.validoDe)   return { valido: false, desconto: 0, mensagem: 'Cupom ainda não está válido' };
    if (cupom.validoAte && agora > cupom.validoAte) {
      await this.repo.update(cupom.id, { status: CupomStatus.EXPIRADO });
      return { valido: false, desconto: 0, mensagem: 'Cupom expirado' };
    }
    if (cupom.limiteUsoTotal !== null && cupom.totalUsado >= cupom.limiteUsoTotal) {
      return { valido: false, desconto: 0, mensagem: 'Limite de uso atingido' };
    }
    if (dto.valorCorrida && dto.valorCorrida < Number(cupom.valorMinimoCorrida)) {
      return {
        valido: false,
        desconto: 0,
        mensagem: `Valor mínimo da corrida é R$ ${Number(cupom.valorMinimoCorrida).toFixed(2)}`,
      };
    }

    let desconto: number;
    if (cupom.tipoDesconto === TipoDesconto.PERCENTUAL) {
      desconto = dto.valorCorrida ? (dto.valorCorrida * Number(cupom.valorDesconto)) / 100 : 0;
    } else {
      desconto = Number(cupom.valorDesconto);
    }

    return { valido: true, desconto: +desconto.toFixed(2), mensagem: 'Cupom válido', cupom };
  }

  async incrementarUso(id: string): Promise<void> {
    await this.repo.increment({ id }, 'totalUsado', 1);
  }

  // Carteira do Passageiro — "Cupons Disponíveis". Diferente de findAll()
  // acima (rota admin, todos os cupons do tenant pra gestão), esta é uma
  // leitura restrita ao que o passageiro realmente pode usar agora: ATIVO,
  // dentro da validade e do tenant dele (ou de rede, tenant_id nulo). Não
  // filtra por cidade/categoria — Cupom.cidadeId não corresponde a nenhuma
  // coluna real do Passageiro hoje (achado de auditoria: são conceitos
  // diferentes), então filtrar por isso seria fingir uma precisão que o
  // schema não sustenta.
  async listarDisponiveisParaPassageiro(tenantId: string): Promise<Cupom[]> {
    return this.repo.createQueryBuilder('c')
      .where('(c.tenant_id = :tenantId OR c.tenant_id IS NULL)', { tenantId })
      .andWhere('c.status = :status', { status: CupomStatus.ATIVO })
      .andWhere('(c.valido_ate IS NULL OR c.valido_ate >= now())')
      .andWhere('(c.limite_uso_total IS NULL OR c.total_usado < c.limite_uso_total)')
      .orderBy('c.valido_ate', 'ASC', 'NULLS LAST')
      .getMany();
  }
}
