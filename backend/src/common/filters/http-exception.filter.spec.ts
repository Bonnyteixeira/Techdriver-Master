import { ArgumentsHost, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter';
import * as sentry from '../observability/sentry';

jest.mock('../observability/sentry', () => ({ captureException: jest.fn() }));

function makeHost(): { host: ArgumentsHost; response: any; request: any } {
  const response: any = { status: jest.fn().mockReturnThis(), json: jest.fn() };
  const request: any = { method: 'GET', url: '/qualquer' };
  const host: any = { switchToHttp: () => ({ getResponse: () => response, getRequest: () => request }) };
  return { host, response, request };
}

// P9 (hardening): antes era @Catch(HttpException) — uma exceção verdadeiramente
// inesperada (erro de driver do banco, bug não tratado) nunca passava por
// aqui, então nunca era reportada a lugar nenhum. Agora @Catch() pega tudo, e
// só erros 5xx (ou não-HTTP) vão para o Sentry — 4xx esperados não poluem o
// monitoramento de erros reais.
describe('HttpExceptionFilter (P9 — observabilidade)', () => {
  let filter: HttpExceptionFilter;

  beforeEach(() => {
    filter = new HttpExceptionFilter();
    jest.clearAllMocks();
  });

  it('trata uma HttpException 4xx normalmente e NÃO reporta ao Sentry', () => {
    const { host, response } = makeHost();
    filter.catch(new NotFoundException('não encontrado'), host);

    expect(response.status).toHaveBeenCalledWith(404);
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  // 2026-09-25: corpo acima do limite do body-parser virava 500 (e ia pro Sentry).
  it('erro do body-parser "entity.too.large" → 413 PAYLOAD_TOO_LARGE, sem Sentry', () => {
    const { host, response } = makeHost();
    const erro = Object.assign(new Error('request entity too large'), { type: 'entity.too.large', status: 413 });
    filter.catch(erro, host);
    expect(response.status).toHaveBeenCalledWith(413);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'PAYLOAD_TOO_LARGE' }));
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('só erros "entity.*" do body-parser repassam o status 4xx; outros tipos seguem 500', () => {
    const { host, response } = makeHost();
    filter.catch(Object.assign(new Error('unsupported charset'), { type: 'charset.unsupported', status: 415 }), host);
    expect(response.status).toHaveBeenCalledWith(500); // não é 'entity.*' → não é tratado como erro de corpo
    const { host: h2, response: r2 } = makeHost();
    filter.catch(Object.assign(new Error('x'), { type: 'entity.verify.failed', status: 403 }), h2);
    expect(r2.status).toHaveBeenCalledWith(403);
  });

  it('reporta ao Sentry uma HttpException 5xx', () => {
    const { host } = makeHost();
    const erro500: any = new BadRequestException('x');
    jest.spyOn(erro500, 'getStatus').mockReturnValue(500);
    filter.catch(erro500, host);

    expect(sentry.captureException).toHaveBeenCalledWith(erro500);
  });

  it('inclui o campo "code" quando a exceção o define (ex.: OFFER_EXPIRED), e omite quando ausente', () => {
    const { host, response } = makeHost();
    filter.catch(new ConflictException({ code: 'OFFER_EXPIRED', message: 'Esta oferta de corrida expirou.' }), host);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, code: 'OFFER_EXPIRED', message: 'Esta oferta de corrida expirou.',
    }));

    jest.clearAllMocks();
    const { host: host2, response: response2 } = makeHost();
    filter.catch(new NotFoundException('não encontrado'), host2);
    expect(response2.json).toHaveBeenCalledWith(expect.not.objectContaining({ code: expect.anything() }));
  });

  // RN-036 — detalhes estruturados (pendências de prontidão) chegam ao app.
  it('inclui "details" (objeto) quando a exceção o define, e omite quando ausente', () => {
    const { host, response } = makeHost();
    filter.catch(new ConflictException({ code: 'TENANT_NOT_PRODUCTION_READY', message: 'x', details: { pendencias: ['tarifa'] } }), host);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ code: 'TENANT_NOT_PRODUCTION_READY', details: { pendencias: ['tarifa'] } }));

    jest.clearAllMocks();
    const { host: host2, response: response2 } = makeHost();
    filter.catch(new ConflictException({ code: 'X', message: 'y', details: ['lista não vale'] }), host2);
    expect(response2.json).toHaveBeenCalledWith(expect.not.objectContaining({ details: expect.anything() }));
  });

  // Portão G8 (e2e Etapa 1): `canal` do 503 de OTP era descartado aqui e o app
  // nunca sabia por qual canal o envio falhou.
  it('repassa campos extras do corpo da exceção (canal, documentos, corridaId), mas o envelope sempre vence', () => {
    const { host, response } = makeHost();
    filter.catch(new ServiceUnavailableException({
      code: 'OTP_CHANNEL_NOT_CONFIGURED', canal: 'WHATSAPP', message: 'indisponível',
      statusCode: 200, success: true, path: '/forjado', requestId: 'forjado', timestamp: 'forjado',
    }), host);
    const corpo = response.json.mock.calls[0][0];
    expect(corpo).toEqual(expect.objectContaining({ code: 'OTP_CHANNEL_NOT_CONFIGURED', canal: 'WHATSAPP', message: 'indisponível', statusCode: 503, success: false, path: '/qualquer' }));
    expect(corpo.requestId).not.toBe('forjado');
    expect(corpo.timestamp).not.toBe('forjado');
    expect(corpo).not.toHaveProperty('error');
  });

  it('exceção com mensagem string não ganha campos extras', () => {
    const { host, response } = makeHost();
    filter.catch(new NotFoundException('não encontrado'), host);
    expect(Object.keys(response.json.mock.calls[0][0]).sort()).toEqual(['errors', 'message', 'path', 'requestId', 'statusCode', 'success', 'timestamp']);
  });

  it('captura e reporta uma exceção não-HTTP (erro inesperado) como 500, em vez de deixar escapar sem tratamento', () => {
    const { host, response } = makeHost();
    const erroInesperado = new Error('falha de driver do banco');

    filter.catch(erroInesperado, host);

    expect(response.status).toHaveBeenCalledWith(500);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, statusCode: 500 }));
    expect(sentry.captureException).toHaveBeenCalledWith(erroInesperado);
  });

  // META AUDITORIA FINAL ENTERPRISE GOLD (achado real: 275/1000 corridas
  // simultâneas devolviam 500 cru por esgotamento do pool de conexões —
  // mesma classe de causa raiz do achado A-3, num caminho de código que o
  // limitador de argon2 nunca cobria). Esgotamento de pool é sobrecarga
  // transitória, não bug — nunca deve chegar ao cliente como 500.
  it.each([
    'timeout exceeded when trying to connect',
    'Connection terminated due to connection timeout',
    'remaining connection slots are reserved for non-replication superuser connections',
    'sorry, too many clients already',
  ])('mapeia esgotamento de pool ("%s") para 503, não 500, e ainda reporta ao Sentry', (msg) => {
    const { host, response } = makeHost();
    const erro = new Error(msg);

    filter.catch(erro, host);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false, statusCode: 503, code: 'SERVICE_OVERLOADED',
    }));
    expect(sentry.captureException).toHaveBeenCalledWith(erro); // ainda observável — só não é 500 pro cliente
  });

  it('NÃO confunde uma exceção genérica qualquer com esgotamento de pool — continua 500', () => {
    const { host, response } = makeHost();
    filter.catch(new Error('bug real e inesperado, nada a ver com pool'), host);

    expect(response.status).toHaveBeenCalledWith(500);
  });
});
