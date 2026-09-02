import { useEffect, useState } from "react";
import { controladoriaMotorService } from "../../services/controladoria.service";
import { LinhaReceitaAutomatica } from "../../services/controladoria-mock.service";

/**
 * FASE 2 — as "Receitas/Despesas Automáticas" agora vêm das LINHAS DA DRE
 * OFICIAL (backend, SQL, período corrente, regime de competência), não mais de
 * `montarReceitasAutomaticas` no navegador sobre `limit:500`. Mesmo shape
 * exportado (`LinhaReceitaAutomatica`) — as telas de Receitas/Despesas/
 * Relatórios não precisaram mudar de estrutura.
 */
export function useReceitasAutomaticas(tenantId: string | undefined, _isMaster: boolean, _tenants: { id: string; name: string }[]) {
  const [receitas, setReceitas] = useState<LinhaReceitaAutomatica[]>([]);
  const [despesas, setDespesas] = useState<LinhaReceitaAutomatica[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const agora = new Date();
    controladoriaMotorService.dre(agora.getFullYear(), agora.getMonth() + 1, "competencia", tenantId)
      .then((dre) => {
        const iso = new Date(agora.getFullYear(), agora.getMonth(), 1).toISOString();
        const mapear = (l: { conta: string; valor: number; origem?: string }): LinhaReceitaAutomatica => ({
          id: `dre-${l.conta}`,
          descricao: l.conta.replace(/^\(-\)\s*/, ""),
          categoria: l.conta.replace(/^\(-\)\s*/, ""),
          origem: "Pagamentos",
          valor: Math.abs(l.valor),
          data: iso,
          tenantId: tenantId ?? "",
        });
        setReceitas(dre.linhas.filter((l) => l.grupo === "RECEITA" && Math.abs(l.valor) > 0).map(mapear));
        setDespesas(dre.linhas.filter((l) => (l.grupo === "DESPESA" || l.grupo === "CUSTO") && Math.abs(l.valor) > 0).map(mapear));
      })
      .catch(() => { setReceitas([]); setDespesas([]); })
      .finally(() => setLoading(false));
  }, [tenantId]);

  return { receitas, despesas, loading };
}
