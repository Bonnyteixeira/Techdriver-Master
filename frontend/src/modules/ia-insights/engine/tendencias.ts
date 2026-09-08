// Tendências temporais — 30/90/180 dias. Dois indicadores reais, sem dado
// fabricado: volume+cancelamento de corridas (agregação SQL semanal, ver
// CorridasService.getTendenciaOperacional) e receita mensal (reaproveita o
// mesmo motor de DRE oficial da Controladoria que useFinanceiroInsights já
// usa — nenhum cálculo paralelo, só uma janela mais larga de meses).
import { useEffect, useState } from "react";
import { useVisibilidadeModulos } from "../../../hooks/useVisibilidadeModulos";
import { tendenciaOperacional, TendenciaOperacional } from "../../../services/corridas.service";
import { controladoriaMotorService } from "../../../services/controladoria.service";
import { Tendencia, DirecaoTendencia, RiscoTendencia } from "./types";

const MESES_POR_JANELA: Record<30 | 90 | 180, number> = { 30: 1, 90: 3, 180: 6 };

function direcao(variacaoPct: number | null, limiar = 5): DirecaoTendencia {
  if (variacaoPct === null) return "ESTAVEL";
  if (variacaoPct > limiar) return "CRESCIMENTO";
  if (variacaoPct < -limiar) return "QUEDA";
  return "ESTAVEL";
}

function analisarOperacional(t: TendenciaOperacional): Tendencia {
  const dir = direcao(t.variacaoVolumePct);
  const cancelamentoSubiu = t.variacaoCancelamentoPP !== null && t.variacaoCancelamentoPP > 3;
  const risco: RiscoTendencia = cancelamentoSubiu || (dir === "QUEDA" && t.totalAnterior > 0) ? "OPERACIONAL" : null;
  const partes: string[] = [];
  partes.push(t.variacaoVolumePct === null
    ? `${t.totalAtual} corrida(s) no período (sem janela anterior pra comparar)`
    : `Volume ${t.variacaoVolumePct >= 0 ? "cresceu" : "caiu"} ${Math.abs(t.variacaoVolumePct).toFixed(1)}% frente à janela anterior`);
  if (cancelamentoSubiu) partes.push(`cancelamento subiu ${t.variacaoCancelamentoPP!.toFixed(1)} p.p.`);
  return {
    indicador: "Volume de Corridas", janelaDias: t.janelaDias, serie: t.serie,
    variacaoPct: t.variacaoVolumePct, direcao: dir, risco, comentario: partes.join(" — "),
  };
}

function analisarFinanceira(serie: { data: string; valor: number }[], janelaDias: 30 | 90 | 180): Tendencia {
  const primeira = serie[0]?.valor ?? 0;
  const ultima = serie[serie.length - 1]?.valor ?? 0;
  const variacaoPct = primeira > 0 ? ((ultima - primeira) / primeira) * 100 : null;
  const dir = direcao(variacaoPct);
  const risco: RiscoTendencia = dir === "QUEDA" ? "FINANCEIRO" : null;
  const comentario = variacaoPct === null
    ? "Sem receita no início da janela pra comparar variação"
    : `Receita mensal ${variacaoPct >= 0 ? "cresceu" : "caiu"} ${Math.abs(variacaoPct).toFixed(1)}% entre o primeiro e o último mês da janela`;
  return { indicador: "Receita Mensal", janelaDias, serie, variacaoPct, direcao: dir, risco, comentario };
}

export function useTendencias(tenantId: string | undefined, janelaDias: 30 | 90 | 180) {
  const podeVer = useVisibilidadeModulos();
  const habilitado = podeVer({ moduleId: "corridas" }) || podeVer({ moduleId: "controladoria" });
  const [tendencias, setTendencias] = useState<Tendencia[]>([]);
  const [loading, setLoading] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    setLoading(true);
    setErro(false);
    const agora = new Date();
    const meses = MESES_POR_JANELA[janelaDias];
    const pedidosDre = Array.from({ length: meses }, (_, i) => {
      const d = new Date(agora.getFullYear(), agora.getMonth() - (meses - 1 - i), 1);
      return controladoriaMotorService.dre(d.getFullYear(), d.getMonth() + 1, "competencia", tenantId)
        .then((dre) => ({ data: d.toISOString().slice(0, 10), valor: dre?.receitaBruta ?? 0 }));
    });

    Promise.all([
      tendenciaOperacional(tenantId, janelaDias),
      Promise.all(pedidosDre),
    ]).then(([opTendencia, serieFinanceira]) => {
      const lista: Tendencia[] = [];
      if (podeVer({ moduleId: "corridas" })) lista.push(analisarOperacional(opTendencia));
      if (podeVer({ moduleId: "controladoria" })) lista.push(analisarFinanceira(serieFinanceira, janelaDias));
      setTendencias(lista);
    }).catch(() => setErro(true)).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenantId, janelaDias]);

  return { tendencias: habilitado ? tendencias : [], loading: habilitado && loading, erro: habilitado && erro, habilitado };
}
