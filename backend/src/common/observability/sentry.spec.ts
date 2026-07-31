import * as Sentry from '@sentry/node';
import { initSentry, isSentryEnabled, captureException } from './sentry';

jest.mock('@sentry/node', () => ({ init: jest.fn(), captureException: jest.fn() }));

describe('Sentry bootstrap (P9 — observabilidade)', () => {
  const originalDsn = process.env.SENTRY_DSN;

  afterEach(() => {
    process.env.SENTRY_DSN = originalDsn;
    jest.clearAllMocks();
  });

  it('não inicializa o Sentry quando SENTRY_DSN não está configurada', () => {
    delete process.env.SENTRY_DSN;
    initSentry();
    expect(Sentry.init).not.toHaveBeenCalled();
    expect(isSentryEnabled()).toBe(false);
  });

  it('inicializa o Sentry de verdade quando SENTRY_DSN está configurada', () => {
    process.env.SENTRY_DSN = 'https://exemplo@sentry.io/123';
    initSentry();
    expect(Sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: 'https://exemplo@sentry.io/123' }));
    expect(isSentryEnabled()).toBe(true);
  });

  it('captureException nunca lança, mesmo se o Sentry falhar internamente', () => {
    (Sentry.captureException as jest.Mock).mockImplementation(() => { throw new Error('falha interna do sentry'); });
    expect(() => captureException(new Error('erro real'))).not.toThrow();
  });
});
