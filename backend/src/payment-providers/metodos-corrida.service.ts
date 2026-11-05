import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant } from '../tenants/entities/tenant.entity';
import { PagamentoMetodo } from '../corridas/entities/corrida.entity';
import { ContextoNegocio, MetodoPagamento } from './entities/payment-routing-rule.entity';
import { CapacidadeGateway } from './interfaces/payment-provider.interface';
import { PaymentRouterService, RoutingCandidate } from './payment-router.service';

// Validade padrão do Pix pós-pago da corrida quando o gateway não define a
// sua no painel (Plataforma & Integrações → gateway → "Validade do Pix").
export const PIX_EXPIRACAO_PADRAO_MIN = 15;

export interface MetodoCorridaDisponivel {
  metodo: PagamentoMetodo;
  disponivel: boolean;
  /** Por que não está disponível (texto para o app). */
  motivo?: string;
}

export interface ConfigPagamentoCorrida {
  metodos: MetodoCorridaDisponivel[];
  /** CAP-02 — provider de cartão resolvido + chave PÚBLICA (nunca a secreta). */
  cartao: { provider: string; tenantPaymentProviderId: string; chavePublica: string | null } | null;
  pix: { provider: string; expiraEmMinutos: number } | null;
}

// Capacidade que o gateway precisa ter para cada método da corrida (CAP-01):
// cartão é cadastrado no aparelho e pré-autorizado (D2); Pix é cobrança
// dinâmica gerada no fim da corrida (D3).
const CAPACIDADE_POR_METODO: Partial<Record<PagamentoMetodo, { metodo: MetodoPagamento; capacidade: CapacidadeGateway }>> = {
  [PagamentoMetodo.CARTAO_CREDITO]: { metodo: MetodoPagamento.CARTAO_CREDITO, capacidade: 'preAutorizacao' },
  [PagamentoMetodo.CARTAO_DEBITO]: { metodo: MetodoPagamento.CARTAO_DEBITO, capacidade: 'preAutorizacao' },
  [PagamentoMetodo.PIX]: { metodo: MetodoPagamento.PIX, capacidade: 'pix' },
};

/** RN-045 — `enabled_payment_methods` NULL = sem restrição (mesma regra do readiness). */
export function metodoLiberadoNaFranquia(enabled: string[] | null | undefined, metodo: PagamentoMetodo): boolean {
  if (!Array.isArray(enabled)) return true;
  return enabled.includes(metodo);
}

// RN-045 / CAP-02 — fonte única de "quais formas de pagamento a corrida aceita
// neste tenant": interseção entre o que a franquia liberou
// (`Tenant.enabledPaymentMethods`) e o que o Motor de Roteamento consegue
// cobrar de verdade (regra ativa com gateway capaz). Usada pelo endpoint de
// configuração do app e pela validação no create da corrida — o app nunca
// oferece um método que o servidor recusaria.
@Injectable()
export class MetodosCorridaService {
  constructor(
    @InjectRepository(Tenant)
    private readonly tenantsRepo: Repository<Tenant>,
    private readonly router: PaymentRouterService,
  ) {}

  /** Cadeia capaz para o método da corrida, ou null (sem regra/sem gateway capaz). */
  async cadeiaDoMetodo(tenantId: string, metodo: PagamentoMetodo): Promise<RoutingCandidate[] | null> {
    const req = CAPACIDADE_POR_METODO[metodo];
    if (!req) return null;
    try {
      return await this.router.resolverCadeiaObrigatoria(tenantId, ContextoNegocio.CORRIDA, req.metodo, req.capacidade);
    } catch (err) {
      if (err instanceof BadRequestException) throw err;
      return null;
    }
  }

  async configuracao(tenantId: string, passageiro?: { aceitaDinheiro?: boolean | null }): Promise<ConfigPagamentoCorrida> {
    const tenant = await this.tenantsRepo.findOne({ where: { id: tenantId }, select: { id: true, enabledPaymentMethods: true } });
    const enabled = tenant?.enabledPaymentMethods ?? null;
    const metodos: MetodoCorridaDisponivel[] = [];
    let cartao: ConfigPagamentoCorrida['cartao'] = null;
    let pix: ConfigPagamentoCorrida['pix'] = null;

    for (const metodo of Object.values(PagamentoMetodo)) {
      if (!metodoLiberadoNaFranquia(enabled, metodo)) {
        metodos.push({ metodo, disponivel: false, motivo: 'Forma de pagamento não aceita nesta cidade.' });
        continue;
      }
      if (metodo === PagamentoMetodo.DINHEIRO) {
        const aceita = passageiro?.aceitaDinheiro !== false;
        metodos.push(aceita ? { metodo, disponivel: true } : { metodo, disponivel: false, motivo: 'Ative "aceito pagar em dinheiro" em Formas de Pagamento.' });
        continue;
      }
      if (metodo === PagamentoMetodo.CARTEIRA_DIGITAL) {
        metodos.push({ metodo, disponivel: true });
        continue;
      }
      const cadeia = await this.cadeiaDoMetodo(tenantId, metodo);
      if (!cadeia) {
        metodos.push({ metodo, disponivel: false, motivo: 'Forma de pagamento indisponível no momento nesta cidade.' });
        continue;
      }
      metodos.push({ metodo, disponivel: true });
      const primeiro = cadeia[0];
      if ((metodo === PagamentoMetodo.CARTAO_CREDITO || metodo === PagamentoMetodo.CARTAO_DEBITO) && !cartao) {
        cartao = {
          provider: primeiro.adapter.code,
          tenantPaymentProviderId: primeiro.tenantPaymentProvider.id,
          chavePublica: primeiro.credentials.publicKey?.trim() || null,
        };
      }
      if (metodo === PagamentoMetodo.PIX) {
        pix = { provider: primeiro.adapter.code, expiraEmMinutos: primeiro.tenantPaymentProvider.pixExpiracaoMinutos ?? PIX_EXPIRACAO_PADRAO_MIN };
      }
    }
    return { metodos, cartao, pix };
  }

  /** RN-045 — recusa no create da corrida um método que a franquia/roteador não aceitam. */
  async assertMetodoDisponivel(tenantId: string, metodo: PagamentoMetodo, passageiro?: { aceitaDinheiro?: boolean | null }): Promise<void> {
    const cfg = await this.configuracao(tenantId, passageiro);
    const item = cfg.metodos.find((m) => m.metodo === metodo);
    if (!item?.disponivel) {
      throw new BadRequestException(item?.motivo ?? `Forma de pagamento ${metodo} indisponível.`);
    }
  }
}
