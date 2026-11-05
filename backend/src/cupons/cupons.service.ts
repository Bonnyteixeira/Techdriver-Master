import {
  Injectable, NotFoundException, ConflictException, ForbiddenException, Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { Cupom, CupomStatus, TipoDesconto } from './entities/cupom.entity';
import { CupomUso } from './entities/cupom-uso.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { CreateCupomDto } from './dto/create-cupom.dto';
import { UpdateCupomDto } from './dto/update-cupom.dto';
import { ValidarCupomDto } from './dto/validar-cupom.dto';
import { MASTER_ROLES, Role } from '../roles/roles.enum';

export interface RequestingUser {
  sub?: string;
  role: Role | string;
  tenantId?: string | null;
}

// TD-A02 (Remediação Go-Live): cupom/desconto é decisão comercial do Franqueado
// (governança Matriz × Franqueado). Papéis Matriz (MASTER_ROLES) escolhem o
// tenant alvo; papéis de franquia ficam SEMPRE travados no próprio tenant do
// JWT — o tenantId do corpo/query é ignorado. Cupom de rede (tenant_id NULL)
// só pode ser criado/editado por MASTER_ROLES. Fail-closed: franquia sem
// tenantId no token é negada.
function isMaster(user: RequestingUser): boolean {
  return MASTER_ROLES.includes(user.role as Role);
}

function resolveScope(user: RequestingUser, tenantIdParam?: string | null): string | undefined {
  if (isMaster(user)) return tenantIdParam || undefined;
  if (user.tenantId) return user.tenantId;
  throw new ForbiddenException('Usuário sem operação (tenant) vinculada — acesso negado');
}

function assertCupomAccess(cupomTenantId: string | null | undefined, user: RequestingUser): void {
  if (isMaster(user)) return;
  if ((cupomTenantId ?? null) !== (user.tenantId ?? null)) {
    throw new ForbiddenException('Acesso negado a cupom de outra operação');
  }
}

@Injectable()
export class CuponsService {
  constructor(
    @InjectRepository(Cupom)
    private readonly repo: Repository<Cupom>,
    @InjectRepository(CupomUso)
    private readonly usosRepo: Repository<CupomUso>,
    // F3-15 — perfil do passageiro do JWT (limite por usuário na prévia);
    // opcional só para os testes antigos que montam o service sem ele.
    @Optional() @InjectRepository(Passageiro)
    private readonly passageirosRepo?: Repository<Passageiro>,
  ) {}

  async create(dto: CreateCupomDto, user: RequestingUser): Promise<Cupom> {
    // O tenant do cupom vem SEMPRE do usuário, nunca do dto.tenantId (franquia).
    let tenantId: string | null;
    if (isMaster(user)) {
      tenantId = dto.tenantId ?? null; // Master pode criar cupom de rede (null)
    } else if (user.tenantId) {
      if (dto.tenantId && dto.tenantId !== user.tenantId) {
        throw new ForbiddenException('Não é permitido criar cupom para outra operação');
      }
      tenantId = user.tenantId;
    } else {
      throw new ForbiddenException('Usuário sem operação (tenant) vinculada — acesso negado');
    }

    const codigo = dto.codigo.toUpperCase().trim();
    const existing = await this.repo.findOne({ where: { codigo } });
    if (existing) throw new ConflictException(`Código "${codigo}" já está em uso`);

    const cupom = this.repo.create({
      ...dto,
      tenantId,
      codigo,
      validoDe:  dto.validoDe  ? new Date(dto.validoDe)  : null,
      validoAte: dto.validoAte ? new Date(dto.validoAte) : null,
    });
    return this.repo.save(cupom);
  }

  async findAll(params: {
    user: RequestingUser;
    tenantId?: string;
    status?: CupomStatus;
    page?: number;
    limit?: number;
  }) {
    const { user, status, page = 1, limit = 20 } = params;
    const scope = resolveScope(user, params.tenantId);
    const q = this.repo.createQueryBuilder('c');
    if (scope) {
      // Franquia (ou Master com ?tenantId): cupons do tenant + cupons de rede.
      q.andWhere('(c.tenant_id = :tenantId OR c.tenant_id IS NULL)', { tenantId: scope });
    }
    // scope === undefined só acontece para Master sem ?tenantId => rede inteira.
    if (status) q.andWhere('c.status = :status', { status });
    const total = await q.getCount();
    const data  = await q.skip((page - 1) * limit).take(limit).orderBy('c.created_at', 'DESC').getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // requester opcional: chamado internamente (cupons-vinculados) sem checagem
  // aqui — aquele fluxo faz a própria validação de tenant sobre o cupom.
  async findOne(id: string, user?: RequestingUser): Promise<Cupom> {
    const cupom = await this.repo.findOne({ where: { id } });
    if (!cupom) throw new NotFoundException('Cupom não encontrado');
    if (user) assertCupomAccess(cupom.tenantId, user);
    return cupom;
  }

  async update(id: string, dto: UpdateCupomDto, user: RequestingUser): Promise<Cupom> {
    const cupom = await this.findOne(id, user);
    // Franquia não pode transferir cupom para outro tenant nem torná-lo de rede.
    if (!isMaster(user) && dto.tenantId !== undefined && dto.tenantId !== cupom.tenantId) {
      throw new ForbiddenException('Não é permitido alterar a operação do cupom');
    }

    if (dto.codigo && dto.codigo.toUpperCase().trim() !== cupom.codigo) {
      const existing = await this.repo.findOne({ where: { codigo: dto.codigo.toUpperCase().trim() } });
      if (existing) throw new ConflictException(`Código "${dto.codigo}" já está em uso`);
    }

    const payload: Partial<Cupom> = { ...dto as any };
    if (!isMaster(user)) delete (payload as any).tenantId;
    if (dto.codigo)   payload.codigo   = dto.codigo.toUpperCase().trim();
    if (dto.validoDe) payload.validoDe = new Date(dto.validoDe);
    if (dto.validoAte) payload.validoAte = new Date(dto.validoAte);

    await this.repo.update(id, payload);
    return this.findOne(id, user);
  }

  async ativar(id: string, user: RequestingUser): Promise<Cupom> {
    await this.findOne(id, user);
    await this.repo.update(id, { status: CupomStatus.ATIVO });
    return this.findOne(id, user);
  }

  async desativar(id: string, user: RequestingUser): Promise<Cupom> {
    await this.findOne(id, user);
    await this.repo.update(id, { status: CupomStatus.INATIVO });
    return this.findOne(id, user);
  }

  async remover(id: string, user: RequestingUser): Promise<void> {
    await this.findOne(id, user);
    await this.repo.delete(id);
  }

  async validar(dto: ValidarCupomDto, user: RequestingUser): Promise<{
    valido: boolean;
    desconto: number;
    mensagem: string;
    cupom?: Cupom;
  }> {
    const codigo = dto.codigo.toUpperCase().trim();
    // TD-A02/TD-B05: o cupom precisa pertencer à operação do solicitante
    // (ou ser de rede). Sem tenant no token => negado.
    const tenantId = user.tenantId ?? null;
    if (!tenantId && !isMaster(user)) {
      return { valido: false, desconto: 0, mensagem: 'Cupom não encontrado' };
    }
    // F3-15 — com operação no token, a prévia usa a MESMA validação do
    // create()/finalizar() (categoria + limite por usuário), em vez de dizer
    // "válido" e a corrida recusar depois. Passageiro logado: o limite por
    // usuário é contado pelo perfil do JWT, nunca pelo passageiroId do corpo.
    if (tenantId) {
      let passageiroId: string | undefined = dto.passageiroId;
      if (user.role === Role.PASSENGER) {
        const proprio = user.sub && this.passageirosRepo
          ? await this.passageirosRepo.findOne({ where: { userId: user.sub, tenantId }, select: { id: true } })
          : null;
        passageiroId = proprio?.id ?? undefined;
      }
      return this.validarParaCorrida({ codigo, tenantId, categoriaId: dto.categoriaId ?? null, passageiroId, valorCorrida: dto.valorCorrida });
    }
    const q = this.repo.createQueryBuilder('c').where('c.codigo = :codigo', { codigo });
    if (tenantId) {
      q.andWhere('(c.tenant_id = :tenantId OR c.tenant_id IS NULL)', { tenantId });
    }
    // Master sem tenant no token (raro nesta rota) enxerga qualquer cupom.
    const cupom = await q.getOne();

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
    // TD-B05: nunca deixar o desconto ultrapassar o valor da corrida.
    if (dto.valorCorrida) desconto = Math.min(desconto, dto.valorCorrida);

    return { valido: true, desconto: +desconto.toFixed(2), mensagem: 'Cupom válido', cupom };
  }

  /**
   * TD-B05: consumo atômico do cupom no fechamento da corrida. Impede que
   * requisições concorrentes ultrapassem `limiteUsoTotal` (TOCTOU). Retorna
   * `false` se o limite já foi atingido — o chamador deve então recusar o
   * desconto. `limiteUsoPorUsuario` continua a ser responsabilidade do
   * chamador (exige tabela de uso por (cupom, passageiro), fora deste escopo).
   */
  async consumirUso(id: string): Promise<boolean> {
    const res = await this.repo
      .createQueryBuilder()
      .update(Cupom)
      .set({ totalUsado: () => 'total_usado + 1' })
      .where('id = :id', { id })
      .andWhere('(limite_uso_total IS NULL OR total_usado < limite_uso_total)')
      .execute();
    return (res.affected ?? 0) > 0;
  }

  /** @deprecated use consumirUso() — mantido só por compatibilidade de assinatura. */
  async incrementarUso(id: string): Promise<void> {
    await this.consumirUso(id);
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

  // ─── Aplicação em Corridas (CorridasService) ────────────────────────────
  // Diferente de validar() acima (que resolve o tenant a partir do TOKEN de
  // quem valida — o passageiro logado), esta variante recebe o tenant/
  // categoria da PRÓPRIA CORRIDA explicitamente: necessário porque
  // CorridasService.create() pode ser chamado por um papel Matriz operando
  // em nome de outro tenant — o cupom precisa ser validado contra o tenant
  // da corrida, nunca contra o tenant do requester. Read-only: nunca
  // consome uso (ver registrarUsoAtomico) — só diz se o cupom é elegível
  // agora, usado tanto na criação (fail-fast) quanto no fechamento
  // (recálculo contra o valor final real).
  async validarParaCorrida(params: {
    codigo: string;
    tenantId: string;
    categoriaId?: string | null;
    // Opcional: quando ausente (pré-visualização antes de resolver o
    // passageiro), o check de limiteUsoPorUsuario é pulado — a validação
    // AUTORITATIVA (create()/finalizar() de CorridasService) sempre informa.
    passageiroId?: string;
    valorCorrida?: number;
  }): Promise<{ valido: boolean; desconto: number; mensagem: string; cupom?: Cupom }> {
    const codigo = params.codigo.toUpperCase().trim();
    const cupom = await this.repo.createQueryBuilder('c')
      .where('c.codigo = :codigo', { codigo })
      .andWhere('(c.tenant_id = :tenantId OR c.tenant_id IS NULL)', { tenantId: params.tenantId })
      .getOne();
    if (!cupom) return { valido: false, desconto: 0, mensagem: 'Cupom não encontrado' };
    if (cupom.status !== CupomStatus.ATIVO) return { valido: false, desconto: 0, mensagem: 'Cupom inativo ou expirado' };

    const agora = new Date();
    if (cupom.validoDe && agora < cupom.validoDe) return { valido: false, desconto: 0, mensagem: 'Cupom ainda não está válido' };
    if (cupom.validoAte && agora > cupom.validoAte) {
      await this.repo.update(cupom.id, { status: CupomStatus.EXPIRADO });
      return { valido: false, desconto: 0, mensagem: 'Cupom expirado' };
    }
    // Cupom específico de categoria — a corrida sem essa categoria (ou de
    // outra) não pode usá-lo. Cupom.categoriaId null = vale pra qualquer categoria.
    if (cupom.categoriaId && cupom.categoriaId !== (params.categoriaId ?? null)) {
      return { valido: false, desconto: 0, mensagem: 'Cupom não é válido para a categoria desta corrida' };
    }
    if (cupom.limiteUsoTotal !== null && cupom.totalUsado >= cupom.limiteUsoTotal) {
      return { valido: false, desconto: 0, mensagem: 'Limite de uso atingido' };
    }
    if (params.valorCorrida !== undefined && params.valorCorrida < Number(cupom.valorMinimoCorrida)) {
      return { valido: false, desconto: 0, mensagem: `Valor mínimo da corrida é R$ ${Number(cupom.valorMinimoCorrida).toFixed(2)}` };
    }
    // limiteUsoPorUsuario: cupom_usos (não o contador agregado totalUsado) é
    // quem sustenta este check — ver comentário na entidade CupomUso.
    if (cupom.limiteUsoPorUsuario && params.passageiroId) {
      const usosDoPassageiro = await this.usosRepo.count({ where: { cupomId: cupom.id, passageiroId: params.passageiroId } });
      if (usosDoPassageiro >= cupom.limiteUsoPorUsuario) {
        return { valido: false, desconto: 0, mensagem: 'Você já utilizou este cupom o número máximo de vezes permitido' };
      }
    }

    let desconto: number;
    if (cupom.tipoDesconto === TipoDesconto.PERCENTUAL) {
      desconto = params.valorCorrida ? (params.valorCorrida * Number(cupom.valorDesconto)) / 100 : 0;
    } else {
      desconto = Number(cupom.valorDesconto);
    }
    // TD-B05: nunca deixar o desconto ultrapassar o valor da corrida.
    if (params.valorCorrida !== undefined) desconto = Math.min(desconto, params.valorCorrida);
    desconto = Math.max(0, +desconto.toFixed(2));

    return { valido: true, desconto, mensagem: 'Cupom válido', cupom };
  }

  /**
   * Consumo atômico e definitivo do cupom no FECHAMENTO da corrida (nunca na
   * criação — a corrida pode ser cancelada antes disso, e o uso não pode ser
   * "devolvido"). Reúne, numa única transação com lock pessimista na linha
   * do cupom (mesmo padrão de WalletsService.bloquearSaldo/ajustarSaldo —
   * lock → reconfere → escreve), as duas garantias de concorrência deste
   * ciclo:
   *   • limiteUsoTotal      — reconferido sob lock.
   *   • limiteUsoPorUsuario — COUNT em cupom_usos sob o MESMO lock, então
   *                           duas corridas concorrentes do mesmo passageiro
   *                           nunca passam ambas pela contagem antes de a
   *                           primeira ter commitado sua linha.
   * `uq_cupom_usos_corrida` (índice único em corrida_id) é a última linha de
   * defesa: mesmo em retry desta função pra a mesma corrida, só a primeira
   * chamada grava — as demais recebem `aplicado:false` sem duplicar o uso.
   */
  async registrarUsoAtomico(params: {
    cupomId: string;
    passageiroId: string;
    corridaId: string;
    tenantId: string;
    valorDesconto: number;
  }, transacao?: EntityManager): Promise<{ aplicado: boolean; motivo?: string }> {
    if (!(params.valorDesconto > 0)) return { aplicado: false, motivo: 'Desconto zerado' };

    // P0-09 / RN-063 — dentro da transação do fechamento da corrida: o uso do
    // cupom commita (ou desfaz) junto com a trava FINALIZADA e os valores. O
    // SAVEPOINT isola um 23505 de uq_cupom_usos_corrida (desfaz só o
    // increment + insert e devolve aplicado:false) sem abortar o fechamento.
    if (transacao) {
      await transacao.query('SAVEPOINT cupom_uso');
      try {
        const r = await this.consumirSobLock(transacao, params);
        await transacao.query('RELEASE SAVEPOINT cupom_uso');
        return r;
      } catch (err: any) {
        await transacao.query('ROLLBACK TO SAVEPOINT cupom_uso');
        if (err?.code === '23505') return { aplicado: false, motivo: 'Cupom já consumido por esta corrida' };
        throw err;
      }
    }

    return this.repo.manager.transaction((manager) => this.consumirSobLock(manager, params)).catch((err: any) => {
      if (err?.code === '23505') return { aplicado: false, motivo: 'Cupom já consumido por esta corrida' };
      throw err;
    });
  }

  private async consumirSobLock(manager: EntityManager, params: {
    cupomId: string; passageiroId: string; corridaId: string; tenantId: string; valorDesconto: number;
  }): Promise<{ aplicado: boolean; motivo?: string }> {
    // Mesmo corpo de antes (lock → reconfere → escreve), agora reaproveitado
    // pela transação própria e pela transação do fechamento da corrida.
    {
      const cupomRepo = manager.getRepository(Cupom);
      const usosRepo = manager.getRepository(CupomUso);

      const cupom = await cupomRepo.findOne({ where: { id: params.cupomId }, lock: { mode: 'pessimistic_write' } });
      if (!cupom) return { aplicado: false, motivo: 'Cupom não encontrado' };
      if (cupom.status !== CupomStatus.ATIVO) return { aplicado: false, motivo: 'Cupom não está mais ativo' };
      if (cupom.validoAte && new Date() > cupom.validoAte) return { aplicado: false, motivo: 'Cupom expirou' };
      if (cupom.limiteUsoTotal !== null && cupom.totalUsado >= cupom.limiteUsoTotal) {
        return { aplicado: false, motivo: 'Limite total de uso esgotado' };
      }
      if (cupom.limiteUsoPorUsuario) {
        const usosDoPassageiro = await usosRepo.count({ where: { cupomId: cupom.id, passageiroId: params.passageiroId } });
        if (usosDoPassageiro >= cupom.limiteUsoPorUsuario) {
          return { aplicado: false, motivo: 'Limite de uso por usuário esgotado' };
        }
      }
      const jaRegistrado = await usosRepo.findOne({ where: { corridaId: params.corridaId } });
      if (jaRegistrado) return { aplicado: false, motivo: 'Cupom já consumido por esta corrida' };

      // increment() e save() ficam DENTRO da mesma transação sem catch aqui —
      // uma violação de unique (23505 em uq_cupom_usos_corrida, o gatilho que
      // o pré-check acima não pegou por uma corrida de milissegundos) precisa
      // dar ROLLBACK no increment também; capturar e "engolir" o erro aqui
      // deixaria a transação COMMITAR o incremento de totalUsado mesmo tendo
      // devolvido aplicado:false pro chamador — um totalUsado fantasma. O
      // catch que traduz 23505 em `{aplicado:false}` fica FORA da transação
      // (ver abaixo), depois do rollback já ter desfeito o increment.
      await cupomRepo.increment({ id: cupom.id }, 'totalUsado', 1);
      await usosRepo.save(usosRepo.create({
        cupomId: cupom.id, passageiroId: params.passageiroId, corridaId: params.corridaId,
        tenantId: params.tenantId, valorDesconto: params.valorDesconto,
      }));
      return { aplicado: true };
    }
  }
}
