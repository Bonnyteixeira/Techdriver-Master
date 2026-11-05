import { api } from '@core/api/axios';
import { Endpoints } from '@core/api/endpoints';

// RN-067 / TELA-36 — gorjeta ao motorista (backend/src/gorjetas). 100% vai
// para o motorista. Limites, prazo, "uma por corrida" e os métodos aceitos
// vêm do servidor — o app só mostra e manda o valor escolhido.
export type GorjetaMetodo = 'CARTEIRA' | 'PIX' | 'CARTAO_CREDITO';
export type GorjetaStatus = 'PENDENTE' | 'PAGA' | 'FALHOU' | 'CANCELADA';

export interface Gorjeta {
  id: string;
  corridaId: string;
  valor: number;
  metodo: GorjetaMetodo;
  status: GorjetaStatus;
  pagaAt: string | null;
  createdAt: string;
}

export interface GorjetaDaCorrida {
  gorjeta: Gorjeta | null;
  podeDar: boolean;
  motivoIndisponivel: string | null;
  metodosDisponiveis: GorjetaMetodo[];
  saldoCarteira: number;
  minimo: number;
  maximo: number;
  sugestoes: number[];
}

export const reais = (v: number) => `R$ ${Number(v).toFixed(2).replace('.', ',')}`;

/**
 * Valor digitado ("12,50") → número, conferindo os limites que o servidor
 * informou e o saldo da carteira. Só para a mensagem sair antes do envio —
 * o servidor confere tudo de novo.
 */
export function validarGorjeta(texto: string, cfg: Pick<GorjetaDaCorrida, 'minimo' | 'maximo' | 'saldoCarteira'>): { valor: number } | { erro: string } {
  const t = texto.trim();
  if (!t) return { erro: 'Escolha ou digite o valor da gorjeta.' };
  const n = Number(t.replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(n)) return { erro: 'Valor inválido.' };
  const valor = Math.round(n * 100) / 100;
  if (valor < cfg.minimo || valor > cfg.maximo) return { erro: `A gorjeta deve ser entre ${reais(cfg.minimo)} e ${reais(cfg.maximo)}.` };
  if (valor > cfg.saldoCarteira) return { erro: `Saldo da carteira insuficiente (disponível ${reais(cfg.saldoCarteira)}).` };
  return { valor };
}

export const tipService = {
  async daCorrida(corridaId: string): Promise<GorjetaDaCorrida> {
    const { data } = await api.get(Endpoints.GORJETA_CORRIDA(corridaId));
    return data.data as GorjetaDaCorrida;
  },

  async dar(corridaId: string, valor: number, metodo: GorjetaMetodo): Promise<Gorjeta> {
    const { data } = await api.post(Endpoints.GORJETA_CORRIDA(corridaId), { valor, metodo });
    return data.data as Gorjeta;
  },
};
