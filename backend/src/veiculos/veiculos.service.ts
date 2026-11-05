import { Injectable, NotFoundException, ConflictException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { Veiculo, VeiculoStatus, VeiculoCategoria } from './entities/veiculo.entity';
import { Motorista, MotoristaSatus } from '../motoristas/entities/motorista.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { Corrida, CorridaStatus } from '../corridas/entities/corrida.entity';
import { Tenant, TenantStatus } from '../tenants/entities/tenant.entity';
import { CreateVeiculoDto } from './dto/create-veiculo.dto';
import { UpdateVeiculoDto } from './dto/update-veiculo.dto';
import { MASTER_ROLES, Role } from '../roles/roles.enum';
import { resolveTenantScope } from '../common/utils/tenant-scope.util';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { validarImagemDataUrl } from '../common/utils/imagem-segura.util';

export interface RequestingUser {
  sub?: string;
  role: Role;
  tenantId?: string | null;
}

function scopedTenantId(requester: RequestingUser, tenantId?: string): string | undefined {
  // TD-M03: fail-CLOSED — franquia sem tenant vinculado → 403.
  return resolveTenantScope(requester, tenantId, { adminRoles: MASTER_ROLES });
}

// Hardening V-06: teto de paginação, coerente com os módulos já endurecidos.
const MAX_LIMIT = 100;

// Corridas que ainda dependem operacionalmente do veículo (V-07).
const CORRIDAS_ATIVAS = [
  CorridaStatus.SOLICITADA,
  CorridaStatus.AGUARDANDO_PAGAMENTO,
  CorridaStatus.BUSCANDO_MOTORISTA,
  CorridaStatus.MOTORISTA_ACEITO,
  CorridaStatus.MOTORISTA_A_CAMINHO,
  CorridaStatus.MOTORISTA_CHEGOU,
  CorridaStatus.EM_ANDAMENTO,
];

// Hardening V-02: campos que um PATCH /veiculos/:id administrativo pode
// alterar. tenantId/status/blockReason/motoristaId NUNCA entram — transferência
// de franquia, escalada de estado e reatribuição de motorista têm cada um o
// seu fluxo guardado. placa/renavam/chassi entram mas re-validam unicidade.
const CAMPOS_MUTAVEIS_ADMIN = new Set([
  'placa', 'renavam', 'chassi', 'marca', 'modelo', 'ano', 'cor',
  'serviceCategoryId', 'categoria',
  'fotoUrl', 'crlvUrl', 'vistoriaUrl', 'vistoriaExpiry', 'seguroExpiry',
]);

// Hardening V-04: máquina de estados do veículo. Só transições listadas são
// válidas; sair de BLOQUEADO exige papel Matriz.
const TRANSICOES_VALIDAS: Record<VeiculoStatus, VeiculoStatus[]> = {
  [VeiculoStatus.ATIVO]: [VeiculoStatus.INATIVO, VeiculoStatus.EM_MANUTENCAO, VeiculoStatus.BLOQUEADO],
  [VeiculoStatus.INATIVO]: [VeiculoStatus.ATIVO, VeiculoStatus.BLOQUEADO],
  [VeiculoStatus.EM_MANUTENCAO]: [VeiculoStatus.ATIVO, VeiculoStatus.INATIVO, VeiculoStatus.BLOQUEADO],
  [VeiculoStatus.BLOQUEADO]: [VeiculoStatus.ATIVO, VeiculoStatus.INATIVO],
};

/** Foto principal: até 3 MB (o painel reduz a imagem antes de enviar). */
const FOTO_PRINCIPAL_MAX_BYTES = 3 * 1024 * 1024;

/**
 * Foto principal do veículo (`fotoUrl`): data URL passa pela mesma validação
 * das demais imagens do sistema (tipo real pelos bytes + antivírus) e é
 * regravada com o mime real; endereço só http(s) ou caminho relativo (nada de
 * `javascript:`); vazio/null remove a foto.
 */
async function normalizarFotoPrincipal(v: string | null | undefined): Promise<string | null | undefined> {
  if (v === undefined) return undefined;
  if (v === null || v.trim() === '') return null;
  const valor = v.trim();
  if (valor.startsWith('data:')) return (await validarImagemDataUrl(valor, FOTO_PRINCIPAL_MAX_BYTES)).dataUrl;
  if (/^https?:\/\/\S+$/i.test(valor) || /^\/\S+$/.test(valor)) return valor;
  throw new BadRequestException('Foto do veículo inválida: envie uma imagem (JPG, PNG ou WEBP) ou um endereço http(s).');
}

// Hardening V-08: nunca devolve a entidade crua — metadados de soft delete
// ficam de fora. renavam/chassi/blockReason continuam visíveis: o Painel Master
// e o formulário de edição de frota precisam deles (gestão da própria operação);
// o isolamento cross-tenant já é garantido por findOne(id, requester).
export function toSafeVeiculo<T extends Partial<Veiculo>>(veiculo: T): T {
  const safe = { ...veiculo } as Record<string, unknown>;
  delete safe.deletedAt;
  return safe as T;
}

@Injectable()
export class VeiculosService {
  constructor(
    @InjectRepository(Veiculo)
    private readonly veiculosRepository: Repository<Veiculo>,
    @InjectRepository(Motorista)
    private readonly motoristasRepository: Repository<Motorista>,
    @InjectRepository(ServiceCategory)
    private readonly serviceCategoryRepository: Repository<ServiceCategory>,
    @InjectRepository(Corrida)
    private readonly corridasRepository: Repository<Corrida>,
    @InjectRepository(Tenant)
    private readonly tenantsRepository: Repository<Tenant>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  private audit(action: string, veiculo: Pick<Veiculo, 'id' | 'tenantId' | 'placa'>, requester: RequestingUser | undefined, metadata: Record<string, unknown> = {}, ip?: string): void {
    void this.auditLogsService.log({
      tenantId: veiculo.tenantId,
      userId: requester?.sub,
      action,
      resource: 'veiculos',
      resourceId: veiculo.id,
      metadata: { placa: veiculo.placa, actorRole: requester?.role ?? null, ...metadata },
      ip,
    });
  }

  async findAll(requester: RequestingUser, tenantIdParam?: string, motoristaId?: string, categoria?: VeiculoCategoria, status?: VeiculoStatus, page = 1, limit = 20) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const safeLimit = Math.min(Math.max(1, Number(limit) || 20), MAX_LIMIT); // V-06
    const safePage = Math.max(1, Number(page) || 1);
    const query = this.veiculosRepository
      .createQueryBuilder('v')
      .where('v.deleted_at IS NULL');

    if (tenantId) query.andWhere('v.tenant_id = :tenantId', { tenantId });
    if (motoristaId) query.andWhere('v.motorista_id = :motoristaId', { motoristaId });
    if (categoria) query.andWhere('v.categoria = :categoria', { categoria });
    if (status) query.andWhere('v.status = :status', { status });

    const total = await query.getCount();
    const rows = await query
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit)
      .orderBy('v.created_at', 'DESC')
      .getMany();

    return { data: rows.map(toSafeVeiculo), meta: { total, page: safePage, limit: safeLimit, totalPages: Math.ceil(total / safeLimit) } };
  }

  // requester opcional: usado internamente por update/block/activate/etc. sem
  // requester (a checagem de tenant já é feita por eles). V-08: nunca devolve
  // a entidade crua.
  async findOne(id: string, requester?: RequestingUser): Promise<Veiculo> {
    const veiculo = await this.veiculosRepository.findOne({ where: { id } });
    if (!veiculo) throw new NotFoundException('Veículo não encontrado');
    if (requester && !MASTER_ROLES.includes(requester.role) && veiculo.tenantId !== requester.tenantId) {
      throw new ForbiddenException('Acesso negado a veículo de outro tenant');
    }
    return toSafeVeiculo(veiculo);
  }

  // Hardening V-02: unicidade de identidade veicular na camada de aplicação
  // (a constraint de banco — migration 1700000114000 — é a última linha de
  // defesa contra race condition). `exceptId` pula o próprio veículo num update.
  private async assertIdentidadeUnica(campos: { placa?: string; renavam?: string; chassi?: string }, exceptId?: string): Promise<void> {
    const checagens: Array<[keyof typeof campos, string]> = [];
    if (campos.placa) checagens.push(['placa', campos.placa]);
    if (campos.renavam) checagens.push(['renavam', campos.renavam]);
    if (campos.chassi) checagens.push(['chassi', campos.chassi]);
    for (const [campo, valor] of checagens) {
      const where: Record<string, unknown> = { [campo]: valor };
      if (exceptId) where.id = Not(exceptId);
      const existe = await this.veiculosRepository.findOne({ where });
      if (existe) {
        throw new ConflictException(`${campo === 'placa' ? 'Placa' : campo === 'renavam' ? 'RENAVAM' : 'Chassi'} já cadastrado em outro veículo`);
      }
    }
  }

  private async resolveTenantAlvo(requester: RequestingUser, tenantIdDoCorpo?: string): Promise<string> {
    const isMatriz = MASTER_ROLES.includes(requester.role);
    const tenantId = isMatriz ? (tenantIdDoCorpo ?? requester.tenantId ?? null) : (requester.tenantId ?? null);
    if (!tenantId) throw new BadRequestException('Tenant de destino não pôde ser determinado para o cadastro do veículo');
    const tenant = await this.tenantsRepository.findOne({ where: { id: tenantId } }).catch(() => null);
    if (!tenant) throw new BadRequestException('Operação (tenant) inválida para o cadastro do veículo');
    if (tenant.status !== TenantStatus.ATIVO) throw new BadRequestException('Operação (tenant) não está ativa');
    return tenantId;
  }

  // Hardening V-01/V-01b: o tenant vem do JWT (Matriz escolhe + valida
  // existe/ATIVO; franquia travada). motoristaId não entra mais no create.
  async create(dto: CreateVeiculoDto, requester: RequestingUser): Promise<Veiculo> {
    const tenantId = await this.resolveTenantAlvo(requester, dto.tenantId);

    await this.assertIdentidadeUnica({ placa: dto.placa, renavam: dto.renavam, chassi: dto.chassi });

    if (dto.serviceCategoryId) {
      const categoria = await this.serviceCategoryRepository.findOne({ where: { id: dto.serviceCategoryId, tenantId } });
      if (!categoria) {
        throw new NotFoundException('Categoria de corrida inválida: não existe, não pertence a esta operação ou está arquivada.');
      }
    }

    const { tenantId: _t, ...rest } = dto as CreateVeiculoDto & { motoristaId?: string };
    delete (rest as { motoristaId?: string }).motoristaId;
    const fotoUrl = await normalizarFotoPrincipal(rest.fotoUrl);
    if (fotoUrl) rest.fotoUrl = fotoUrl; else delete rest.fotoUrl;
    const veiculo = this.veiculosRepository.create({ ...rest, tenantId });
    const saved = await this.veiculosRepository.save(veiculo);
    this.audit('VEHICLE_CREATED', saved, requester, { marca: saved.marca, modelo: saved.modelo });
    return toSafeVeiculo(saved);
  }

  // Hardening V-02: whitelist explícita. tenantId/status/blockReason/motoristaId
  // nunca entram. placa/renavam/chassi trocados re-validam unicidade.
  async update(id: string, dto: UpdateVeiculoDto, requester: RequestingUser): Promise<Veiculo> {
    const atual = await this.findOne(id, requester);
    if (dto.fotoUrl !== undefined) dto = { ...dto, fotoUrl: (await normalizarFotoPrincipal(dto.fotoUrl)) as string };

    const patch: Record<string, unknown> = {};
    for (const [chave, valor] of Object.entries(dto)) {
      if (valor === undefined) continue;
      if (!CAMPOS_MUTAVEIS_ADMIN.has(chave)) continue; // tenantId/status/motoristaId caem aqui
      if ((atual as unknown as Record<string, unknown>)[chave] === valor) continue; // no-op — não grava nem audita
      patch[chave] = valor;
    }

    const trocaIdentidade = {
      placa: typeof patch.placa === 'string' && patch.placa !== atual.placa ? patch.placa : undefined,
      renavam: typeof patch.renavam === 'string' && patch.renavam !== atual.renavam ? patch.renavam : undefined,
      chassi: typeof patch.chassi === 'string' && patch.chassi !== atual.chassi ? patch.chassi : undefined,
    };
    if (trocaIdentidade.placa || trocaIdentidade.renavam || trocaIdentidade.chassi) {
      await this.assertIdentidadeUnica(trocaIdentidade, id);
    }

    if (patch.serviceCategoryId !== undefined && patch.serviceCategoryId !== atual.serviceCategoryId) {
      const categoria = await this.serviceCategoryRepository.findOne({ where: { id: patch.serviceCategoryId as string, tenantId: atual.tenantId } });
      if (!categoria) {
        throw new NotFoundException('Categoria de corrida inválida: não existe, não pertence a esta operação ou está arquivada.');
      }
    }

    if (Object.keys(patch).length > 0) {
      await this.veiculosRepository.update(id, patch as any);
    }
    const atualizado = await this.findOne(id);

    if (patch.serviceCategoryId !== undefined && patch.serviceCategoryId !== atual.serviceCategoryId) {
      this.audit('VEHICLE_CATEGORY_UPDATED', atual, requester, { serviceCategoryId: { de: atual.serviceCategoryId ?? null, para: patch.serviceCategoryId } });
    }
    if (Object.keys(patch).length > 0) {
      this.audit('VEHICLE_UPDATED', atual, requester, { campos: Object.keys(patch) });
    }
    return atualizado;
  }

  // Hardening V-07: exclusão auditada; bloqueada se o veículo estiver em
  // corrida ativa. requester nunca é opcional aqui.
  async softDelete(id: string, requester: RequestingUser, ip?: string): Promise<void> {
    const atual = await this.findOne(id, requester);
    const emCorrida = await this.corridasRepository.count({
      where: { veiculoId: id, status: In(CORRIDAS_ATIVAS) },
    });
    if (emCorrida > 0) {
      throw new ConflictException('Veículo está vinculado a uma corrida em andamento e não pode ser removido agora');
    }
    await this.veiculosRepository.softDelete(id);
    this.audit('VEHICLE_DELETED', atual, requester, { motoristaId: atual.motoristaId ?? null }, ip);
  }

  // ─── Máquina de estados (V-04) ──────────────────────────────────────────
  private async transitionStatus(id: string, alvo: VeiculoStatus, requester: RequestingUser, motivo: string | null, action: string): Promise<Veiculo> {
    const atual = await this.findOne(id, requester);
    if (atual.status === alvo) return atual; // idempotente

    if (atual.status === VeiculoStatus.BLOQUEADO && !MASTER_ROLES.includes(requester.role)) {
      throw new ForbiddenException('Somente a Matriz pode remover o bloqueio de um veículo');
    }
    const permitidas = TRANSICOES_VALIDAS[atual.status] ?? [];
    if (!permitidas.includes(alvo)) {
      throw new BadRequestException(`Transição de status inválida: ${atual.status} → ${alvo}`);
    }

    await this.veiculosRepository.update(id, {
      status: alvo,
      blockReason: alvo === VeiculoStatus.ATIVO ? null : (motivo ?? undefined),
    });
    this.audit(action, atual, requester, { statusAnterior: atual.status, statusNovo: alvo, motivo: motivo ?? undefined });
    return this.findOne(id);
  }

  async activate(id: string, requester: RequestingUser): Promise<Veiculo> {
    return this.transitionStatus(id, VeiculoStatus.ATIVO, requester, null, 'VEHICLE_ACTIVATED');
  }

  async block(id: string, reason: string, requester: RequestingUser): Promise<Veiculo> {
    return this.transitionStatus(id, VeiculoStatus.BLOQUEADO, requester, reason, 'VEHICLE_BLOCKED');
  }

  async setManutencao(id: string, requester: RequestingUser): Promise<Veiculo> {
    return this.transitionStatus(id, VeiculoStatus.EM_MANUTENCAO, requester, null, 'VEHICLE_MAINTENANCE');
  }

  // Hardening V-03/V-05: vinculação valida o MOTORISTA (existência → 404,
  // mesmo tenant do veículo → 403, aptidão → 409, dupla-atribuição → 409) e
  // audita. Antes só o tenant do veículo era checado — um TENANT_ADMIN vinculava
  // um veículo da própria franquia a um motorista de outra (confirmado ao vivo);
  // e motorista inexistente estourava a FK como 500.
  async vincularMotorista(id: string, motoristaId: string, requester: RequestingUser): Promise<Veiculo> {
    const veiculo = await this.findOne(id, requester);

    const motorista = await this.motoristasRepository.findOne({ where: { id: motoristaId } });
    if (!motorista) throw new NotFoundException('Motorista não encontrado');
    if (motorista.tenantId !== veiculo.tenantId) {
      throw new ForbiddenException('Motorista pertence a outra operação');
    }
    if (motorista.status !== MotoristaSatus.ATIVO) {
      throw new ConflictException('Motorista não está ATIVO — não pode receber um veículo');
    }
    if (veiculo.motoristaId && veiculo.motoristaId !== motoristaId) {
      throw new ConflictException('Este veículo já está vinculado a outro motorista — desvincule antes');
    }
    const outroVeiculo = await this.veiculosRepository.findOne({ where: { motoristaId, id: Not(id) } });
    if (outroVeiculo) {
      throw new ConflictException('Este motorista já possui outro veículo vinculado');
    }

    await this.veiculosRepository.update(id, { motoristaId });
    this.audit('VEHICLE_ASSIGNED', veiculo, requester, { motoristaId, motoristaNome: motorista.name });
    return this.findOne(id);
  }

  private async veiculoDoMotorista(userId: string): Promise<Veiculo> {
    const motorista = await this.motoristasRepository.findOne({ where: { userId } });
    if (!motorista) throw new NotFoundException('Usuário autenticado não corresponde a um motorista');
    const veiculo = await this.veiculosRepository.findOne({ where: { motoristaId: motorista.id, tenantId: motorista.tenantId } });
    if (!veiculo) throw new NotFoundException('Nenhum veículo vinculado a este motorista ainda');
    return veiculo;
  }

  /** TELA-40 — id do veículo do motorista do JWT (fotos pelo app); nunca um id vindo do cliente. */
  async idDoVeiculoDoMotorista(userId: string): Promise<string> {
    return (await this.veiculoDoMotorista(userId)).id;
  }

  async getMeu(userId: string) {
    const veiculo = await this.veiculoDoMotorista(userId);

    const categoria = veiculo.serviceCategoryId
      ? await this.serviceCategoryRepository.findOne({ where: { id: veiculo.serviceCategoryId } })
      : null;

    return {
      id: veiculo.id,
      placa: veiculo.placa,
      marca: veiculo.marca,
      modelo: veiculo.modelo,
      ano: veiculo.ano,
      cor: veiculo.cor,
      fotoUrl: veiculo.fotoUrl,
      status: veiculo.status,
      blockReason: veiculo.blockReason,
      categoria: categoria ? { id: categoria.id, nome: categoria.name, serviceType: categoria.serviceType, vehicleType: categoria.vehicleType } : null,
    };
  }

  async getStats(requester: RequestingUser, tenantIdParam?: string) {
    const tenantId = scopedTenantId(requester, tenantIdParam);
    const query = this.veiculosRepository
      .createQueryBuilder('v')
      .where('v.deleted_at IS NULL');

    if (tenantId) query.andWhere('v.tenant_id = :tenantId', { tenantId });

    const [total, ativos, manutencao, bloqueados] = await Promise.all([
      query.getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.ATIVO }).getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.EM_MANUTENCAO }).getCount(),
      query.clone().andWhere('v.status = :s', { s: VeiculoStatus.BLOQUEADO }).getCount(),
    ]);

    return { total, ativos, manutencao, bloqueados };
  }
}
