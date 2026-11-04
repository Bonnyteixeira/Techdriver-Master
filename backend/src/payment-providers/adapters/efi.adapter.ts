import { Injectable, Logger } from '@nestjs/common';
import { request as httpsRequest } from 'https';
import { randomUUID } from 'crypto';
import {
  IPaymentProvider, PaymentProviderCredentials, CreateChargeParams, ChargeResult, WebhookResult,
  DestinoTransferencia, TransferParams, TransferResult, TransferStatus, TransferWebhookResult, TransferenciaRecusadaError,
  CapacidadesGateway, StatusGateway, EstornoOpcoes, SituacaoGateway, GatewayConfiguracaoError, CapacidadeAusenteError,
} from '../interfaces/payment-provider.interface';
import { constantTimeEqual } from '../../common/utils/constant-time-equal.util';
import { erroDaResposta, erroDoStatus, exigirCredencialOuDryRun, fetchGateway } from '../utils/gateway-http.util';

// Adapter real da Efí (ex-Gerencianet) — é o único gateway do catálogo cuja
// API Pix (v2) exige mTLS: certificado .p12 (base64, sem senha — assumido,
// não há como confirmar isso genericamente) em TODA requisição, inclusive a
// de obter o token OAuth2. Por isso usa o módulo `https` nativo do Node (com
// `pfx` no agente) em vez do `fetch` global usado no resto do sistema — fetch/
// undici não expõe um jeito simples de anexar certificado cliente por
// requisição sem uma dependência extra. Boleto é uma API totalmente separada
// (Cobranças v1, sem mTLS) — usa `fetch` normalmente, como os outros adapters.
@Injectable()
export class EfiAdapter implements IPaymentProvider {
  readonly code = 'EFI';
  private readonly logger = new Logger(EfiAdapter.name);

  // GAP-02 — cartão (SDK Efí client-side), pré-autorização e devolução Pix
  // parcial ausentes; webhook com hmac fixo na query (não assinado) →
  // confirmação só por consulta (CAP-12). Pix expira em segundos (`calendario.expiracao`).
  capacidades(): CapacidadesGateway {
    return {
      pix: true, boleto: true, tokenizacaoCliente: false, cartaoSalvo: false, preAutorizacao: false,
      capturaParcial: false, estornoParcial: false, webhookAssinado: false, idempotencia: false, expiracaoPixMinutos: true,
    };
  }

  private hostPix(credentials: PaymentProviderCredentials): string {
    return credentials.ambiente === 'Produção' ? 'pix.api.efipay.com.br' : 'pix-h.api.efipay.com.br';
  }

  private baseCobrancas(credentials: PaymentProviderCredentials): string {
    return credentials.ambiente === 'Produção' ? 'https://cobrancas.api.efipay.com.br' : 'https://cobrancas-h.api.efipay.com.br';
  }

