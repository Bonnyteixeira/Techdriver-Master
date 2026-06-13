import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FranchiseeRoyalty } from '../franchisees/entities/franchisee-royalty.entity';
import { FranchiseesService } from '../franchisees/franchisees.service';

export interface RoyaltyReport {
  tenantId: string;
  month: number;
  year: number;
  receitaBruta: number;
  royaltyAmount: number;
  calculatedAt: Date;
}

@Injectable()
export class RoyaltiesSchedulerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RoyaltiesSchedulerService.name);
  private intervalHandle: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectRepository(FranchiseeRoyalty)
    private readonly royaltyRepo: Repository<FranchiseeRoyalty>,
    private readonly franchiseesService: FranchiseesService,
  ) {}

  onModuleInit() {
    // Verificar a cada hora se é o primeiro dia do mês (00:00–01:00)
    this.intervalHandle = setInterval(() => void this.checkAndRun(), 60 * 60 * 1000);
    this.logger.log('Royalty scheduler iniciado (verificação horária)');
  }

  onModuleDestroy() {
    if (this.intervalHandle) clearInterval(this.intervalHandle);
  }

  private async checkAndRun() {
    const now = new Date();
    if (now.getDate() === 1 && now.getHours() === 0) {
      await this.runMonthlyCalculation();
    }
  }

  async runMonthlyCalculation(month?: number, year?: number): Promise<RoyaltyReport[]> {
    const now = new Date();
    const refDate = month && year ? new Date(year, month - 1, 1) : new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const m = refDate.getMonth() + 1;
    const y = refDate.getFullYear();

    this.logger.log(`Calculando royalties de ${m}/${y}...`);

    const configs = await this.royaltyRepo.find({ where: { active: true } });
    const reports: RoyaltyReport[] = [];

    for (const config of configs) {
      try {
        const summary = await this.franchiseesService.getFinancialSummary(config.tenantId, m, y);
        const royaltyCalc = await this.franchiseesService.calculate(config.tenantId, summary.receitaBruta);

        reports.push({
          tenantId: config.tenantId,
          month: m,
          year: y,
          receitaBruta: summary.receitaBruta,
          royaltyAmount: royaltyCalc.royaltyAmount,
          calculatedAt: new Date(),
        });

        this.logger.log(`Royalty ${config.tenantId}: R$ ${royaltyCalc.royaltyAmount.toFixed(2)} (${m}/${y})`);
      } catch (err) {
        this.logger.error(`Erro ao calcular royalty para ${config.tenantId}: ${(err as Error).message}`);
      }
    }

    this.logger.log(`Cálculo mensal concluído: ${reports.length} franquias processadas`);
    return reports;
  }
}
