import { Despesa } from "../../services/controladoria-mock.service";

export interface ResultadoDRE {
  receitaBruta: number;
  impostos: number;
  receitaLiquida: number;
  custosOperacionais: number;
  lucroOperacional: number;
  ebitda: number;
  lucroLiquido: number;
  margemLiquida: number;
}

/** DRE gerencial simplificada: sem depreciação/amortização/juros modelados
 *  separadamente, então EBITDA e Lucro Líquido coincidem com o Lucro
 *  Operacional — é a leitura mais fiel possível sem inventar contas que o
 *  sistema não rastreia. */
export function calcularDRE(receitaBrutaTotal: number, aliquotaImpostosPct: number, custosOperacionaisTotal: number): ResultadoDRE {
  const impostos = receitaBrutaTotal * (aliquotaImpostosPct / 100);
  const receitaLiquida = receitaBrutaTotal - impostos;
  const lucroOperacional = receitaLiquida - custosOperacionaisTotal;
  const margemLiquida = receitaBrutaTotal > 0 ? (lucroOperacional / receitaBrutaTotal) * 100 : 0;
  return {
    receitaBruta: receitaBrutaTotal,
    impostos,
    receitaLiquida,
    custosOperacionais: custosOperacionaisTotal,
    lucroOperacional,
    ebitda: lucroOperacional,
    lucroLiquido: lucroOperacional,
    margemLiquida,
  };
}

export function somaDespesasValidas(despesas: Despesa[]): number {
  return despesas.filter((d) => d.status !== "CANCELADO").reduce((s, d) => s + d.valor, 0);
}
