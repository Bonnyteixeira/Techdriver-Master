import { ContextoDeRede } from '../common/rls/rls-context';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { Repository } from 'typeorm';
import { FranchiseeRoyalty } from '../franchisees/entities/franchisee-royalty.entity';
import { FranchiseesService } from '../franchisees/franchisees.service';
import { WalletsService, ROYALTY_MONTHLY } from '../wallets/wallets.service';
import { ROYALTIES_QUEUE } from '../queue/queue.module';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { deterministicUuid } from '../common/utils/deterministic-uuid.util';

export interface RoyaltyReport {
  tenantId: string;
  month: number;
  year: number;
  receitaBruta: number;
  royaltyAmount: number;
  calculatedAt: Date;
  lancado: boolean;
}

// P10 (hardening): antes agendado via `setInterval` dentro do próprio
// processo — funcionava com uma instância só, mas duplicava o cálculo (e o
// lançamento financeiro!) em qualquer topologia com mais de uma réplica do
// backend, já que cada réplica tinha seu próprio timer sem nenhuma
// coordenação. Agora o agendamento em si vive no Redis via BullMQ (job
// repetível, cron `0 0 1 * *` — todo dia 1 às 00:00): não importa quantas
// réplicas estejam rodando, o BullMQ garante que só uma delas processa cada
// ocorrência (ver RoyaltiesProcessor, que só chama runMonthlyCalculation()).
@Injectable()
export class RoyaltiesSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(RoyaltiesSchedulerService.name);
  static readonly JOB_ID = 'royalties-monthly';
  static readonly CRON_DIA_1_MEIA_NOITE = '0 0 1 * *';

  constructor(
    @InjectRepository(FranchiseeRoyalty)
    private readonly royaltyRepo: Repository<FranchiseeRoyalty>,
    private readonly franchiseesService: FranchiseesService,
    private readonly walletsService: WalletsService,
    @InjectQueue(ROYALTIES_QUEUE) private readonly queue: Queue,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // RLS Fase C: boot de job de rede — bypass declarado.
  @ContextoDeRede('boot:royalties-scheduler.service')
  async onModuleInit(): Promise<void> {
    // add() com o mesmo jobId + repeat.pattern é idempotente — reiniciar o
    // backend (ou subir N réplicas) não cria agendamentos duplicados.
    await this.queue.add(
      'run-monthly',
      {},
      { jobId: RoyaltiesSchedulerService.JOB_ID, repeat: { pattern: RoyaltiesSchedulerService.CRON_DIA_1_MEIA_NOITE } },
    );
    this.logger.log('Job repetível de royalties registrado no BullMQ (todo dia 1, 00:00 — coordenado via Redis, seguro para múltiplas réplicas).');
  }

  async runMonthlyCalculation(month?: number, year?: number): Promise<RoyaltyReport[]> {
    const now = new Date();
    const refDate = month && year ? new Date(year, month - 1, 1) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const m = refDate.getMonth() + 1;
    const y = refDate.getFullYear();

    this.logger.log(`Calculando royalties de ${m}/${y}...`);

    const configs = await this.royaltyRepo.find({ where: { active: true } });
    const reports: RoyaltyReport[] = [];

    const inicioMes = new Date(y, m - 1, 1);
    const fimMes = new Date(y, m, 1);

    for (const config of configs) {
      try {
        const summary = await this.franchiseesService.getFinancialSummary(config.tenantId, m, y);
        const royaltyCalc = await this.franchiseesService.calculate(config.tenantId, summary.receitaBruta);

        // Gate 6.0 — remediação F2: a fatia da Matriz já retida POR CORRIDA no
        // mês (liquidarRepasses → ROYALTY_RIDE_SPLIT) é abatida do royalty
        // contratual antes de lançar. Sem isto, a mesma receita era cobrada
        // duas vezes (por corrida + no fechamento) e a carteira da franquia
        // ficava negativa. Só o RESÍDUO (o que o contrato mensal excede o que
        // já foi retido) é lançado.
        const jaRetidoPorCorrida = await this.walletsService.somaRoyaltyRideSplit(config.tenantId, inicioMes, fimMes);
        const aLancar = +(royaltyCalc.royaltyAmount - jaRetidoPorCorrida).toFixed(2);

        // Financial Settlement Engine (P2 — hardening): antes daqui só se
        // calculava e logava, nunca gerando WalletTransaction real — franquia
        // nunca era de fato debitada, Matriz nunca via a receita refletida em
        // resumoMatriz(). Idempotente por período: reprocessar o mesmo mês
        // não duplica o lançamento (mesmo referenceId).
        // reference_id é uuid no Postgres — não dá pra usar a chave composta
        // direto (ver deterministic-uuid.util.ts), mas o UUID derivado dela
        // preserva a mesma propriedade de idempotência por período.
        const referenceId = deterministicUuid(`royalty-${config.tenantId}-${y}-${String(m).padStart(2, '0')}`);
        const lancamento = aLancar > 0
          ? await this.walletsService.registrarRoyalty(
              config.tenantId,
              aLancar,
              referenceId,
              `Royalty ${String(m).padStart(2, '0')}/${y} — contratual R$ ${royaltyCalc.royaltyAmount.toFixed(2)} − já retido por corrida R$ ${jaRetidoPorCorrida.toFixed(2)}`,
              ROYALTY_MONTHLY,
            )
          : null;

        // P7 (hardening — certificação nacional): royalty debitava a franquia
        // de verdade mas não deixava nenhuma trilha em audit_logs (só log de
        // aplicação/stdout, não consultável via GET /audit-logs) — lançamento
        // financeiro automático mensal sem auditoria persistida era um gap
        // real de rastreabilidade. Sem userId — lançamento originado pelo
        // scheduler (sistema), não por uma ação humana.
        if (lancamento) {
          void this.auditLogsService.log({
            tenantId: config.tenantId,
            action: 'ROYALTY_LANCAMENTO',
            resource: 'wallet_transactions',
            resourceId: lancamento.id,
            metadata: { month: m, year: y, receitaBruta: summary.receitaBruta, royaltyContratual: royaltyCalc.royaltyAmount, jaRetidoPorCorrida, royaltyLancado: aLancar, referenceId },
          });
        }

        reports.push({
          tenantId: config.tenantId,
          month: m,
          year: y,
          receitaBruta: summary.receitaBruta,
          royaltyAmount: royaltyCalc.royaltyAmount,
          calculatedAt: new Date(),
          lancado: lancamento !== null,
        });

        this.logger.log(`Royalty ${config.tenantId}: contratual R$ ${royaltyCalc.royaltyAmount.toFixed(2)} − retido/corrida R$ ${jaRetidoPorCorrida.toFixed(2)} = R$ ${Math.max(0, aLancar).toFixed(2)} (${m}/${y}) — ${lancamento ? 'lançado em wallet_transactions' : 'nada a lançar (já coberto por corrida)'}`);
      } catch (err) {
        this.logger.error(`Erro ao calcular royalty para ${config.tenantId}: ${(err as Error).message}`);
      }
    }

    this.logger.log(`Cálculo mensal concluído: ${reports.length} franquias processadas`);
    return reports;
  }
}