  // Requisição HTTPS com certificado cliente (mTLS) — sem cache de token (a
  // cada chamada refaz o OAuth2); simplificação aceitável dado o volume baixo
  // de chamadas neste sistema, documentada aqui em vez de escondida.
  private httpsComCertificado<T>(host: string, method: string, path: string, body: unknown, headers: Record<string, string>, certificadoBase64: string): Promise<T> {
    return new Promise((resolve, reject) => {
      const payload = body ? JSON.stringify(body) : undefined;
      const req = httpsRequest({
        host,
        path,
        method,
        headers: { ...headers, ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}) },
        pfx: Buffer.from(certificadoBase64, 'base64'),
        passphrase: '',
        // Sem resposta em 20s = resultado incerto (nunca tratado como recusa).
        timeout: 20_000,
      }, (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => {
          if ((res.statusCode ?? 0) >= 400) {
            // statusCode anexado: 4xx = recusa definitiva (repasse distingue de falha incerta).
            return reject(Object.assign(new Error(`Efí ${method} ${path} → ${res.statusCode}: ${data}`), { statusCode: res.statusCode }));
          }
          try { resolve(data ? JSON.parse(data) : ({} as T)); } catch (err) { reject(err as Error); }
        });
      });
      req.on('error', reject);
      req.on('timeout', () => req.destroy(new Error(`Efí ${method} ${path} → timeout`)));
      if (payload) req.write(payload);
      req.end();
    });
  }

  private async obterTokenPix(credentials: PaymentProviderCredentials): Promise<string> {
    const auth = Buffer.from(`${credentials.publicKey}:${credentials.secretKey}`).toString('base64');
    const res = await this.httpsComCertificado<{ access_token: string }>(
      this.hostPix(credentials), 'POST', '/oauth/token', { grant_type: 'client_credentials' },
      { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' }, credentials.certificado!,
    );
    return res.access_token;
  }

  private async requestPix<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const clientId = credentials.publicKey?.trim();
    const clientSecret = credentials.secretKey?.trim();
    const certificado = credentials.certificado?.trim();
    const chave = credentials.chavePix?.trim();
    if (!clientId || !clientSecret || !certificado || !chave) {
      exigirCredencialOuDryRun(this.logger, 'Efí', `${method} ${path} (client_id/client_secret/certificado/chave Pix)`);
      return { txid: `dry_${Date.now()}`, status: 'ATIVA', pixCopiaECola: `00020126360014br.gov.bcb.pix0114dry_${Date.now()}`, loc: { location: 'dry-run' }, dryRun: true } as unknown as T;
    }
    // RN-047 — 4xx = recusa definitiva (nada cobrado); 5xx/timeout/rede = incerto.
    try {
      const token = await this.obterTokenPix(credentials);
      return await this.httpsComCertificado<T>(this.hostPix(credentials), method, path, body, { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, certificado);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      throw erroDoStatus('Efí', method, path, status ?? 503, (err as Error).message);
    }
  }

  private async obterTokenCobrancas(credentials: PaymentProviderCredentials): Promise<string> {
    const auth = Buffer.from(`${credentials.publicKey}:${credentials.secretKey}`).toString('base64');
    const res = await fetchGateway('Efí', `${this.baseCobrancas(credentials)}/v1/authorize`, {
      method: 'POST', headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
    });
    if (!res.ok) throw await erroDaResposta('Efí', 'POST', '/v1/authorize', res);
    const json: any = await res.json();
    return json.data?.access_token ?? json.access_token;
  }

  private async requestCobrancas<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    const clientId = credentials.publicKey?.trim();
    const clientSecret = credentials.secretKey?.trim();
    if (!clientId || !clientSecret) {
      exigirCredencialOuDryRun(this.logger, 'Efí', `${method} ${path} (client_id/client_secret)`);
      return { data: { charge_id: `dry_${Date.now()}`, status: 'waiting', barcode: '00000.00000 00000.000000 00000.000000 0 00000000000000', link: 'https://efipay.com.br/dry-run' } } as unknown as T;
    }
    const token = await this.obterTokenCobrancas(credentials);
    const res = await fetchGateway('Efí', `${this.baseCobrancas(credentials)}${path}`, {
      method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) throw await erroDaResposta('Efí', method, path, res);
    return res.json() as Promise<T>;
  }

  // txid do Pix: só alfanumérico, 26 a 35 caracteres (spec Bacen) — nosso
  // externalReference é um UUID interno, então só remove os hífens (32
  // caracteres, dentro da faixa válida).
  private paraTxid(externalReference: string): string {
    return externalReference.replace(/-/g, '');
  }

  async createPix(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult> {
    const txid = this.paraTxid(params.externalReference);
    const documento = params.customerDocument?.replace(/\D/g, '');
    const cob = await this.requestPix<any>(credentials, 'PUT', `/v2/cob/${txid}`, {
      // CAP-14 — validade em segundos (padrão 60 min).
      calendario: { expiracao: Math.max(60, Math.round((params.expiraEmMinutos ?? 60) * 60)) },
      ...(documento ? { devedor: documento.length > 11 ? { cnpj: documento, nome: params.customerName } : { cpf: documento, nome: params.customerName } } : {}),
      valor: { original: params.value.toFixed(2) },
      chave: credentials.chavePix,
      solicitacaoPagador: params.description ?? 'Corrida TechDriver',
    });
    const location = cob.loc?.location && cob.loc.location !== 'dry-run'
      ? (cob.loc.location.startsWith('http') ? cob.loc.location : `https://${cob.loc.location}`)
      : (cob.dryRun ? 'dry_run_qr_base64' : undefined);
    return { externalId: cob.txid, status: cob.status, pixQrCode: location, pixPayload: cob.pixCopiaECola };
  }

  // GAP-02 — cartão exige tokenização client-side (SDK Efí).
  async createCreditCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Efí: cobrança de cartão requer tokenização client-side (SDK Efí) — GAP-02.');
  }

  async createDebitCard(): Promise<ChargeResult> {
    throw new GatewayConfiguracaoError('Efí: cobrança de cartão requer tokenização client-side (SDK Efí) — GAP-02.');
  }

  // API de Cobranças (v1) — produto separado da API Pix, sem mTLS. O endpoint
  // "one-step" exige endereço e telefone do pagador que este sistema não
  // coleta em CreateChargeParams — preenchidos com placeholder genérico só
  // pra satisfazer o schema obrigatório, mesmo espírito do e-mail placeholder
  // já usado em outros adapters quando falta um dado real.
  async createBoleto(credentials: PaymentProviderCredentials, params: CreateChargeParams): Promise<ChargeResult> {
    const documento = params.customerDocument?.replace(/\D/g, '') ?? '';
    const result = await this.requestCobrancas<any>(credentials, 'POST', '/v1/charge/one-step', {
      items: [{ name: params.description ?? 'Corrida TechDriver', value: Math.round(params.value * 100), amount: 1 }],
      payment: {
        banking_billet: {
          customer: {
            name: params.customerName,
            cpf: documento,
            email: params.customerEmail || 'sem-email@techdriver.local',
            phone_number: '11999999999',
            address: { street: 'Não informado', number: 'S/N', neighborhood: 'Centro', zipcode: '01000000', city: 'São Paulo', complement: '', state: 'SP' },
          },
          expire_at: params.dueDate,
        },
      },
    });
    const data = result.data ?? result;
    return {
      externalId: String(data.charge_id),
      status: data.status,
      boletoUrl: data.link ?? data.billet_link ?? undefined,
      boletoLinhaDigitavel: data.barcode ?? undefined,
    };
  }

  // Pix Automático (recorrência) é um contrato à parte, com fluxo de adesão
  // próprio — não modelado neste sistema. Sem nenhum chamador real hoje
  // (assinatura de motorista fica pra uma fase futura), honesto recusar em
  // vez de inventar um endpoint não confirmado.
  async createSubscription(): Promise<ChargeResult> {
    throw new Error('Efí: assinatura recorrente (Pix Automático) exige um fluxo de adesão contratual separado, não modelado neste sistema ainda.');
  }

  private static readonly SITUACAO: Record<string, SituacaoGateway> = {
    ATIVA: 'PENDENTE', CONCLUIDA: 'APROVADO',
    REMOVIDA_PELO_USUARIO_RECEBEDOR: 'CANCELADO', REMOVIDA_PELO_PSP: 'CANCELADO',
  };

  // CAP-12 — o webhook Efí não é assinado: a confirmação vem desta consulta
  // (cobrança CONCLUIDA com pix recebido).
  async getStatus(credentials: PaymentProviderCredentials, externalId: string): Promise<StatusGateway> {
    const cob = await this.requestPix<any>(credentials, 'GET', `/v2/cob/${externalId}`);
    let situacao = EfiAdapter.SITUACAO[cob.status];
    if (situacao === 'APROVADO' && !(cob.pix?.length > 0)) situacao = 'PENDENTE';
    return { status: cob.status, value: Number(cob.valor?.original ?? 0), situacao };
  }

  // Estorno de Pix exige o endToEndId da transação paga (não o txid) — busca
  // a cobrança primeiro pra resolver esse identificador, só disponível depois
  // que o pagamento foi de fato recebido. GAP-02: só devolução total.
  async refund(credentials: PaymentProviderCredentials, externalId: string, opcoes?: EstornoOpcoes) {
    const cob = await this.requestPix<any>(credentials, 'GET', `/v2/cob/${externalId}`);
    const e2eId = cob.pix?.[0]?.endToEndId;
    if (!e2eId) throw new GatewayConfiguracaoError('Efí: cobrança ainda sem pagamento confirmado (sem endToEndId) — não é possível estornar.');
    const valor = cob.pix[0].valor ?? cob.valor?.original;
    if (opcoes?.valor != null && Math.abs(Number(opcoes.valor) - Number(valor)) > 0.009) {
      throw new CapacidadeAusenteError(this.code, 'estornoParcial');
    }
    const refundId = randomUUID().replace(/-/g, '').slice(0, 26);
    const devolucao = await this.requestPix<any>(credentials, 'PUT', `/v2/pix/${e2eId}/devolucao/${refundId}`, { valor: String(valor) });
    return { status: devolucao.status ?? 'EM_PROCESSAMENTO' };
  }

  async cancel(credentials: PaymentProviderCredentials, externalId: string) {
    await this.requestPix(credentials, 'PATCH', `/v2/cob/${externalId}`, { status: 'REMOVIDA_PELO_USUARIO_RECEBEDOR' });
    return { status: 'REMOVIDA_PELO_USUARIO_RECEBEDOR' };
  }

  // ─── Repasse / saque — Pix-envio (PUT /v3/gn/pix/:idEnvio) ──────────────
  // Só destino CHAVE PIX: envio para conta bancária na Efí exige o ISPB do
  // banco, que o cadastro do motorista não coleta. Sem dry-run: exige
  // client_id/secret/certificado e a chave Pix pagadora da conta.
  // Status Efí: REALIZADO = concluída; NAO_REALIZADO = falhou; EM_PROCESSAMENTO = pendente.
  private static readonly STATUS_ENVIO: Record<string, TransferStatus> = {
    REALIZADO: 'CONCLUIDA', NAO_REALIZADO: 'FALHOU', EM_PROCESSAMENTO: 'PENDENTE',
  };

  podeTransferir(credentials: PaymentProviderCredentials, destino: DestinoTransferencia): boolean {
    return destino.tipo === 'PIX'
      && !!(credentials.publicKey?.trim() && credentials.secretKey?.trim() && credentials.certificado?.trim() && credentials.chavePix?.trim());
  }

  private async requestEnvio<T>(credentials: PaymentProviderCredentials, method: string, path: string, body?: unknown): Promise<T> {
    if (!credentials.publicKey?.trim() || !credentials.secretKey?.trim() || !credentials.certificado?.trim() || !credentials.chavePix?.trim()) {
      throw new TransferenciaRecusadaError('Gateway Efí sem credenciais completas (client_id, client_secret, certificado e chave Pix) — transferência não executada.');
    }
    try {
      const token = await this.obterTokenPix(credentials);
      return await this.httpsComCertificado<T>(this.hostPix(credentials), method, path, body, { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, credentials.certificado);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode ?? 0;
      if (status >= 400 && status < 500) throw new TransferenciaRecusadaError(`Efí recusou a transferência: ${(err as Error).message.slice(0, 300)}`);
      throw err;
    }
  }

  private paraResultadoEnvio(e: any, idEnvio: string): TransferResult {
    const gatewayStatus = String(e?.status ?? 'EM_PROCESSAMENTO');
    return {
      externalId: String(e?.idEnvio ?? idEnvio),
      status: EfiAdapter.STATUS_ENVIO[gatewayStatus] ?? 'PENDENTE',
      gatewayStatus,
      motivoFalha: gatewayStatus === 'NAO_REALIZADO' ? (e?.motivo ?? e?.gnExtras?.motivo ?? 'Pix não realizado pelo banco') : null,
      comprovanteUrl: null,
    };
  }

  async transfer(credentials: PaymentProviderCredentials, params: TransferParams): Promise<TransferResult> {
    if (params.destino.tipo !== 'PIX') throw new TransferenciaRecusadaError('Efí: repasse automático só por chave Pix (envio para conta bancária exige o ISPB do banco).');
    // idEnvio: alfanumérico até 35 — o id do saque sem hífens (32), estável
    // para o mesmo saque (reenvio com o mesmo id é recusado pela Efí, nunca duplica).
    const idEnvio = params.externalReference.replace(/-/g, '');
    const e = await this.requestEnvio<any>(credentials, 'PUT', `/v3/gn/pix/${idEnvio}`, {
      valor: params.value.toFixed(2),
      pagador: { chave: credentials.chavePix, infoPagador: params.description.slice(0, 140) },
      favorecido: { chave: params.destino.chave },
    });
    return this.paraResultadoEnvio(e, idEnvio);
  }

  async getTransfer(credentials: PaymentProviderCredentials, externalId: string): Promise<TransferResult> {
    const e = await this.requestEnvio<any>(credentials, 'GET', `/v2/gn/pix/enviados/id-envio/${encodeURIComponent(externalId)}`);
    return this.paraResultadoEnvio(e, externalId);
  }

  // Webhook de Pix enviado: { pix: [{ status, gnExtras: { idEnvio }, ... }] }.
  processTransferWebhook(payload: any): TransferWebhookResult | null {
    const item = (payload?.pix ?? []).find((p: any) => p?.gnExtras?.idEnvio);
    if (!item) return null;
    return { ...this.paraResultadoEnvio(item, item.gnExtras.idEnvio), externalReference: null };
  }

  // Efí não assina o payload — a segurança é um hmac fixo anexado como query
  // string na URL de webhook no momento do cadastro (`?hmac=xyz`), comparado
  // direto contra o valor salvo (webhookSecret), igual ao modelo já usado
  // pela Asaas (token direto, sem HMAC sobre o corpo).
  validateWebhook(credentials: PaymentProviderCredentials, signature: string | undefined): boolean {
    return constantTimeEqual(signature, credentials.webhookSecret);
  }

  // Webhook da API Pix só notifica recebimento confirmado (não existe evento
  // de falha/pendência pro lado do recebedor) — payload documentado como
  // `{ pix: [{ txid, valor, endToEndId, ... }] }`, possivelmente com mais de
  // um pix por chamada; tratamos só o primeiro.
  processWebhook(payload: any): WebhookResult | null {
    const pix = payload?.pix?.[0];
    if (!pix?.txid) return null;
    return { externalId: pix.txid, status: 'APROVADO', eventId: pix.endToEndId ? String(pix.endToEndId) : undefined };
  }
}
