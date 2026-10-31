import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, EntityManager } from 'typeorm';
import { MAPA_DADOS_PESSOAIS } from './lgpd-data-map';
import { ConsentRecord } from './entities/consent-record.entity';
import { LgpdRequest, LgpdRequestType, LgpdRequestStatus } from './entities/lgpd-request.entity';
import { AccountDeletionReason } from './entities/account-deletion-reason.entity';
import { CreateAccountDeletionRequestDto } from './dto/create-account-deletion-request.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { Motorista } from '../motoristas/entities/motorista.entity';
import { Passageiro } from '../passageiros/entities/passageiro.entity';
import { ADMIN_ROLES, Role } from '../roles/roles.enum';

export interface LgpdRequester {
  role: Role | string;
  tenantId?: string | null;
}

// GATE FINAL (Zero Ressalvas) — ressalva 02: máquina de estados formal. Uma
// solicitação CONCLUIDO/RECUSADO era reexecutável (export/anonymize não
// checavam status nenhum) — qualquer chamada repetida rodava de novo.
// Terminais (CONCLUIDO/RECUSADO) não têm NENHUMA transição de saída.
const LGPD_TRANSICOES: Record<LgpdRequestStatus, LgpdRequestStatus[]> = {
  [LgpdRequestStatus.PENDENTE]: [LgpdRequestStatus.EM_ANDAMENTO, LgpdRequestStatus.RECUSADO],
  [LgpdRequestStatus.EM_ANDAMENTO]: [LgpdRequestStatus.APROVADO, LgpdRequestStatus.RECUSADO],
  [LgpdRequestStatus.APROVADO]: [LgpdRequestStatus.CONCLUIDO, LgpdRequestStatus.RECUSADO],
  [LgpdRequestStatus.CONCLUIDO]: [],
  [LgpdRequestStatus.RECUSADO]: [],
};

@Injectable()
export class LgpdService {
  constructor(
    @InjectRepository(ConsentRecord)
    private readonly consentRepo: Repository<ConsentRecord>,

    @InjectRepository(LgpdRequest)
    private readonly requestRepo: Repository<LgpdRequest>,

    @InjectRepository(AccountDeletionReason)
    private readonly deletionReasonRepo: Repository<AccountDeletionReason>,

    @InjectRepository(Motorista)
    private readonly motoristaRepo: Repository<Motorista>,

    @InjectRepository(Passageiro)
    private readonly passageiroRepo: Repository<Passageiro>,

    private readonly auditLogsService: AuditLogsService,
    private readonly dataSource: DataSource,
  ) {}

  // ─── RN-LGPD-001 / §Registro de Consentimento ──────────────────────────────

  async recordConsent(params: {
    userId: string;
    tenantId?: string;
    termVersion: string;
    ip?: string;
    // Onboarding do passageiro (BR-PASS-009) — qual documento foi aceito.
    // Omitido = 'TERMOS_GERAL' (default da coluna), mesmo comportamento de
    // antes desta coluna existir — chamadores existentes (motoristas.service.ts,
    // passageiros.service.ts) não precisam passar isto.
    documentType?: string;
  }): Promise<ConsentRecord> {
    const record = this.consentRepo.create({
      ...params,
      consentedAt: new Date(),
    });
    const saved = await this.consentRepo.save(record);
    void this.auditLogsService.log({
      tenantId: params.tenantId,
      userId: params.userId,
      action: 'CONSENT_RECORDED',
      resource: 'consent_records',
      resourceId: saved.id,
      ip: params.ip,
    });
    return saved;
  }

  // ─── RN-LGPD-003 / §Direitos dos Titulares ─────────────────────────────────

  // GATE SECURITY 1.0 (achado crítico): nada aqui validava que `userId` de
  // fato pertence a `tenantId` — o controller só comparava `dto.tenantId`
  // (auto-declarado por quem cria a solicitação) contra o tenant do
  // requisitante, então um TENANT_ADMIN podia abrir uma solicitação com o
  // `userId` de um titular de OUTRA franquia e `tenantId` da própria, passar
  // no `assertTenantAccess`, e depois chamar /export ou /anonymize contra o
  // titular alheio. `resolveOwnerTenantId` cruza o tenant real do titular
  // (users/motoristas/passageiros) — a única fonte confiável.
  private async resolveOwnerTenantId(userId: string): Promise<string | null> {
    const [userRow] = await this.dataSource.query(`SELECT tenant_id FROM users WHERE id = $1`, [userId]);
    if (userRow?.tenant_id) return userRow.tenant_id;
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (motorista) return motorista.tenantId;
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    return passageiro?.tenantId ?? null;
  }

