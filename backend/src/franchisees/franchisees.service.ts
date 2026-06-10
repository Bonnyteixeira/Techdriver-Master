import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FranchiseeRoyalty, RoyaltyType } from './entities/franchisee-royalty.entity';
import { ConfigureRoyaltyDto } from './dto/configure-royalty.dto';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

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
}
