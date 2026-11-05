import {
  Injectable, NotFoundException, BadRequestException, Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';

import { Atendimento, CanalAtendimento, TipoDestinoAtendimento, StatusAtendimento } from './entities/atendimento.entity';
import { ClienteFrequente } from './entities/cliente-frequente.entity';
import { ConfiguracaoCentralAtendimento } from './entities/configuracao-central-atendimento.entity';
import {
  CriarAtendimentoDto, CancelarAtendimentoDto, TipoSolicitacao,
  CriarClienteFrequenteDto, AtualizarClienteFrequenteDto,
  AtualizarConfiguracaoDto, ExportarCsvDto, RecursoExportavel, ListarAtendimentosQueryDto,
} from './dto/central-atendimento.dto';

import { CorridasService } from '../corridas/corridas.service';
import { CorridasAgendadasService } from '../corridas/corridas-agendadas.service';
import { PassageirosService } from '../passageiros/passageiros.service';
import { Corrida } from '../corridas/entities/corrida.entity';
import { ServiceCategory } from '../service-categories/entities/service-category.entity';
import { User } from '../users/entities/user.entity';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { MetricsService } from '../observability/metrics.service';
import { resolveTenantScope, assertTenantAccess } from '../common/utils/tenant-scope.util';
import { Role } from '../roles/roles.enum';

export interface Requester {
  role: Role;
  tenantId?: string | null;
  sub?: string;
  ip?: string;
}

export type PeriodoDashboard = 'Hoje' | '7 Dias' | '30 Dias' | '90 Dias' | '12 Meses';
const JANELA_DIAS: Record<PeriodoDashboard, number> = {
  'Hoje': 1, '7 Dias': 7, '30 Dias': 30, '90 Dias': 90, '12 Meses': 365,
};

function onlyDigits(v: string | undefined | null): string {
  return (v ?? '').replace(/\D/g, '');
}

// GATE 7 FINAL HARDENING (Fase 5) — CSV/Formula Injection. `exportarCsv`
// despeja campos livres do operador (clienteNome, endereços, observações)
// direto no CSV; sem isto, um valor começando com =/+/-/@ (ou tab/CR, os
// vetores clássicos de DDE) abre como fórmula ativa quando outro
// admin/operador abre o export no Excel/LibreOffice. O escape de aspas do
// CSV em si não neutraliza isso — é uma camada de sanitização diferente. Só
// prefixamos com aspas simples (padrão OWASP) quando o primeiro char é um
// gatilho de fórmula; nunca mexe em números/valores legítimos.
const CSV_FORMULA_TRIGGERS = new Set(['=', '+', '-', '@', '\t', '\r']);
function csvFormulaSafe(cell: string | number): string {
  const raw = String(cell);
  const safe = CSV_FORMULA_TRIGGERS.has(raw[0]) ? `'${raw}` : raw;
  return safe.replace(/"/g, '""');
}

// Escopo de tenant para ESCRITA/LEITURA de recurso concreto: papel Matriz
// escolhe via `tenantId` (obrigatório aqui — nunca escopo de rede numa
// escrita), papel de franquia/ATTENDANT trava no próprio tenant do JWT.
function scopeWrite(requester: Requester, tenantIdParam?: string): string {
  const scoped = resolveTenantScope(requester, tenantIdParam);
  if (!scoped) {
    throw new BadRequestException('Informe a franquia (tenantId) — operação de rede não é permitida aqui.');
  }
  return scoped;
}

@Injectable()
export class CentralAtendimentoService {
  private readonly logger = new Logger(CentralAtendimentoService.name);

  constructor(
    @InjectRepository(Atendimento) private readonly atendimentosRepo: Repository<Atendimento>,
    @InjectRepository(ClienteFrequente) private readonly clientesRepo: Repository<ClienteFrequente>,
    @InjectRepository(ConfiguracaoCentralAtendimento) private readonly configRepo: Repository<ConfiguracaoCentralAtendimento>,
    @InjectRepository(Corrida) private readonly corridasRepo: Repository<Corrida>,
    @InjectRepository(ServiceCategory) private readonly categoriasRepo: Repository<ServiceCategory>,
    @InjectRepository(User) private readonly usersRepo: Repository<User>,
    private readonly corridasService: CorridasService,
    private readonly corridasAgendadasService: CorridasAgendadasService,
    private readonly passageirosService: PassageirosService,
    private readonly auditLogs: AuditLogsService,
    private readonly metrics: MetricsService,
  ) {}

  // ───────────────────────────── Nova Solicitação ─────────────────────────
  async criarAtendimento(dto: CriarAtendimentoDto, requester: Requester) {
    const tenantId = scopeWrite(requester, dto.tenantId);
    const cfg = await this.resolverConfiguracao(tenantId);

    // Canal precisa estar habilitado na configuração da franquia.
    if (dto.canal === CanalAtendimento.TELEFONE && !cfg.permitirTelefone) {
      throw new BadRequestException('Atendimento por telefone está desabilitado para esta operação.');
    }
    if (dto.canal === CanalAtendimento.WHATSAPP && !cfg.permitirWhatsapp) {
      throw new BadRequestException('Atendimento por WhatsApp está desabilitado para esta operação.');
    }
    if (dto.tipo === TipoSolicitacao.AGENDADA && !cfg.permitirAgendamento) {
      throw new BadRequestException('Corridas agendadas estão desabilitadas para esta operação.');
    }

    // Categoria precisa existir, ser do tenant e estar ativa.
    const categoria = await this.categoriasRepo.findOne({ where: { id: dto.categoriaId, tenantId, active: true } as any });
    if (!categoria) throw new BadRequestException('Categoria de corrida inválida para esta operação.');

    // Passageiro: cliente frequente já vinculado, ou avulso (find-or-create).
    let clienteFrequente: ClienteFrequente | null = null;
    if (dto.clienteFrequenteId) {
      clienteFrequente = await this.clientesRepo.findOne({ where: { id: dto.clienteFrequenteId } });
      if (!clienteFrequente) throw new NotFoundException('Cliente frequente não encontrado.');
      assertTenantAccess(clienteFrequente.tenantId, requester);
    }
    const passageiro = clienteFrequente?.passageiroId
      ? await this.passageirosService.findOne(clienteFrequente.passageiroId)
      : await this.passageirosService.findOrCreateAvulso(
        { tenantId, nome: dto.clienteNome, telefone: dto.clienteTelefone },
        requester,
      );
    const passageiroId = passageiro.id;

    // Estimativa AUTORITATIVA — PricingEngine, nunca cálculo local (auditoria A-A1).
    let valorEstimado = 0;
    try {
      const est = await this.corridasService.estimarCorrida({
        tenantId,
        origemLat: dto.origemLat, origemLng: dto.origemLng,
        destinoLat: dto.destinoLat, destinoLng: dto.destinoLng,
        categoriaId: dto.categoriaId,
        serviceOptionIds: dto.serviceOptionIds,
      });
      valorEstimado = Number(est.total ?? 0);
    } catch (err) {
      this.logger.warn(`Estimativa indisponível para atendimento (tenant ${tenantId}): ${(err as Error).message}`);
    }

    // Cria a corrida imediata (DispatchService assume 100% do despacho) OU o
    // agendamento — a Central NUNCA atribui motorista nem chama /aceitar
    // (auditoria A-C3).
    let corridaId: string;
    let tipoDestino: TipoDestinoAtendimento;
    if (dto.tipo === TipoSolicitacao.AGENDADA) {
      const agendada = await this.corridasAgendadasService.create(
        {
          tenantId, passageiroId,
          data: dto.dataAgendamento as string,
          hora: dto.horaAgendamento as string,
          origem: dto.origemEndereco, destino: dto.destinoEndereco,
          categoria: categoria.name,
        },
        { sub: requester.sub, role: requester.role, tenantId: requester.tenantId },
        requester.ip,
      );
      corridaId = agendada.id;
      tipoDestino = TipoDestinoAtendimento.AGENDAMENTO;
    } else {
      const corrida = await this.corridasService.create(
        {
          tenantId, passageiroId,
          origemEndereco: dto.origemEndereco, origemLat: dto.origemLat, origemLng: dto.origemLng,
          destinoEndereco: dto.destinoEndereco, destinoLat: dto.destinoLat, destinoLng: dto.destinoLng,
          pagamentoMetodo: dto.pagamentoMetodo,
          categoriaId: dto.categoriaId,
          serviceOptionIds: dto.serviceOptionIds,
          observacaoPassageiro: dto.observacoes,
        },
        { sub: requester.sub as string, role: requester.role, tenantId: requester.tenantId ?? undefined },
      );
      corridaId = corrida.id;
      tipoDestino = TipoDestinoAtendimento.CORRIDA;
    }

    const atendimento = await this.atendimentosRepo.save(this.atendimentosRepo.create({
      tenantId,
      corridaId,
      tipoDestino,
      operadorUserId: requester.sub as string,
      canal: dto.canal,
      clienteNome: dto.clienteNome.trim(),
      clienteTelefone: onlyDigits(dto.clienteTelefone),
      passageiroId,
      categoriaId: dto.categoriaId,
      valorEstimado,
      observacoes: dto.observacoes ?? null,
      status: StatusAtendimento.ATIVO,
    }));

    // Cadastro automático de cliente frequente (único toggle de config com efeito real).
    if (cfg.cadastroAutomaticoCliente && !clienteFrequente) {
      await this.autoCadastrarClienteFrequente(tenantId, dto, passageiroId);
    }

    await this.auditLogs.log({
      tenantId, userId: requester.sub, action: 'ATENDIMENTO_CRIADO', resource: 'atendimentos', resourceId: atendimento.id, ip: requester.ip,
      metadata: {
        canal: dto.canal, tipo: dto.tipo, corridaId, tipoDestino,
        passageiroId, categoriaId: dto.categoriaId, valorEstimado,
        clienteTelefone: onlyDigits(dto.clienteTelefone),
      },
    });
    this.metrics.recordCentralAtendimentoCriado(dto.canal, dto.tipo);

    return this.serializarAtendimento(atendimento);
  }

  async cancelarAtendimento(id: string, dto: CancelarAtendimentoDto, requester: Requester) {
    const atendimento = await this.atendimentosRepo.findOne({ where: { id } });
    if (!atendimento) throw new NotFoundException('Atendimento não encontrado.');
    assertTenantAccess(atendimento.tenantId, requester);
    if (atendimento.status === StatusAtendimento.CANCELADO) {
      throw new BadRequestException('Atendimento já está cancelado.');
    }
    atendimento.status = StatusAtendimento.CANCELADO;
    atendimento.cancelamentoMotivo = dto.motivo;
    await this.atendimentosRepo.save(atendimento);

    await this.auditLogs.log({
      tenantId: atendimento.tenantId, userId: requester.sub, action: 'ATENDIMENTO_CANCELADO',
      resource: 'atendimentos', resourceId: id, ip: requester.ip,
      metadata: { motivo: dto.motivo, corridaId: atendimento.corridaId },
    });
    return this.serializarAtendimento(atendimento);
  }

  async listarAtendimentos(query: ListarAtendimentosQueryDto, requester: Requester) {
    const scoped = resolveTenantScope(requester, query.tenantId);
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 20)));

    const qb = this.atendimentosRepo.createQueryBuilder('a');
    if (scoped) qb.andWhere('a.tenant_id = :tenantId', { tenantId: scoped });
    if (query.operadorUserId) qb.andWhere('a.operador_user_id = :op', { op: query.operadorUserId });
    if (query.clienteNome) qb.andWhere('a.cliente_nome ILIKE :nome', { nome: `%${query.clienteNome}%` });
    if (query.clienteTelefone) qb.andWhere('a.cliente_telefone LIKE :tel', { tel: `%${onlyDigits(query.clienteTelefone)}%` });
    if (query.dataInicial) qb.andWhere('a.created_at >= :di', { di: new Date(query.dataInicial) });
    if (query.dataFinal) qb.andWhere('a.created_at <= :df', { df: new Date(`${query.dataFinal.slice(0, 10)}T23:59:59.999Z`) });

    const total = await qb.getCount();
    const rows = await qb.orderBy('a.created_at', 'DESC').skip((page - 1) * limit).take(limit).getMany();

    // Join com o valor faturado real da corrida (auditoria A-A2) + nome do operador.
    const corridaIds = rows.map((r) => r.corridaId);
    const operadorIds = [...new Set(rows.map((r) => r.operadorUserId))];
    const [corridas, operadores] = await Promise.all([
      corridaIds.length
        ? this.corridasRepo.find({ where: corridaIds.map((id) => ({ id })), select: { id: true, status: true, valorTotal: true } })
        : Promise.resolve([]),
      operadorIds.length
        ? this.usersRepo.find({ where: operadorIds.map((id) => ({ id })), select: { id: true, name: true } })
        : Promise.resolve([]),
    ]);
    const porId = new Map(corridas.map((c) => [c.id, c]));
    const nomeOperador = new Map(operadores.map((u) => [u.id, u.name]));

    const data = rows.map((a) => {
      const c = porId.get(a.corridaId);
      return {
        ...this.serializarAtendimento(a),
        operadorNome: nomeOperador.get(a.operadorUserId) ?? null,
        corridaStatus: c?.status ?? null,
        valorFaturado: c?.valorTotal != null ? Number(c.valorTotal) : null,
      };
    });
    // Rastreabilidade de acesso a PII (nome/telefone de cliente) — Fase 6 do
    // Gate 7: quem consultou o histórico, quando, de qual tenant e IP.
    await this.auditLogs.log({
      tenantId: scoped, userId: requester.sub, action: 'HISTORICO_CONSULTADO',
      resource: 'atendimentos', ip: requester.ip,
      metadata: { total, page, limit, filtros: Object.keys(query).filter((k) => (query as any)[k] !== undefined) },
    });
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  // ───────────────────────────── Dashboard ───────────────────────────────
  async dashboard(tenantIdParam: string | undefined, requester: Requester, periodo: PeriodoDashboard = '30 Dias') {
    const scoped = resolveTenantScope(requester, tenantIdParam);
    const inicioHoje = new Date(); inicioHoje.setHours(0, 0, 0, 0);
    const janela = JANELA_DIAS[periodo] ?? 30;
    const inicioJanela = new Date(Date.now() - janela * 86400000);
    const trunc = periodo === 'Hoje' ? 'hour' : janela <= 30 ? 'day' : janela <= 90 ? 'week' : 'month';

    const base = () => {
      const qb = this.atendimentosRepo.createQueryBuilder('a').where('a.status = :ativo', { ativo: StatusAtendimento.ATIVO });
      if (scoped) qb.andWhere('a.tenant_id = :t', { t: scoped });
      return qb;
    };

    const [atendimentosHoje, totalClientes, canalRows, categoriaRows, tempoRow, serieRows, agendamentosAtivos] = await Promise.all([
      base().andWhere('a.created_at >= :hoje', { hoje: inicioHoje }).getCount(),
      (() => {
        const qb = this.clientesRepo.createQueryBuilder('c').where('c.ativo = true');
        if (scoped) qb.andWhere('c.tenant_id = :t', { t: scoped });
        return qb.getCount();
      })(),
      base().select('a.canal', 'canal').addSelect('COUNT(*)', 'total').groupBy('a.canal').getRawMany(),
      base()
        .andWhere('a.categoria_id IS NOT NULL')
        .select('a.categoria_id', 'categoriaId').addSelect('COUNT(*)', 'total')
        .groupBy('a.categoria_id').orderBy('total', 'DESC').limit(10).getRawMany(),
      base()
        .andWhere('a.created_at >= :hoje', { hoje: inicioHoje })
        .innerJoin(Corrida, 'c', 'c.id = a.corrida_id')
        .andWhere('c.aceito_at IS NOT NULL')
        .select('AVG(EXTRACT(EPOCH FROM (c.aceito_at - a.created_at)) / 60)', 'minutos')
        .getRawOne(),
      // Série temporal — agregação SQL (nunca no frontend, auditoria A-A5/Fase 7).
      base()
        .andWhere('a.created_at >= :ini', { ini: inicioJanela })
        .select(`date_trunc('${trunc}', a.created_at)`, 'bucket')
        .addSelect('COUNT(*)', 'total')
        .groupBy('bucket').orderBy('bucket', 'ASC').getRawMany(),
      base().andWhere('a.tipo_destino = :ag', { ag: TipoDestinoAtendimento.AGENDAMENTO }).getCount(),
    ]);

    // Corridas por status (das corridas vinculadas a atendimentos ativos).
    const statusQb = this.atendimentosRepo.createQueryBuilder('a')
      .innerJoin(Corrida, 'c', 'c.id = a.corrida_id')
      .where('a.status = :ativo', { ativo: StatusAtendimento.ATIVO });
    if (scoped) statusQb.andWhere('a.tenant_id = :t', { t: scoped });
    const statusRows = await statusQb
      .select('c.status', 'status').addSelect('COUNT(*)', 'total').groupBy('c.status').getRawMany();
    const porStatus = new Map(statusRows.map((r) => [r.status, Number(r.total)]));
    const somaStatus = (...ss: string[]) => ss.reduce((acc, s) => acc + (porStatus.get(s) ?? 0), 0);

    const nomesCategoria = categoriaRows.length
      ? await this.categoriasRepo.find({ where: categoriaRows.map((r) => ({ id: r.categoriaId })), select: { id: true, name: true } })
      : [];
    const nomePorId = new Map(nomesCategoria.map((c) => [c.id, c.name]));

    const fmtBucket = (d: Date): string => {
      if (trunc === 'hour') return `${String(d.getHours()).padStart(2, '0')}h`;
      if (trunc === 'day') return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      if (trunc === 'week') return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
      return d.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' });
    };

    // Rastreabilidade de acesso ao dashboard (indicadores agregados, sem PII
    // individual, mas ainda é leitura operacional sensível) — Fase 6 do Gate 7.
    await this.auditLogs.log({
      tenantId: scoped, userId: requester.sub, action: 'DASHBOARD_CONSULTADO',
      resource: 'central_atendimento_dashboard', ip: requester.ip,
      metadata: { periodo },
    });

    return {
      periodo,
      indicadores: {
        atendimentosHoje,
        corridasSolicitadas: somaStatus('SOLICITADA', 'AGUARDANDO_PAGAMENTO', 'BUSCANDO_MOTORISTA'),
        corridasEmAndamento: somaStatus('MOTORISTA_ACEITO', 'MOTORISTA_A_CAMINHO', 'MOTORISTA_CHEGOU', 'EM_ANDAMENTO'),
        corridasFinalizadas: somaStatus('FINALIZADA'),
        corridasAgendadas: agendamentosAtivos,
        clientesFrequentes: totalClientes,
        tempoMedioMinutos: tempoRow?.minutos != null ? Number(Number(tempoRow.minutos).toFixed(1)) : null,
      },
      serie: serieRows.map((r) => ({ label: fmtBucket(new Date(r.bucket)), value: Number(r.total) })),
      solicitacoesPorCanal: canalRows.map((r) => ({ canal: r.canal, total: Number(r.total) })),
      corridasPorCategoria: categoriaRows.map((r) => ({
        categoriaId: r.categoriaId, categoria: nomePorId.get(r.categoriaId) ?? '—', total: Number(r.total),
      })),
    };
  }

  // ─────────────────────────── Clientes Frequentes ───────────────────────
  async listarClientesFrequentes(tenantIdParam: string | undefined, busca: string | undefined, requester: Requester) {
    const scoped = resolveTenantScope(requester, tenantIdParam);
    const qb = this.clientesRepo.createQueryBuilder('c');
    if (scoped) qb.andWhere('c.tenant_id = :t', { t: scoped });
    if (busca) {
      qb.andWhere('(c.nome ILIKE :b OR c.telefone LIKE :bd)', { b: `%${busca}%`, bd: `%${onlyDigits(busca)}%` });
    }
    const clientes = await qb.orderBy('c.nome', 'ASC').getMany();

    // Stats por telefone (qtd de atendimentos + último) — agregação SQL.
    const statsQb = this.atendimentosRepo.createQueryBuilder('a')
      .select('a.cliente_telefone', 'telefone')
      .addSelect('COUNT(*)', 'qtd')
      .addSelect('MAX(a.created_at)', 'ultimo')
      .groupBy('a.cliente_telefone');
    if (scoped) statsQb.where('a.tenant_id = :t', { t: scoped });
    const stats = await statsQb.getRawMany();
    const statsPorTel = new Map(stats.map((s) => [s.telefone, { qtd: Number(s.qtd), ultimo: s.ultimo }]));

    return clientes.map((c) => ({
      ...c,
      qtdCorridas: statsPorTel.get(c.telefone)?.qtd ?? 0,
      ultimoAtendimento: statsPorTel.get(c.telefone)?.ultimo ?? null,
    }));
  }

  async criarClienteFrequente(dto: CriarClienteFrequenteDto, requester: Requester) {
    const tenantId = scopeWrite(requester, dto.tenantId);
    const telefone = onlyDigits(dto.telefone);
    const existente = await this.clientesRepo.findOne({ where: { tenantId, telefone }, withDeleted: true });
    if (existente && !existente.deletedAt) {
      throw new BadRequestException('Já existe um cliente frequente com este telefone nesta operação.');
    }
    const cliente = existente
      ? Object.assign(existente, { deletedAt: null, ativo: true })
      : this.clientesRepo.create({ tenantId, telefone });
    cliente.nome = dto.nome.trim();
    cliente.whatsapp = dto.whatsapp ? onlyDigits(dto.whatsapp) : null;
    cliente.enderecoPrincipal = dto.enderecoPrincipal.trim();
    cliente.enderecoSecundario = dto.enderecoSecundario?.trim() ?? null;
    cliente.observacoes = dto.observacoes?.trim() ?? null;
    const saved = await this.clientesRepo.save(cliente);

    await this.auditLogs.log({
      tenantId, userId: requester.sub, action: 'CLIENTE_FREQUENTE_CRIADO',
      resource: 'clientes_frequentes', resourceId: saved.id, ip: requester.ip,
      metadata: { nome: saved.nome, telefone },
    });
    this.metrics.recordClienteFrequente('criado');
    return saved;
  }

  async atualizarClienteFrequente(id: string, dto: AtualizarClienteFrequenteDto, requester: Requester) {
    const cliente = await this.clientesRepo.findOne({ where: { id } });
    if (!cliente) throw new NotFoundException('Cliente frequente não encontrado.');
    assertTenantAccess(cliente.tenantId, requester);

    if (dto.telefone) {
      const novoTel = onlyDigits(dto.telefone);
      if (novoTel !== cliente.telefone) {
        const colisao = await this.clientesRepo.findOne({ where: { tenantId: cliente.tenantId, telefone: novoTel } });
        if (colisao && colisao.id !== id) throw new BadRequestException('Telefone já usado por outro cliente frequente.');
        cliente.telefone = novoTel;
      }
    }
    if (dto.nome !== undefined) cliente.nome = dto.nome.trim();
    if (dto.whatsapp !== undefined) cliente.whatsapp = dto.whatsapp ? onlyDigits(dto.whatsapp) : null;
    if (dto.enderecoPrincipal !== undefined) cliente.enderecoPrincipal = dto.enderecoPrincipal.trim();
    if (dto.enderecoSecundario !== undefined) cliente.enderecoSecundario = dto.enderecoSecundario?.trim() ?? null;
    if (dto.observacoes !== undefined) cliente.observacoes = dto.observacoes?.trim() ?? null;
    if (dto.ativo !== undefined) cliente.ativo = dto.ativo;
    const saved = await this.clientesRepo.save(cliente);

    await this.auditLogs.log({
      tenantId: cliente.tenantId, userId: requester.sub, action: 'CLIENTE_FREQUENTE_EDITADO',
      resource: 'clientes_frequentes', resourceId: id, ip: requester.ip,
      metadata: { campos: Object.keys(dto) },
    });
    return saved;
  }

  async removerClienteFrequente(id: string, requester: Requester) {
    const cliente = await this.clientesRepo.findOne({ where: { id } });
    if (!cliente) throw new NotFoundException('Cliente frequente não encontrado.');
    assertTenantAccess(cliente.tenantId, requester);
    await this.clientesRepo.softDelete(id);
    await this.auditLogs.log({
      tenantId: cliente.tenantId, userId: requester.sub, action: 'CLIENTE_FREQUENTE_REMOVIDO',
      resource: 'clientes_frequentes', resourceId: id, ip: requester.ip,
      metadata: { nome: cliente.nome, telefone: cliente.telefone },
    });
    this.metrics.recordClienteFrequente('removido');
  }

  // ───────────────────────────── Configuração ────────────────────────────
  async getConfiguracao(tenantIdParam: string | undefined, requester: Requester) {
    const tenantId = scopeWrite(requester, tenantIdParam);
    return this.resolverConfiguracao(tenantId);
  }

  async atualizarConfiguracao(dto: AtualizarConfiguracaoDto, requester: Requester) {
    const tenantId = scopeWrite(requester, dto.tenantId);
    const cfg = await this.resolverConfiguracao(tenantId);
    const campos: (keyof AtualizarConfiguracaoDto)[] = [
      'permitirTelefone', 'permitirWhatsapp', 'permitirAgendamento',
      'cadastroAutomaticoCliente', 'historicoEnderecos', 'enderecosFavoritos',
    ];
    for (const campo of campos) {
      if (dto[campo] !== undefined) (cfg as any)[campo] = dto[campo];
    }
    const saved = await this.configRepo.save(cfg);
    await this.auditLogs.log({
      tenantId, userId: requester.sub, action: 'CONFIGURACAO_ALTERADA',
      resource: 'configuracoes_central_atendimento', resourceId: tenantId, ip: requester.ip,
      metadata: { campos: campos.filter((c) => dto[c] !== undefined) },
    });
    return saved;
  }

  // ─────────────────────────── Exportação CSV ────────────────────────────
  async exportarCsv(dto: ExportarCsvDto, requester: Requester): Promise<{ filename: string; csv: string }> {
    const scoped = resolveTenantScope(requester, dto.tenantId);
    const stamp = new Date().toISOString().slice(0, 10);
    let header: string[];
    let rows: (string | number)[][];

    if (dto.recurso === RecursoExportavel.CLIENTES_FREQUENTES) {
      const clientes = await this.listarClientesFrequentes(dto.tenantId, undefined, requester);
      header = ['Nome', 'Telefone', 'WhatsApp', 'Endereço Principal', 'Qtd. Corridas', 'Último Atendimento', 'Ativo'];
      rows = clientes.map((c) => [
        c.nome, c.telefone, c.whatsapp ?? '', c.enderecoPrincipal, c.qtdCorridas,
        c.ultimoAtendimento ? new Date(c.ultimoAtendimento).toISOString() : '', c.ativo ? 'Sim' : 'Não',
      ]);
    } else {
      const qb = this.atendimentosRepo.createQueryBuilder('a');
      if (scoped) qb.andWhere('a.tenant_id = :t', { t: scoped });
      if (dto.dataInicial) qb.andWhere('a.created_at >= :di', { di: new Date(dto.dataInicial) });
      if (dto.dataFinal) qb.andWhere('a.created_at <= :df', { df: new Date(`${dto.dataFinal.slice(0, 10)}T23:59:59.999Z`) });
      const atendimentos = await qb.orderBy('a.created_at', 'DESC').getMany();
      header = ['Data', 'Operador', 'Canal', 'Cliente', 'Telefone', 'Corrida', 'Categoria', 'Valor Estimado', 'Status'];
      rows = atendimentos.map((a) => [
        a.createdAt.toISOString(), a.operadorUserId, a.canal, a.clienteNome, a.clienteTelefone,
        a.corridaId, a.categoriaId ?? '', Number(a.valorEstimado).toFixed(2), a.status,
      ]);
    }

    const csv = [header, ...rows]
      .map((r) => r.map((cell) => `"${csvFormulaSafe(cell)}"`).join(';'))
      .join('\n');

    await this.auditLogs.log({
      tenantId: scoped, userId: requester.sub, action: 'EXPORTACAO_CSV',
      resource: 'central_atendimento_export', ip: requester.ip,
      metadata: { recurso: dto.recurso, linhas: rows.length, dataInicial: dto.dataInicial, dataFinal: dto.dataFinal },
    });
    this.metrics.recordCentralAtendimentoExport(dto.recurso);
    return { filename: `${dto.recurso}-${stamp}.csv`, csv: '﻿' + csv };
  }

  // ───────────────────────────── Internos ────────────────────────────────
  private async resolverConfiguracao(tenantId: string): Promise<ConfiguracaoCentralAtendimento> {
    const cfg = await this.configRepo.findOne({ where: { tenantId } });
    if (cfg) return cfg;
    try {
      return await this.configRepo.save(this.configRepo.create({ tenantId }));
    } catch (err) {
      // GATE 7 FINAL HARDENING (Fase 4) — achado real de carga: N atendimentos
      // simultâneos na PRIMEIRA operação de uma franquia nova disputavam a
      // criação da config default (read-then-write clássico) e todos menos um
      // caíam em "duplicate key value violates ...pkey" (tenant_id é PK desta
      // tabela). Mesmo padrão de PassageirosService.findOrCreateAvulso: quem
      // perdeu a corrida reaproveita a linha do vencedor, nunca propaga o 500.
      if ((err as { code?: string }).code === '23505') {
        const vencedora = await this.configRepo.findOne({ where: { tenantId } });
        if (vencedora) return vencedora;
      }
      throw err;
    }
  }

  private async autoCadastrarClienteFrequente(tenantId: string, dto: CriarAtendimentoDto, passageiroId: string): Promise<void> {
    const telefone = onlyDigits(dto.clienteTelefone);
    const existente = await this.clientesRepo.findOne({ where: { tenantId, telefone }, withDeleted: true });
    if (existente && !existente.deletedAt) return;
    const cliente = existente
      ? Object.assign(existente, { deletedAt: null, ativo: true })
      : this.clientesRepo.create({ tenantId, telefone });
    cliente.nome = dto.clienteNome.trim();
    cliente.whatsapp = dto.whatsapp ? onlyDigits(dto.whatsapp) : cliente.whatsapp ?? null;
    cliente.enderecoPrincipal = dto.origemEndereco.trim();
    cliente.passageiroId = passageiroId;
    await this.clientesRepo.save(cliente);
    await this.auditLogs.log({
      tenantId, action: 'CLIENTE_FREQUENTE_CRIADO', resource: 'clientes_frequentes', resourceId: cliente.id,
      metadata: { nome: cliente.nome, telefone, automatico: true },
    });
  }

  private serializarAtendimento(a: Atendimento) {
    return {
      id: a.id,
      tenantId: a.tenantId,
      corridaId: a.corridaId,
      tipoDestino: a.tipoDestino,
      operadorUserId: a.operadorUserId,
      canal: a.canal,
      clienteNome: a.clienteNome,
      clienteTelefone: a.clienteTelefone,
      passageiroId: a.passageiroId,
      categoriaId: a.categoriaId,
      valorEstimado: Number(a.valorEstimado),
      observacoes: a.observacoes,
      status: a.status,
      cancelamentoMotivo: a.cancelamentoMotivo,
      criadoEm: a.createdAt,
    };
  }
}
