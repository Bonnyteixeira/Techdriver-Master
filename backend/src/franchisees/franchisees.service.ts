import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FranchiseeRoyalty, RoyaltyType } from './entities/franchisee-royalty.entity';
import { ConfigureRoyaltyDto } from './dto/configure-royalty.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

export interface PortalDashboard {
  tenantId: string;
  totalCorridas: number;
  corridasHoje: number;
  faturamento: number;
  faturamentoHoje: number;
  royaltyEstimado: number;
  motoristasAtivos: number;
  avaliacaoMedia: number;
}

export interface RoyaltyResult {
  tenantId:           string;
  royaltyType:        RoyaltyType | 'DEFAULT';
  faturamento:        number;
  royaltyAmount:      number;
  breakdownPercentual: number;
  breakdownFixed:     number;
}

@Injectable()
export class FranchiseesService {
  constructor(
    @InjectRepository(FranchiseeRoyalty)
    private readonly royaltyRepo: Repository<FranchiseeRoyalty>,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async findByTenant(tenantId: string): Promise<FranchiseeRoyalty> {
    const config = await this.royaltyRepo.findOne({ where: { tenantId, active: true } });
    if (!config) throw new NotFoundException('Configuração de royalty não encontrada para esta franquia');
    return config;
  }

  // RN-MON-004: cria ou atualiza a configuração de royalty da franquia. Toda alteração é auditada (RN-FRQ-004).
  async configure(tenantId: string, userId: string, dto: ConfigureRoyaltyDto): Promise<FranchiseeRoyalty> {
    const existing = await this.royaltyRepo.findOne({ where: { tenantId } });

    let royalty: FranchiseeRoyalty;
    if (existing) {
      await this.royaltyRepo.update(existing.id, { ...dto });
      royalty = (await this.royaltyRepo.findOne({ where: { id: existing.id } }))!;
    } else {
      royalty = await this.royaltyRepo.save(
        this.royaltyRepo.create({ tenantId, ...dto }),
      );
    }

    void this.auditLogsService.log({
      tenantId,
      userId,
      action: 'ROYALTY_CONFIGURED',
      resource: 'franchisee_royalties',
      resourceId: royalty.id,
    });

    return royalty;
  }

  // RN-MON-004: cálculo automático do royalty com base no modelo configurado para a franquia.
  async calculate(tenantId: string, faturamento: number): Promise<RoyaltyResult> {
    const config = await this.royaltyRepo.findOne({ where: { tenantId, active: true } });

    if (!config) {
      // Sem configuração → 0 royalty (franquia sem contrato de royalty ativo)
      return {
        tenantId,
        royaltyType: 'DEFAULT',
        faturamento,
        royaltyAmount: 0,
        breakdownPercentual: 0,
        breakdownFixed: 0,
      };
    }

    const pct   = Number(config.percentual);
    const fixed = Number(config.fixedAmount);

    switch (config.royaltyType) {
      case RoyaltyType.PERCENTUAL: {
        const royaltyAmount = +(faturamento * (pct / 100)).toFixed(2);
        return { tenantId, royaltyType: config.royaltyType, faturamento, royaltyAmount, breakdownPercentual: royaltyAmount, breakdownFixed: 0 };
      }
      case RoyaltyType.FIXED: {
        return { tenantId, royaltyType: config.royaltyType, faturamento, royaltyAmount: +fixed.toFixed(2), breakdownPercentual: 0, breakdownFixed: +fixed.toFixed(2) };
      }
      case RoyaltyType.HYBRID: {
        const breakdownPercentual = +(faturamento * (pct / 100)).toFixed(2);
        const breakdownFixed      = +fixed.toFixed(2);
        return { tenantId, royaltyType: config.royaltyType, faturamento, royaltyAmount: +(breakdownPercentual + breakdownFixed).toFixed(2), breakdownPercentual, breakdownFixed };
      }
      default: {
        return { tenantId, royaltyType: 'DEFAULT', faturamento, royaltyAmount: 0, breakdownPercentual: 0, breakdownFixed: 0 };
      }
    }
  }

  async getPortalDashboard(tenantId: string): Promise<PortalDashboard> {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Use raw queries against typeorm connection to avoid circular module dependencies
    const conn = this.royaltyRepo.manager;

    const [totalRow] = await conn.query(
      `SELECT COUNT(*) as count, COALESCE(SUM(valor_total),0) as faturamento FROM corridas WHERE tenant_id = $1 AND status = 'FINALIZADA'`,
      [tenantId],
    );
    const [hojeRow] = await conn.query(
      `SELECT COUNT(*) as count, COALESCE(SUM(valor_total),0) as faturamento FROM corridas WHERE tenant_id = $1 AND status = 'FINALIZADA' AND created_at >= $2`,
      [tenantId, today],
    );
    const [motRow] = await conn.query(
      `SELECT COUNT(*) as count, COALESCE(AVG(rating),5) as rating FROM motoristas WHERE tenant_id = $1 AND status = 'ATIVO'`,
      [tenantId],
    );

    const faturamento = Number(totalRow?.faturamento ?? 0);
    const royaltyCalc = await this.calculate(tenantId, faturamento);

    return {
      tenantId,
      totalCorridas: Number(totalRow?.count ?? 0),
      corridasHoje: Number(hojeRow?.count ?? 0),
      faturamento,
      faturamentoHoje: Number(hojeRow?.faturamento ?? 0),
      royaltyEstimado: royaltyCalc.royaltyAmount,
      motoristasAtivos: Number(motRow?.count ?? 0),
      avaliacaoMedia: Number(Number(motRow?.rating ?? 5).toFixed(2)),
    };
  }

  async getFinancialSummary(tenantId: string, month?: number, year?: number) {
    const now = new Date();
    const m = month ?? now.getMonth() + 1;
    const y = year ?? now.getFullYear();

    const conn = this.royaltyRepo.manager;
    const [row] = await conn.query(
      `SELECT COUNT(*) as corridas, COALESCE(SUM(valor_total),0) as receita_bruta,
              COALESCE(SUM(comissao_plataforma),0) as comissao,
              COALESCE(SUM(valor_motorista),0) as pago_motoristas
       FROM corridas
       WHERE tenant_id = $1 AND status = 'FINALIZADA'
         AND EXTRACT(MONTH FROM created_at) = $2
         AND EXTRACT(YEAR FROM created_at) = $3`,
      [tenantId, m, y],
    );

    const receitaBruta = Number(row?.receita_bruta ?? 0);
    const royaltyCalc = await this.calculate(tenantId, receitaBruta);

    return {
      tenantId, month: m, year: y,
      corridas: Number(row?.corridas ?? 0),
      receitaBruta,
      comissaoPlataforma: Number(row?.comissao ?? 0),
      pagoMotoristas: Number(row?.pago_motoristas ?? 0),
      royaltyEstimado: royaltyCalc.royaltyAmount,
      receitaLiquida: receitaBruta - royaltyCalc.royaltyAmount - Number(row?.pago_motoristas ?? 0),
    };
  }

  async getRoyaltyHistory(tenantId: string) {
    return this.royaltyRepo.find({ where: { tenantId }, order: { createdAt: 'DESC' } as any });
  }
}
