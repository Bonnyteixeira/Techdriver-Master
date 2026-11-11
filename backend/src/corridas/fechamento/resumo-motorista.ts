import { Corrida } from '../entities/corrida.entity';
import { composicaoDoRecibo, ReciboItem } from '../recibo-corrida.service';

// ─────────────────────────────────────────────────────────────────────────────
//  TELA-32 / F6-07 (DRIVER_RIDE_SUMMARY) — resumo da corrida para o motorista,
//  montado só do que o fechamento GRAVOU (reabrível a qualquer momento, igual
//  para o app e o histórico). Antes a tela somava valores da estimativa do
//  aceite com os do fechamento: as linhas não fechavam com o total e não havia
//  cupom nem o percentual do modelo.
//   composição (tarifa, dinâmica, serviços, pedágio, espera, −cupom) = total
//   total − comissão da franquia (% e modelo) = ganho do motorista
//  Em dinheiro: o motorista recebeu o total em mãos e deve a comissão à
//  franquia (debitada da carteira); "não pagou" zera o ganho e a dívida.
// ─────────────────────────────────────────────────────────────────────────────

export interface ResumoMotorista {
  corridaId: string;
  finalizadoAt: Date | null;
  itens: ReciboItem[];
  total: number;
  cupom: { codigo: string | null; desconto: number; absorvidoPor: 'FRANQUIA' } | null;
  comissao: { valor: number; percentual: number | null; modelo: string | null };
  ganhoMotorista: number;
  pagamento: {
    metodo: string | null;
    dinheiro: { status: string | null; recebidoEmMaos: number; valorEntregue: number | null; troco: number | null; devidoAFranquia: number } | null;
  };
  trajeto: { distanciaKm: number | null; duracaoMinutos: number | null; fonteDistancia: string | null; criterioValorFinal: string | null; valorCotado: number | null };
}

const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function montarResumoMotorista(c: Corrida): ResumoMotorista {
  const { itens, total } = composicaoDoRecibo(c);
  const comissao = r2(Number(c.comissaoPlataforma));
  const desconto = r2(Number(c.descontoCupom));
  const dinheiro = c.pagamentoMetodo === 'DINHEIRO';
  const naoPagou = dinheiro && c.dinheiroStatus === 'NAO_PAGO';
  return {
    corridaId: c.id,
    finalizadoAt: c.finalizadoAt ?? null,
    itens,
    total,
    cupom: desconto >= 0.01 ? { codigo: c.cupomCodigo ?? null, desconto, absorvidoPor: 'FRANQUIA' } : null,
    comissao: { valor: naoPagou ? 0 : comissao, percentual: c.comissaoPercentual ?? null, modelo: c.modeloCobranca ?? null },
    // Conservação: total = ganho + comissão (o cupom já sai da comissão).
    ganhoMotorista: naoPagou ? 0 : r2(total - comissao),
    pagamento: {
      metodo: c.pagamentoMetodo ?? null,
      dinheiro: dinheiro
        ? {
          status: c.dinheiroStatus ?? null,
          recebidoEmMaos: naoPagou ? 0 : total,
          valorEntregue: c.dinheiroValorRecebido ?? null,
          troco: c.dinheiroTroco ?? null,
          devidoAFranquia: naoPagou ? 0 : comissao,
        }
        : null,
    },
    trajeto: {
      distanciaKm: c.distanciaKm ?? null, duracaoMinutos: c.duracaoMinutos ?? null,
      fonteDistancia: c.fonteDistanciaFechamento ?? null, criterioValorFinal: c.criterioValorFinal ?? null,
      valorCotado: c.valorCotado ?? null,
    },
  };
}
