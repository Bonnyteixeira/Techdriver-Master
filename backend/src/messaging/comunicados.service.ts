import { Injectable, ForbiddenException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { Comunicado } from './entities/comunicado.entity';
import { CreateComunicadoDto } from './dto/comunicado.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { UsersService } from '../users/users.service';
import { ADMIN_ROLES } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role?: string;
  tenantId?: string | null;
}

// P8 (hardening) — Central de Comunicação: "Comunicados oficiais" era 100%
// localStorage (achado da auditoria) — uma tela de CRUD completa que
// aparentava produção real, mas cada comunicado só existia no navegador de
// quem o "publicou". `list()` mescla os comunicados de rede (tenantId nulo)
// com os do próprio tenant, mesmo padrão de merge já usado em Cercas
// Geográficas/DispatchSettings.
@Injectable()
export class ComunicadosService {
  constructor(
    @InjectRepository(Comunicado)
    private readonly repo: Repository<Comunicado>,
    private readonly auditLogsService: AuditLogsService,
    private readonly usersService: UsersService,
  ) {}

  async list(tenantId: string | null): Promise<Comunicado[]> {
    const rede = await this.repo.find({ where: { tenantId: IsNull() } });
    const proprios = tenantId ? await this.repo.find({ where: { tenantId } }) : [];
    return [...rede, ...proprios].sort((a, b) => new Date(b.dataPublicacao).getTime() - new Date(a.dataPublicacao).getTime());
  }

  async create(tenantId: string | null, dto: CreateComunicadoDto, requester: RequestingUser): Promise<Comunicado> {
    // JWT não carrega o nome do usuário (só sub/email/role/tenantId) — busca
    // o nome real pra não gravar um autor genérico no comunicado publicado.
    const autor = requester.sub ? await this.usersService.findOne(requester.sub).catch(() => null) : null;
    const criado = await this.repo.save(
      this.repo.create({
        ...dto,
        tenantId,
        autorId: requester.sub ?? 'desconhecido',
        autorNome: autor?.name ?? 'Usuário',
        dataPublicacao: dto.dataPublicacao ? new Date(dto.dataPublicacao) : new Date(),
      }),
    );
    void this.auditLogsService.log({ tenantId: tenantId ?? undefined, userId: requester.sub, action: 'COMUNICADO_PUBLICACAO', resource: 'comunicados', resourceId: criado.id, metadata: { titulo: criado.titulo } });
    return criado;
  }

  async remove(id: string, requester: RequestingUser): Promise<void> {
    const atual = await this.repo.findOne({ where: { id } });
    if (!atual) throw new NotFoundException('Comunicado não encontrado');
    // RBAC-03 (RBAC Platform Review): papel de franquia só remove comunicado do
    // PRÓPRIO tenant — nunca um comunicado de rede (tenantId null) nem de outra
    // franquia. Matriz (ADMIN_ROLES) remove qualquer um.
    const isAdmin = requester.role ? ADMIN_ROLES.includes(requester.role as any) : false;
    if (!isAdmin && (atual.tenantId ?? null) !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Você só pode remover comunicados da sua própria operação');
    }
    await this.repo.delete(id);
    void this.auditLogsService.log({ tenantId: atual.tenantId ?? undefined, userId: requester.sub, action: 'COMUNICADO_EXCLUSAO', resource: 'comunicados', resourceId: id });
  }
}
