// Módulo Pagamentos — dados auxiliares. Transações, PIX, Reembolsos, Falhas,
// Conciliação e Logs usam dado real de `Payment` (services/payments.service.ts).
// Boletos agora também é real — backend/src/payments trata BOLETO como um
// PaymentMethod de verdade (Asaas billingType BOLETO), sem mais gerador
// fictício aqui. Bandeira/parcelas do cartão foram removidas da UI — o fluxo
// de pagamento com cartão deste sistema nunca capturou esses dados (aprova
// na hora, sem tokenização), então não existe fonte real pra eles.
import { settingsService } from "./settings.service";

/* ─── Gateways — última conexão real (data do último webhook recebido) ──── */

export async function ultimaConexaoGateway(): Promise<string | null> {
  const all = await settingsService.getAll();
  return all["GATEWAY_LAST_WEBHOOK_ASAAS"] ?? null;
}

/* ─── Configurações do módulo ───────────────────────────────────────────── */

export interface ConfiguracoesPagamentos {
  reprocessamentoAutomatico: boolean;
  tempoExpiracaoPixMinutos: number;
  tentativasAutomaticas: number;
  logsCompletos: boolean;
  validacaoWebhook: boolean;
  protecaoDuplicidade: boolean;
}

const DEFAULT_CONFIG: ConfiguracoesPagamentos = {
  reprocessamentoAutomatico: false,
  tempoExpiracaoPixMinutos: 30,
  tentativasAutomaticas: 3,
  logsCompletos: true,
  validacaoWebhook: true,
  protecaoDuplicidade: true,
};

const KEY_CONFIG = "PAGAMENTOS_CONFIG";

export const configuracoesPagamentosService = {
  async get(): Promise<ConfiguracoesPagamentos> {
    const all = await settingsService.getAll();
    const raw = all[KEY_CONFIG];
    if (!raw) return DEFAULT_CONFIG;
    try {
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) } as ConfiguracoesPagamentos;
    } catch {
      return DEFAULT_CONFIG;
    }
  },
  async update(payload: Partial<ConfiguracoesPagamentos>): Promise<ConfiguracoesPagamentos> {
    const atual = await this.get();
    const atualizado = { ...atual, ...payload };
    await settingsService.update({ [KEY_CONFIG]: JSON.stringify(atualizado) });
    return atualizado;
  },
};
