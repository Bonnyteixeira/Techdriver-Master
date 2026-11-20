import { ConflictException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { HOLDING_SLUG, TenantStatus } from './entities/tenant.entity';

export type PublicoProntidao = 'PASSAGEIRO' | 'MOTORISTA';

export interface ItemProntidao {
  id: string;
  ok: boolean;
  descricao: string;
  // Para quem o item BLOQUEIA (cadastro/login/corrida). Vazio = só recomendado.
  bloqueiaPara: PublicoProntidao[];
}

export interface ProntidaoTenant {
  tenantId: string;
  prontoPassageiro: boolean;
  prontoMotorista: boolean;
  itens: ItemProntidao[];
}

export const TENANT_NOT_PRODUCTION_READY = 'TENANT_NOT_PRODUCTION_READY';
const CONTRATO_MOTORISTA = 'Contrato de Parceria';

// RN-036 — Prontidão do tenant para produção. Diferente do checklist de
// HOMOLOGAÇÃO (TenantsService.getActivationReadiness — cidade + categoria,
// bloqueia a ativação pela Matriz), este diz se a operação consegue de fato
// atender quem usa o app: tarifa configurada, meio de pagamento, contrato do
// motorista, tipos de documento e modalidade. Sem prontidão o backend responde
// 409 TENANT_NOT_PRODUCTION_READY no cadastro, no login (DRIVER/PASSENGER) e
// na criação de corrida — antes o usuário entrava e travava no meio do fluxo.
// Nenhum item exige preço definido pela MATRIZ (governança: preço é do
// franqueado); só que o franqueado tenha configurado o dele.
@Injectable()
export class TenantReadinessService {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  async avaliar(tenantId: string, manager?: EntityManager): Promise<ProntidaoTenant> {
    const q = (sql: string, params: unknown[]) => (manager ?? this.dataSource.manager).query(sql, params);
    const [tenant] = await q(
      `SELECT id, slug, status, city, state, enabled_payment_methods AS "metodos" FROM tenants WHERE id = $1`,
      [tenantId],
    );
    const ambos: PublicoProntidao[] = ['PASSAGEIRO', 'MOTORISTA'];
    if (!tenant) {
      return { tenantId, prontoPassageiro: false, prontoMotorista: false, itens: [{ id: 'tenant', ok: false, descricao: 'Operação inexistente', bloqueiaPara: ambos }] };
    }
    const [contagens] = await q(
      `SELECT
         (SELECT count(*) FROM service_categories c
           WHERE c.tenant_id = $1 AND c.active = true AND c.deleted_at IS NULL
             AND (coalesce(c.base_fare, 0) > 0 OR coalesce(c.price_per_km, 0) > 0 OR coalesce(c.minimum_fare, 0) > 0))::int AS "categoriasComTarifa",
         (SELECT count(*) FROM tenant_payment_providers p WHERE p.tenant_id = $1 AND p.status = 'ATIVO')::int AS "gatewaysAtivos",
         (SELECT count(*) FROM contracts k WHERE k.tenant_id = $1 AND k.contract_type = $2 AND k.status IN ('ATIVO', 'PENDENTE_ASSINATURA'))::int AS "contratos",
         (SELECT count(*) FROM driver_document_types d WHERE d.tenant_id = $1 AND d.ativo = true)::int AS "tiposDocumento",
         (SELECT count(*) FROM driver_billing_plans b WHERE b.tenant_id = $1)::int AS "modalidades",
         (SELECT count(*) FROM settings s WHERE (s.tenant_id = $1 OR s.tenant_id IS NULL) AND s.key = 'FCM_PROJECT_ID' AND s.value <> '')::int AS "fcm"`,
      [tenantId, CONTRATO_MOTORISTA],
    );
    const metodos: string[] | null = Array.isArray(tenant.metodos) ? tenant.metodos : null;
    // enabled_payment_methods NULL = sem filtro (todos os métodos, inclusive dinheiro).
    const aceitaDinheiro = metodos === null || metodos.some((m) => /dinheiro|cash/i.test(String(m)));
    const fcmGlobalEnv = !!process.env.FCM_PROJECT_ID;

    const itens: ItemProntidao[] = [
      { id: 'operacao', ok: tenant.slug !== HOLDING_SLUG, descricao: 'É uma operação (a Holding/Matriz não atende pelo app)', bloqueiaPara: ambos },
      { id: 'status', ok: tenant.status === TenantStatus.ATIVO, descricao: 'Operação homologada (status ATIVO)', bloqueiaPara: ambos },
      { id: 'cidade', ok: !!String(tenant.city ?? '').trim() && !!String(tenant.state ?? '').trim(), descricao: 'Cidade e estado da operação', bloqueiaPara: ambos },
      { id: 'tarifa', ok: contagens.categoriasComTarifa > 0, descricao: 'Ao menos uma categoria ativa com tarifa configurada', bloqueiaPara: ambos },
      { id: 'pagamento', ok: contagens.gatewaysAtivos > 0 || aceitaDinheiro, descricao: 'Gateway de pagamento ativo ou pagamento em dinheiro habilitado', bloqueiaPara: ['PASSAGEIRO'] },
      { id: 'contratoMotorista', ok: contagens.contratos > 0, descricao: 'Contrato de parceria do motorista publicado', bloqueiaPara: ['MOTORISTA'] },
      { id: 'tiposDocumento', ok: contagens.tiposDocumento > 0, descricao: 'Tipos de documento do motorista configurados', bloqueiaPara: ['MOTORISTA'] },
      { id: 'modalidade', ok: contagens.modalidades > 0, descricao: 'Ao menos uma modalidade de cobrança do motorista', bloqueiaPara: ['MOTORISTA'] },
      // Recomendado (não bloqueia): sem FCM próprio o push cai no projeto da Matriz.
      { id: 'fcm', ok: contagens.fcm > 0 || fcmGlobalEnv, descricao: 'Push (FCM) configurado — da franquia ou da Matriz', bloqueiaPara: [] },
    ];
    const pronto = (p: PublicoProntidao) => itens.every((i) => i.ok || !i.bloqueiaPara.includes(p));
    return { tenantId, prontoPassageiro: pronto('PASSAGEIRO'), prontoMotorista: pronto('MOTORISTA'), itens };
  }

  async assertPronto(tenantId: string, publico: PublicoProntidao, manager?: EntityManager): Promise<void> {
    const r = await this.avaliar(tenantId, manager);
    const ok = publico === 'PASSAGEIRO' ? r.prontoPassageiro : r.prontoMotorista;
    if (ok) return;
    // Motorista bloqueado ≠ cidade fora do ar: passageiros podem já estar
    // sendo atendidos — a mensagem diz exatamente o que falta liberar.
    const message = publico === 'MOTORISTA' && r.prontoPassageiro
      ? 'O cadastro de motoristas ainda não está liberado nesta cidade — a operação está concluindo a configuração. Tente novamente mais tarde.'
      : 'Este serviço ainda não está disponível nesta cidade. Tente novamente mais tarde ou escolha outra cidade.';
    throw new ConflictException({
      code: TENANT_NOT_PRODUCTION_READY,
      message,
      details: { pendencias: r.itens.filter((i) => !i.ok && i.bloqueiaPara.includes(publico)).map((i) => i.id) },
    });
  }
}
