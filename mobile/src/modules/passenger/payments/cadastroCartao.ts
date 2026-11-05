import { PassengerCardDto, PassengerCardTipo } from './payment.types';
import { CadastroCartaoPreparado, mensagemDeErro } from './ridePayment.service';

// ─────────────────────────────────────────────────────────────────────────────
//  P0-01 / CAP-10 — cadastro de cartão NO APARELHO pelo SDK do gateway que o
//  servidor resolveu para o tenant (Motor de Roteamento, D2). Número,
//  validade e CVV são digitados na folha do próprio SDK (Stripe PaymentSheet
//  com SetupIntent) e nunca passam pelo app nem pelo backend (PCI): o backend
//  só recebe o id do SetupIntent confirmado. A chave usada aqui é a PÚBLICA
//  (`pk_…`) devolvida pelo servidor — nunca embutida no build.
//  O SDK entra por injeção (`SdkCartao`) para a regra ser testável sem o
//  módulo nativo.
// ─────────────────────────────────────────────────────────────────────────────

export interface SdkCartao {
  initStripe(params: { publishableKey: string; merchantIdentifier?: string; urlScheme?: string }): Promise<void>;
  initPaymentSheet(params: {
    setupIntentClientSecret: string; merchantDisplayName: string; returnURL?: string;
  }): Promise<{ error?: { code: string; message: string } }>;
  presentPaymentSheet(): Promise<{ error?: { code: string; message: string } }>;
}

export interface ApiCartao {
  prepararCartao(): Promise<CadastroCartaoPreparado>;
  confirmarCartao(setupId: string, tipo?: PassengerCardTipo): Promise<PassengerCardDto>;
}

export type ResultadoCadastroCartao =
  | { ok: true; cartao: PassengerCardDto }
  | { ok: false; cancelado: true }
  | { ok: false; cancelado: false; erro: string };

/** Gateways cujo SDK de cartão o app sabe abrir (hoje só Stripe — demais ⏸ GAP-01..05). */
export const PROVIDERS_COM_SDK_NO_APP = ['STRIPE'] as const;

export async function cadastrarCartaoNoAparelho(
  sdk: SdkCartao, api: ApiCartao, opcoes: { tipo?: PassengerCardTipo; returnURL?: string } = {},
): Promise<ResultadoCadastroCartao> {
  let prep: CadastroCartaoPreparado;
  try {
    prep = await api.prepararCartao();
  } catch (err) {
    return { ok: false, cancelado: false, erro: mensagemDeErro(err, 'Cadastro de cartão indisponível nesta cidade no momento.') };
  }
  if (!(PROVIDERS_COM_SDK_NO_APP as readonly string[]).includes(prep.provider)) {
    return { ok: false, cancelado: false, erro: 'O gateway de cartão desta cidade ainda não permite cadastrar o cartão pelo app.' };
  }
  try {
    await sdk.initStripe({ publishableKey: prep.chavePublica });
    const init = await sdk.initPaymentSheet({
      setupIntentClientSecret: prep.clientSecret, merchantDisplayName: 'TechDriver', returnURL: opcoes.returnURL,
    });
    if (init.error) return { ok: false, cancelado: false, erro: init.error.message };
    const r = await sdk.presentPaymentSheet();
    if (r.error) {
      return r.error.code === 'Canceled' ? { ok: false, cancelado: true } : { ok: false, cancelado: false, erro: r.error.message };
    }
  } catch (err) {
    return { ok: false, cancelado: false, erro: (err as Error)?.message ?? 'Não foi possível abrir o cadastro do cartão.' };
  }
  try {
    const cartao = await api.confirmarCartao(prep.setupId, opcoes.tipo);
    return { ok: true, cartao };
  } catch (err) {
    return { ok: false, cancelado: false, erro: mensagemDeErro(err, 'O cartão não pôde ser salvo. Tente novamente.') };
  }
}
