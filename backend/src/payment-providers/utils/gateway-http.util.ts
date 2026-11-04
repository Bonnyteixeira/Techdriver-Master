import { Logger } from '@nestjs/common';
import {
  GatewayConfiguracaoError, PagamentoIncertoError, PaymentProviderCredentials,
} from '../interfaces/payment-provider.interface';

// Chamadas HTTP aos gateways de cobrança — um ponto só para as três regras
// que valem para todo adapter:
//  • F3-12 — timeout em toda chamada (antes um gateway travado segurava a
//    requisição do passageiro até o timeout do proxy);
//  • RN-047 — classificação do erro: 5xx/timeout/rede = INCERTO (pode ter
//    cobrado, nunca failover), 4xx = recusa definitiva de configuração/
//    validação (nada cobrado, failover permitido). Recusa do cartão em si é
//    detectada pelo adapter (ex.: Stripe `card_error`) antes desta regra;
//  • P0-02 / RN-049 — dry-run (resposta fictícia sem credencial) e sandbox
//    proibidos em produção.

export const GATEWAY_TIMEOUT_MS = 20_000;

export function pagamentosEmProducao(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * RN-049 — credencial de teste (ambiente Sandbox, `sk_test_…`) só fora de
 * produção, ou em homologação declarada (`PAGAMENTOS_PERMITIR_SANDBOX=true`
 * no .env do ambiente de homologação — nunca no de produção).
 */
export function sandboxPermitido(): boolean {
  return !pagamentosEmProducao() || process.env.PAGAMENTOS_PERMITIR_SANDBOX === 'true';
}

export function credencialDeTeste(credentials: PaymentProviderCredentials): boolean {
  if (credentials.ambiente === 'Sandbox') return true;
  const chaves = [credentials.secretKey, credentials.publicKey, credentials.accessToken].map((c) => c?.trim() ?? '');
  return chaves.some((c) => /^(sk|pk|rk)_test_/.test(c) || /^TEST-/.test(c));
}

/**
 * P0-02 — sem credencial o adapter só responde em dry-run fora de produção
 * (dev/teste, sempre logado como [DRY-RUN]). Em produção a operação é
 * recusada como erro de configuração: nunca devolve id/QR fictício como se
 * fosse cobrança real.
 */
export function exigirCredencialOuDryRun(logger: Logger, gateway: string, operacao: string): void {
  if (pagamentosEmProducao()) {
    throw new GatewayConfiguracaoError(`${gateway} sem credencial configurada — ${operacao} recusada (dry-run é proibido em produção).`);
  }
  logger.warn(`[DRY-RUN] ${gateway} sem credencial configurada — ${operacao}`);
}

/** fetch com timeout; falha de rede/timeout vira PagamentoIncertoError (o gateway pode ter processado). */
export async function fetchGateway(gateway: string, url: string, init: RequestInit, timeoutMs = GATEWAY_TIMEOUT_MS): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    const e = err as Error;
    const motivo = e?.name === 'TimeoutError' || e?.name === 'AbortError' ? `timeout de ${timeoutMs / 1000}s` : e?.message;
    throw new PagamentoIncertoError(`${gateway}: sem resposta do gateway (${motivo}) — resultado incerto, vai para conciliação.`);
  }
}

/** Erro de uma resposta não-ok, já classificado (RN-047). */
export async function erroDaResposta(gateway: string, metodo: string, path: string, res: Response): Promise<Error> {
  const texto = await res.text().catch(() => '');
  return erroDoStatus(gateway, metodo, path, res.status, texto);
}

export function erroDoStatus(gateway: string, metodo: string, path: string, status: number, texto: string): Error {
  const mensagem = `${gateway} ${metodo} ${path} → ${status}: ${(texto ?? '').slice(0, 500)}`;
  // 408 e 5xx: o gateway pode ter processado — incerto. 429 e demais 4xx:
  // requisição recusada antes de processar — nada cobrado.
  if (status === 408 || status >= 500) return new PagamentoIncertoError(mensagem);
  return new GatewayConfiguracaoError(mensagem);
}