  async assertOwnership(userId: string, requester: LgpdRequester): Promise<void> {
    if (ADMIN_ROLES.includes(requester.role as Role)) return;
    const ownerTenantId = await this.resolveOwnerTenantId(userId);
    if (ownerTenantId === null || ownerTenantId !== (requester.tenantId ?? null)) {
      throw new ForbiddenException('Titular pertence a outra operação (tenant) — acesso negado');
    }
  }

  async createRequest(
    params: {
      userId: string;
      tenantId?: string;
      requestType: LgpdRequestType;
      description?: string;
      ip?: string;
    },
    requester?: LgpdRequester,
  ): Promise<LgpdRequest> {
    if (requester) await this.assertOwnership(params.userId, requester);
    const req = this.requestRepo.create(params);
    const saved = await this.requestRepo.save(req);
    void this.auditLogsService.log({
      tenantId: params.tenantId,
      userId: params.userId,
      action: `LGPD_REQUEST_${params.requestType}`,
      resource: 'lgpd_requests',
      resourceId: saved.id,
      ip: params.ip,
    });
    return saved;
  }

  async findRequests(userId?: string, tenantId?: string, page = 1, limit = 20) {
    const query = this.requestRepo.createQueryBuilder('r');
    if (userId) query.andWhere('r.user_id = :userId', { userId });
    if (tenantId) query.andWhere('r.tenant_id = :tenantId', { tenantId });
    const total = await query.getCount();
    const data = await query
      .orderBy('r.created_at', 'DESC')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findRequestById(id: string): Promise<LgpdRequest> {
    const req = await this.requestRepo.findOne({ where: { id } });
    if (!req) throw new NotFoundException('Solicitação LGPD não encontrada');
    return req;
  }

  // Lançada por qualquer transição de status fora de LGPD_TRANSICOES —
  // auditada ANTES de lançar (FASE "toda tentativa inválida gera auditoria/
  // retorna erro controlado" do Gate Final). Usada pelo PATCH manual
  // (updateRequestStatus).
  private async assertTransicaoValida(req: LgpdRequest, alvo: LgpdRequestStatus, userId: string | undefined, acao: string): Promise<void> {
    if (alvo === req.status) return;
    if (!LGPD_TRANSICOES[req.status]?.includes(alvo)) {
      void this.auditLogsService.log({
        tenantId: req.tenantId, userId, action: 'LGPD_TRANSICAO_INVALIDA', resource: 'lgpd_requests', resourceId: req.id,
        metadata: { de: req.status, para: alvo, acaoTentada: acao },
      });
      throw new ConflictException(`Solicitação LGPD em status "${req.status}" não permite "${acao}" (exigido: transição para ${alvo}).`);
    }
  }

  // Guarda de EXECUÇÃO (export/anonymize): diferente da guarda de transição
  // acima, aqui NÃO existe no-op — pedir pra executar de novo uma solicitação
  // já CONCLUIDO/RECUSADO é sempre rejeitado, nunca silenciosamente aceito
  // (é exatamente o reprocessamento que a ressalva 02 pedia pra fechar).
  private async assertAprovado(req: LgpdRequest, userId: string | undefined, acao: string): Promise<void> {
    if (req.status !== LgpdRequestStatus.APROVADO) {
      void this.auditLogsService.log({
        tenantId: req.tenantId, userId, action: 'LGPD_EXECUCAO_INVALIDA', resource: 'lgpd_requests', resourceId: req.id,
        metadata: { statusAtual: req.status, acaoTentada: acao },
      });
      throw new ConflictException(`Solicitação LGPD precisa estar APROVADA para ${acao} — status atual: ${req.status}.`);
    }
  }

  async updateRequestStatus(
    id: string,
    respondedByUserId: string,
    status?: LgpdRequestStatus,
    responseNotes?: string,
  ): Promise<LgpdRequest> {
    const req = await this.findRequestById(id);
    if (status) {
      await this.assertTransicaoValida(req, status, respondedByUserId, `mudar status para ${status}`);
      req.status = status;
    }
    if (responseNotes !== undefined) req.responseNotes = responseNotes;
    if (status && status !== LgpdRequestStatus.PENDENTE) req.respondedAt = new Date();
    const saved = await this.requestRepo.save(req);
    void this.auditLogsService.log({
      tenantId: req.tenantId,
      userId: respondedByUserId,
      action: 'LGPD_REQUEST_UPDATED',
      resource: 'lgpd_requests',
      resourceId: saved.id,
    });
    return saved;
  }

  // ─── "Excluir Conta" (app motorista/passageiro) — BR-DEL-001..008 ──────────
  // Self-service sobre o motor de LGPD já existente (createRequest acima) —
  // ver account-deletion-driver.controller.ts/account-deletion-passenger.controller.ts.
  // Nunca aceita userId/tenantId do corpo da requisição, sempre resolvidos
  // pelo JWT.

  // O `userId` (User.id) é compartilhado pelos dois perfis, mas cada um tem
  // sua própria tabela/tenantId — tenta Motorista primeiro (perfil mais
  // comum a chamar isto historicamente), cai pra Passageiro se não achar.
  // Nenhum dos dois achar (conta sem perfil operacional vinculado ainda) =
  // tenantId null, mesmo comportamento de antes desta generalização.
  private async resolveTenantId(userId: string): Promise<string | undefined> {
    const motorista = await this.motoristaRepo.findOne({ where: { userId } });
    if (motorista) return motorista.tenantId;
    const passageiro = await this.passageiroRepo.findOne({ where: { userId } });
    return passageiro?.tenantId;
  }

  async listDeletionReasons(userId: string): Promise<AccountDeletionReason[]> {
    const tenantId = await this.resolveTenantId(userId);
    return this.deletionReasonRepo
      .createQueryBuilder('r')
      .where('(r.tenant_id IS NULL OR r.tenant_id = :tenantId)', { tenantId: tenantId ?? null })
      .andWhere('r.ativo = true')
      .orderBy('r.ordem', 'ASC')
      .getMany();
  }

  // BR-DEL-003/004/005: gera protocolo único (mesmo esquema EXC-ANO-00001 de
  // support.service.ts/PROTOCOLO_PREFIXO) e registra o motivo obrigatório.
  // Idempotente: uma solicitação PENDENTE/EM_ANDAMENTO já existente do mesmo
  // usuário devolve o protocolo dela em vez de abrir uma segunda — evita
  // duplicar solicitação por reenvio duplo/retry de rede.
  async createDeletionRequestSelf(userId: string, dto: CreateAccountDeletionRequestDto, ip?: string): Promise<LgpdRequest> {
    const tenantId = await this.resolveTenantId(userId);

    const existing = await this.requestRepo.findOne({
      where: [
        { userId, requestType: LgpdRequestType.EXCLUSAO, status: LgpdRequestStatus.PENDENTE },
        { userId, requestType: LgpdRequestType.EXCLUSAO, status: LgpdRequestStatus.EM_ANDAMENTO },
      ],
    });
    if (existing) return existing;

    const reason = await this.deletionReasonRepo.findOne({ where: { id: dto.reasonId, ativo: true } });
    if (!reason) throw new BadRequestException('Motivo de exclusão inválido.');

    const ano = new Date().getFullYear();
    const totalNoAno = await this.requestRepo
      .createQueryBuilder('r')
      .where('r.request_type = :tipo', { tipo: LgpdRequestType.EXCLUSAO })
      .andWhere('EXTRACT(YEAR FROM r.created_at) = :ano', { ano })
      .getCount();
    const protocolo = `EXC-${ano}-${String(totalNoAno + 1).padStart(5, '0')}`;

    const description = dto.comments ? `${reason.nome} — ${dto.comments}` : reason.nome;

    const req = this.requestRepo.create({
      userId,
      tenantId,
      requestType: LgpdRequestType.EXCLUSAO,
      status: LgpdRequestStatus.PENDENTE,
      description,
      protocolo,
      ip,
    });
    const saved = await this.requestRepo.save(req);
    void this.auditLogsService.log({
      tenantId,
      userId,
      action: 'LGPD_REQUEST_EXCLUSAO',
      resource: 'lgpd_requests',
      resourceId: saved.id,
      ip,
    });
    return saved;
  }

  // ─── §Portabilidade — RN-LGPD-004 ──────────────────────────────────────────
  // O titular pode ser um usuário administrativo (tabela users) OU um motorista/
  // passageiro (tabelas próprias, sem conta em users) — recordConsent já é chamado
  // com o id de qualquer uma das três, então export/anonimização precisam checar
  // as três em vez de assumir só `users`.

  // GATE FINAL (Zero Ressalvas) — ressalva 02: recebe a solicitação inteira
  // (não só userId/tenantId soltos) porque agora precisa do `status` atual —
  // só executa a partir de APROVADO, nunca em PENDENTE/EM_ANDAMENTO (ainda
  // não aprovado) nem em CONCLUIDO/RECUSADO (já terminou — reexecução
  // bloqueada, sem exceção de no-op). O controller continua responsável por
  // mover pra CONCLUIDO depois (updateRequestStatus), mesma sequência de
  // antes — só a guarda de "pode executar?" é nova.
  async exportUserData(request: LgpdRequest, requester?: LgpdRequester, respondedByUserId?: string): Promise<PacotePortabilidade> {
    const { userId, tenantId } = request;
    if (requester) await this.assertOwnership(userId, requester);
    await this.assertAprovado(request, respondedByUserId, 'exportar dados (portabilidade)');
    const ids = await this.resolverTitular(userId);
    const pacote = await this.montarPacotePortabilidade(ids);

    void this.auditLogsService.log({
      tenantId,
      userId: respondedByUserId,
      action: 'DATA_EXPORT',
      resource: 'users',
      resourceId: userId,
      metadata: { via: 'painel', lgpdRequestId: request.id, secoes: pacote.resumo.secoes, registros: pacote.resumo.registros },
    });
    return pacote;
  }

  // ─── Motor do Mapa de Dados Pessoais (lgpd-data-map.ts) ─────────────────────

  // Um titular é identificado pelo `userId` da solicitação, que pode ser um
  // users.id (autocadastro/app — perfis ligados por user_id) OU, em cadastros
  // legados feitos pelo Painel sem conta de login, o próprio motoristas.id/
  // passageiros.id. Resolve os DOIS casos — casar só `id = userId` (como era)
  // deixava todo perfil de autocadastro fora da exportação e da anonimização.
  async resolverTitular(userId: string, manager?: EntityManager): Promise<IdsTitular> {
    const q = (sql: string) => (manager ?? this.dataSource).query(sql, [userId]) as Promise<Array<{ id: string }>>;
    const [u, m, p, h] = await Promise.all([
      q(`SELECT id FROM users WHERE id = $1`),
      q(`SELECT id FROM motoristas WHERE user_id = $1 OR id = $1`),
      q(`SELECT id FROM passageiros WHERE user_id = $1 OR id = $1`),
      q(`SELECT id FROM hr_employees WHERE user_id = $1`),
    ]);
    const ids = (rows: Array<{ id: string }>) => rows.map((r) => r.id);
    // Veículos dos perfis de motorista (inclui os já removidos — soft delete
    // não apaga as fotos, e elas também saem numa exclusão).
    const v = m.length
      ? ((await (manager ?? this.dataSource).query(`SELECT id FROM veiculos WHERE motorista_id = ANY($1::uuid[])`, [ids(m)])) as Array<{ id: string }>)
      : [];
    const titular: IdsTitular = { U: ids(u), M: ids(m), P: ids(p), H: ids(h), V: ids(v), TODOS: [] };
    titular.TODOS = [...new Set([...titular.U, ...titular.M, ...titular.P])];
    if (titular.TODOS.length === 0 && titular.H.length === 0) {
      throw new NotFoundException('Titular não encontrado (sem conta, perfil de motorista/passageiro ou cadastro de RH)');
    }
    return titular;
  }

  // Portabilidade (RN-LGPD-004, art. 18 V): JSON estruturado por seção/tabela,
  // cada uma dizendo o que acontece com ela numa exclusão. Qualquer erro de SQL
  // PROPAGA — um export incompleto entregue como se fosse completo é pior que
  // uma falha (antes: Promise.allSettled engolia a falha e devolvia null).
  async montarPacotePortabilidade(ids: IdsTitular): Promise<PacotePortabilidade> {
    const secoes: SecaoPortabilidade[] = [];
    for (const regra of MAPA_DADOS_PESSOAIS) {
      if (!regra.exportar) continue;
      for (const chave of regra.chaves) {
        const alvo = ids[chave.conjunto];
        if (alvo.length === 0) continue;
        const limite = regra.limiteExport ?? 1000;
        const colunas = regra.exportar.map((c) => `"${c}"`).join(', ');
        const rows: Record<string, unknown>[] = await this.dataSource.query(
          `SELECT ${colunas} FROM "${regra.tabela}" WHERE "${chave.coluna}" = ANY($1::uuid[]) LIMIT ${limite + 1}`,
          [alvo],
        );
        if (rows.length === 0) continue;
        secoes.push({
          categoria: regra.categoria,
          tabela: regra.tabela,
          vinculo: chave.coluna,
          tratamentoNaExclusao: regra.acao,
          ...(regra.baseLegal ? { baseLegalRetencao: regra.baseLegal } : {}),
          truncado: rows.length > limite,
          registros: rows.slice(0, limite),
        });
      }
    }
    const registros = secoes.reduce((s, x) => s + x.registros.length, 0);
    return {
      formato: 'techdriver.lgpd.portabilidade/v1',
      geradoEm: new Date().toISOString(),
      fundamento: 'Lei 13.709/2018 (LGPD), art. 18, II e V — acesso e portabilidade',
      titular: { contas: ids.U, perfisMotorista: ids.M, perfisPassageiro: ids.P, cadastrosRH: ids.H },
      resumo: { secoes: secoes.length, registros, truncadas: secoes.filter((s) => s.truncado).map((s) => s.tabela) },
      secoes,
    };
  }

  // Exclusão (RN-LGPD-005, art. 18 VI): aplica o mapa inteiro numa ÚNICA
  // transação — ou o titular sai por completo, ou nada muda (antes: 4
  // UPDATEs soltos em Promise.all; uma falha no meio deixava anonimização
  // parcial). Devolve linhas afetadas por tabela, gravadas na auditoria.
  async anonimizarTitular(userId: string): Promise<Record<string, number>> {
    return this.dataSource.transaction(async (manager) => {
      const ids = await this.resolverTitular(userId, manager);
      const rotulo = `ANONIMIZADO_${userId.replace(/-/g, '').slice(0, 12)}`;
      const afetadas: Record<string, number> = {};
      for (const regra of MAPA_DADOS_PESSOAIS) {
        if (regra.acao === 'RETER' && !regra.set) continue;
        for (const chave of regra.chaves) {
          const alvo = ids[chave.conjunto];
          if (alvo.length === 0) continue;
          const where = `"${chave.coluna}" = ANY($1::uuid[])`;
          let sql: string;
          if (regra.acao === 'EXCLUIR') {
            sql = `DELETE FROM "${regra.tabela}" WHERE ${where}`;
          } else {
            const sets = Object.entries(regra.set ?? {}).map(([col, expr]) => `"${col}" = ${expr}`).join(', ');
            sql = `UPDATE "${regra.tabela}" SET ${sets} WHERE ${where}`;
          }
          const usaRotulo = regra.acao !== 'EXCLUIR' && Object.values(regra.set ?? {}).some((e) => e.includes('$2'));
          const res = await manager.query(sql, usaRotulo ? [alvo, rotulo] : [alvo]);
          // pg devolve [rows, rowCount] para UPDATE/DELETE via TypeORM.
          const n = Array.isArray(res) && typeof res[1] === 'number' ? res[1] : 0;
          const k = `${regra.tabela}.${chave.coluna}`;
          afetadas[k] = (afetadas[k] ?? 0) + n;
        }
      }
      return afetadas;
    });
  }

  // ─── §Anonimização ──────────────────────────────────────────────────────────

  async anonymizeUser(request: LgpdRequest, requester?: LgpdRequester, respondedByUserId?: string): Promise<void> {
    const { userId, tenantId } = request;
    if (requester) await this.assertOwnership(userId, requester);
    await this.assertAprovado(request, respondedByUserId, 'anonimizar titular (irreversível)');
    const afetadas = await this.anonimizarTitular(userId);
    void this.auditLogsService.log({
      tenantId,
      userId: respondedByUserId,
      action: 'USER_ANONYMIZED',
      resource: 'users',
      resourceId: userId,
      metadata: { lgpdRequestId: request.id, linhasAfetadas: afetadas },
    });
  }
}

export interface IdsTitular {
  U: string[];
  M: string[];
  P: string[];
  H: string[];
  /** Veículos dos perfis de motorista do titular. */
  V: string[];
  TODOS: string[];
}

export interface SecaoPortabilidade {
  categoria: string;
  tabela: string;
  vinculo: string;
  tratamentoNaExclusao: string;
  baseLegalRetencao?: string;
  truncado: boolean;
  registros: Record<string, unknown>[];
}

export interface PacotePortabilidade {
  formato: string;
  geradoEm: string;
  fundamento: string;
  titular: { contas: string[]; perfisMotorista: string[]; perfisPassageiro: string[]; cadastrosRH: string[] };
  resumo: { secoes: number; registros: number; truncadas: string[] };
  secoes: SecaoPortabilidade[];
}
