// Colunas `decimal` do Postgres chegam da API como TEXTO ("190.00"), mesmo
// tipadas `number` nos DTOs. Achado na varredura das respostas reais
// (2026-11-17): na Carteira do passageiro, "Conferir pagamento" da recarga Pix
// comparava `"190.00" > "90.00"` — comparação ALFABÉTICA, falso — e dizia
// "Pagamento ainda não confirmado" com o dinheiro já na conta. Normalizar na
// entrada (serviço) para nenhuma tela receber texto onde espera número.

/** Converte para número os campos listados quando vierem como texto numérico. */
export function numerarCampos<T extends Record<string, any>>(obj: T | null | undefined, campos: readonly string[]): T {
  if (!obj || typeof obj !== 'object') return obj as unknown as T;
  const out: Record<string, any> = { ...obj };
  for (const c of campos) {
    const v = out[c];
    if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) out[c] = Number(v);
  }
  return out as T;
}

const CAMPOS_CARTEIRA = ['balance', 'balanceBlocked'] as const;
const CAMPOS_TRANSACAO = ['amount', 'balanceAfter', 'balanceBefore'] as const;

/** `{ wallet: {balance, balanceBlocked}, ... }` com números de verdade. */
export function normalizarCarteira<T extends { wallet?: Record<string, any> | null }>(r: T | null | undefined): T {
  if (!r || typeof r !== 'object') return r as unknown as T;
  return { ...r, wallet: r.wallet ? numerarCampos(r.wallet, CAMPOS_CARTEIRA) : r.wallet };
}

export function normalizarTransacoes<T extends Record<string, any>>(lista: T[] | null | undefined): T[] {
  return Array.isArray(lista) ? lista.map((t) => numerarCampos(t, CAMPOS_TRANSACAO)) : (lista as unknown as T[]);
}
