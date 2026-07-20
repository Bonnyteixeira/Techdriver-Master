import { useEffect, useState } from "react";
import { listarPagamentos } from "../../services/payments.service";
import { listarCorridas } from "../../services/corridas.service";
import { listarMotoristas } from "../../services/motoristas.service";
import { billingPlansService } from "../../services/billing-plans.service";
import { getFinancialSummary } from "../../services/franchisees.service";
import { serviceCategoriesService } from "../../services/service-categories.service";
import { gerarDiarias } from "../../services/financeiro-mock.service";
import { montarReceitasAutomaticas, LinhaReceitaAutomatica, configuracoesControladoriaService } from "../../services/controladoria-mock.service";

/** Monta as "Receitas/Despesas Automáticas" (Pagamentos/Assinaturas/Royalties/
 *  Diárias/Cancelamentos/Taxa de Implantação/Taxa de Suporte) a partir de
 *  dados reais do Financeiro/Pagamentos/Motoristas/Franquias/Corridas —
 *  reaproveitado por Dashboard, Receitas, Despesas, DRE, Fluxo de Caixa,
 *  Indicadores e Relatórios. Royalties e taxas de franquia entram como
 *  RECEITA para a Matriz e como DESPESA para o próprio franqueado. */
export function useReceitasAutomaticas(tenantId: string | undefined, isMaster: boolean, tenants: { id: string; name: string }[]) {
  const [receitas, setReceitas] = useState<LinhaReceitaAutomatica[]>([]);
  const [despesas, setDespesas] = useState<LinhaReceitaAutomatica[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const vazioPaginado = { data: [], meta: { total: 0, page: 1, limit: 0, totalPages: 0 } };
    Promise.all([
      listarPagamentos({ tenantId, status: "APROVADO", limit: 500 }).catch(() => vazioPaginado),
      billingPlansService.listarAssinaturas(tenantId).catch(() => []),
      listarMotoristas({ tenantId, status: "ATIVO", limit: 300 }).catch(() => vazioPaginado),
      listarCorridas({ tenantId, limit: 500 }).catch(() => vazioPaginado),
      serviceCategoriesService.list(tenantId).catch(() => []),
      configuracoesControladoriaService.get(),
      tenantId
        ? getFinancialSummary(tenantId).then((r) => [{ tenantId, nomeTenant: "Sua Franquia", valor: Number(r.royaltyEstimado) || 0 }]).catch(() => [])
        : isMaster && tenants.length > 0
          ? Promise.all(tenants.map((t) => getFinancialSummary(t.id).then((r) => ({ tenantId: t.id, nomeTenant: t.name, valor: Number(r.royaltyEstimado) || 0 })).catch(() => ({ tenantId: t.id, nomeTenant: t.name, valor: 0 }))))
          : Promise.resolve([]),
    ]).then(([payRes, subs, motRes, corrRes, categorias, config, royaltiesPorTenant]) => {
      const diarias = gerarDiarias(motRes.data.map((m) => ({ id: m.id, name: m.name, tenantId: m.tenantId })), 25, 30);

      const taxasFranquiaPorTenant = tenantId
        ? [{ tenantId, nomeTenant: isMaster ? (tenants.find((t) => t.id === tenantId)?.name ?? "Franquia") : "Sua Franquia", taxaImplantacao: config.taxaImplantacaoPadrao, taxaSuporte: config.taxaSuporteMensal }]
        : isMaster && tenants.length > 0
          ? tenants.map((t) => ({ tenantId: t.id, nomeTenant: t.name, taxaImplantacao: config.taxaImplantacaoPadrao, taxaSuporte: config.taxaSuporteMensal }))
          : [];

      const { receitas: r, despesas: d } = montarReceitasAutomaticas({
        isMaster, payments: payRes.data, assinaturas: subs, royaltiesPorTenant, taxasFranquiaPorTenant, diarias, corridas: corrRes.data, categorias,
      });
      setReceitas(r);
      setDespesas(d);
    }).finally(() => setLoading(false));
  }, [tenantId, isMaster, tenants]);

  return { receitas, despesas, loading };
}
