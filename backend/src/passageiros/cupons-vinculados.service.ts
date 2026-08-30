import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CupomVinculado } from './entities/cupom-vinculado.entity';
import { CreateCupomVinculadoDto } from './dto/create-cupom-vinculado.dto';
import { CuponsService } from '../cupons/cupons.service';
import { PassageirosService, RequestingUser } from './passageiros.service';
import { MASTER_ROLES } from '../roles/roles.enum';

export interface CupomVinculadoView extends CupomVinculado {
  codigo: string;
  tipo: string;
  valor: number;
  validade: Date | null;
}

@Injectable()
export class CuponsVinculadosService {
  constructor(
    @InjectRepository(CupomVinculado)
    private readonly repo: Repository<CupomVinculado>,
    private readonly cuponsService: CuponsService,
    private readonly passageirosService: PassageirosService,
  ) {}

  private async withCupomInfo(vinculos: CupomVinculado[]): Promise<CupomVinculadoView[]> {
    const cupomIds = [...new Set(vinculos.map((v) => v.cupomId))];
    const cupons = await Promise.all(cupomIds.map((id) => this.cuponsService.findOne(id).catch(() => null)));
    const porId = new Map(cupons.filter(Boolean).map((c) => [c!.id, c!]));
    return vinculos.map((v) => {
      const cupom = porId.get(v.cupomId);
      return { ...v, codigo: cupom?.codigo ?? '—', tipo: cupom?.tipoDesconto ?? 'VALOR_FIXO', valor: Number(cupom?.valorDesconto ?? 0), validade: cupom?.validoAte ?? null };
    });
  }

  // Hardening P-08: quem chama tem que ter acesso ao tenant do passageiro.
  // Papéis Matriz passam direto; papéis franquia ficam travados no próprio tenant.
  private assertTenantAccess(resourceTenantId: string, requester: RequestingUser): void {
    if (MASTER_ROLES.includes(requester.role)) return;
    if (resourceTenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Acesso negado a cupom vinculado de outro tenant');
    }
  }

  async listPorPassageiro(passageiroId: string, requester: RequestingUser): Promise<CupomVinculadoView[]> {
    const passageiro = await this.passageirosService.findOne(passageiroId, requester); // 403 cross-tenant
    const vinculos = await this.repo.find({ where: { passageiroId: passageiro.id }, order: { createdAt: 'DESC' } });
    return this.withCupomInfo(vinculos);
  }

  async listAll(tenantId?: string): Promise<CupomVinculadoView[]> {
    const where = tenantId ? { tenantId } : {};
    const vinculos = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return this.withCupomInfo(vinculos);
  }

  // Hardening P-08: valida que passageiro E cupom pertencem ao tenant que o
  // requester pode operar. Cupom de rede (tenantId NULL) é aceito para
  // qualquer passageiro. Antes: um TENANT_ADMIN da franquia A vinculava
  // qualquer cupom a passageiro da franquia B.
  async vincular(dto: CreateCupomVinculadoDto, requester: RequestingUser): Promise<CupomVinculadoView> {
    const passageiro = await this.passageirosService.findOne(dto.passageiroId, requester); // 403 cross-tenant
    this.assertTenantAccess(passageiro.tenantId, requester);
    const cupom = await this.cuponsService.findOne(dto.cupomId);
    if (cupom.tenantId != null && cupom.tenantId !== passageiro.tenantId) {
      throw new ForbiddenException('Cupom não pertence à operação do passageiro');
    }
    const vinculo = this.repo.create({ passageiroId: passageiro.id, cupomId: cupom.id, tenantId: passageiro.tenantId });
    const saved = await this.repo.save(vinculo);
    return (await this.withCupomInfo([saved]))[0];
  }

  async remover(id: string, requester: RequestingUser): Promise<void> {
    const existente = await this.repo.findOne({ where: { id } });
    if (!existente) throw new NotFoundException('Cupom vinculado não encontrado');
    this.assertTenantAccess(existente.tenantId, requester);
    await this.repo.delete(id);
  }
}
