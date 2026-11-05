// RN-055 / RN-056 — cancelamento depois do aceite (TELA-23 passageiro,
// TELA-24 motorista). Lógica pura, testável no jest-expo: os textos mostrados
// antes de confirmar e os motivos de cada papel. O servidor decide motivo e
// taxa (cancelamento-politica.ts); aqui só se descreve o que ele devolveu.

export interface TaxaCancelamento {
  cobravel: boolean;
  valor: number;
  gratisAte: string | null;
  motivo: string;
}

// O servidor recebe PASSAGEIRO_CANCELOU (passageiro) ou MOTORISTA_CANCELOU
// (motorista — a corrida volta à busca, RN-056); o texto escolhido vai em
// `descricao`.
export const MOTIVOS_CANCELAMENTO_PASSAGEIRO = [
  'O motorista está demorando',
  'O motorista pediu para cancelar',
  'Mudei de planos',
  'Vou usar outro transporte',
  'Outro motivo',
] as const;

export const MOTIVOS_CANCELAMENTO_MOTORISTA = [
  'Problema com o veículo',
  'Não consigo chegar ao local de embarque',
  'Passageiro pediu para cancelar',
  'Emergência pessoal',
  'Outro motivo',
] as const;

const brl = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;

const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Frase da taxa para o passageiro. `null` = não deu para consultar (sem rede):
// a tela avisa que a taxa da categoria pode ser cobrada em vez de prometer
// cancelamento grátis.
export function textoTaxaCancelamento(taxa: TaxaCancelamento | null, agora: Date = new Date()): string {
  if (!taxa) return 'Não foi possível consultar a taxa agora. Se você já passou do tempo gratuito, a taxa de cancelamento da categoria pode ser cobrada.';
  if (taxa.cobravel) return `Será cobrada a taxa de cancelamento de ${brl(taxa.valor)} (${taxa.motivo.toLowerCase()}).`;
  if (taxa.gratisAte && new Date(taxa.gratisAte) > agora) return `Cancelamento sem taxa até ${hhmm(taxa.gratisAte)}.`;
  return 'Cancelamento sem taxa.';
}

export const TEXTO_CANCELAMENTO_MOTORISTA =
  'A corrida volta para a busca e outro motorista será chamado para o passageiro. Cancelamentos frequentes entram na sua taxa de cancelamento.';
