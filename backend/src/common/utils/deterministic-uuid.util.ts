import { createHash } from 'crypto';

// Achado real (certificação nacional — homologação ao vivo): o calculo mensal
// de royalties usava uma string composta (`royalty-{tenantId}-{ano}-{mes}`)
// como referenceId de idempotência em WalletsService.registrarRoyalty(), mas
// wallet_transactions.reference_id é `uuid` no Postgres — qualquer franquia
// com royaltyAmount > 0 fazia a query de idempotência falhar com
// "invalid input syntax for type uuid", capturado silenciosamente pelo
// try/catch do scheduler (nunca lançava carteira nenhuma, nunca aparecia no
// relatório, sem alertar ninguém). Deriva um UUID determinístico (mesma
// entrada sempre gera a mesma saída) a partir de uma chave arbitrária, pra
// caber na coluna uuid existente sem precisar de migration nem mudar o
// índice único de idempotência (idx_wallet_tx_settlement_idempotency).
export function deterministicUuid(key: string): string {
  const hash = createHash('sha256').update(key).digest('hex');
  return [
    hash.slice(0, 8),
    hash.slice(8, 12),
    `4${hash.slice(13, 16)}`,
    `${((parseInt(hash[16], 16) & 0x3) | 0x8).toString(16)}${hash.slice(17, 20)}`,
    hash.slice(20, 32),
  ].join('-');
}
