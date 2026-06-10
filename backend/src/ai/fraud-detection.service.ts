import { Injectable } from '@nestjs/common';
import { RiskLevel } from './entities/ai-log.entity';

export interface RiskContext {
  tenantId:              string;
  entityType:            'user' | 'payment' | 'corrida' | 'motorista';
  entityId:              string;
  requestsInLastMinute?: number;  // sinais de velocidade
  accountAgeDays?:       number;  // conta nova
  amountBrl?:            number;  // valor da transação
  isFirstTransaction?:   boolean; // primeira transação
  duplicateIndicator?:   boolean; // possível duplicata
}

export interface RiskAssessment {
  tenantId:       string;
  entityType:     string;
  entityId:       string;
  score:          number;     // 0–100
  riskLevel:      RiskLevel;
  factors:        string[];   // quais regras dispararam
  recommendation: 'APPROVE' | 'REVIEW' | 'BLOCK';
}

@Injectable()
export class FraudDetectionService {
  /**
   * Calcula score de risco por regras declarativas.
   * RN-IA-003: não acessa dados de outros tenants.
   * RN-IA-005: não executa ações críticas — apenas recomenda.
   */
  assessRisk(ctx: RiskContext): RiskAssessment {
    let score = 0;
    const factors: string[] = [];

    // Velocidade de requisições
    if ((ctx.requestsInLastMinute ?? 0) > 10) {
      score += 40;
      factors.push('VELOCITY_CRITICAL');
    } else if ((ctx.requestsInLastMinute ?? 0) > 5) {
      score += 20;
      factors.push('VELOCITY_ELEVATED');
    }

    // Conta nova
    if (ctx.accountAgeDays !== undefined && ctx.accountAgeDays < 1) {
      score += 20;
      factors.push('ACCOUNT_VERY_NEW');
    } else if (ctx.accountAgeDays !== undefined && ctx.accountAgeDays < 7) {
      score += 10;
      factors.push('ACCOUNT_NEW');
    }

    // Valor alto
    if ((ctx.amountBrl ?? 0) > 1000) {
      score += 25;
      factors.push('HIGH_VALUE_TRANSACTION');
    } else if ((ctx.amountBrl ?? 0) > 500) {
      score += 15;
      factors.push('ELEVATED_VALUE_TRANSACTION');
    }

    // Primeira transação
    if (ctx.isFirstTransaction) {
      score += 10;
      factors.push('FIRST_TRANSACTION');
    }

    // Indicador de duplicata
    if (ctx.duplicateIndicator) {
      score += 35;
      factors.push('DUPLICATE_INDICATOR');
    }

    const capped = Math.min(score, 100);

    let riskLevel: RiskLevel;
    let recommendation: RiskAssessment['recommendation'];

    if (capped >= 71) {
      riskLevel      = RiskLevel.HIGH;
      recommendation = 'BLOCK';
    } else if (capped >= 31) {
      riskLevel      = RiskLevel.MEDIUM;
      recommendation = 'REVIEW';
    } else {
      riskLevel      = RiskLevel.LOW;
      recommendation = 'APPROVE';
    }

    return {
      tenantId:   ctx.tenantId,
      entityType: ctx.entityType,
      entityId:   ctx.entityId,
      score:      capped,
      riskLevel,
      factors,
      recommendation,
    };
  }
}
