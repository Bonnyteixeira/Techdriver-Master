import { FcmService } from './fcm.service';

// O app é um só (projeto Firebase do google-services.json) — o token de um
// aparelho só é entregue pela chave desse projeto. Franquia sem chave própria
// tem que enviar pelo projeto da Matriz; antes caía em dry-run e o push de
// franqueado nunca chegava ao celular.

const sendEachForMulticast = jest.fn();
const send = jest.fn();

jest.mock('firebase-admin/app', () => ({
  initializeApp: jest.fn((_opts: unknown, name: string) => ({ name })),
  getApps: jest.fn(() => []),
  deleteApp: jest.fn(),
  cert: jest.fn((c: unknown) => c),
}));
jest.mock('firebase-admin/messaging', () => ({
  getMessaging: jest.fn((app: { name: string }) => ({ app: app.name, sendEachForMulticast, send })),
}));

const CHAVE = { FCM_PROJECT_ID: 'plataforma-techdriver', FCM_CLIENT_EMAIL: 'sa@x.iam', FCM_PRIVATE_KEY: 'k' };

function criar(settingsPorEscopo: Record<string, Record<string, string>>) {
  const settingsService = { findOwn: jest.fn(async (t: string | null) => settingsPorEscopo[t ?? 'GLOBAL'] ?? {}) };
  const config = { get: jest.fn((_k: string, def?: string) => def) };
  return new FcmService(config as any, settingsService as any);
}

describe('FcmService — escopo de envio', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    sendEachForMulticast.mockResolvedValue({ successCount: 1, failureCount: 0 });
  });

  it('franquia sem chave própria envia pelo projeto da Matriz', async () => {
    const fcm = criar({ GLOBAL: CHAVE });
    const r = await fcm.sendToMultiple('tenant-A', ['tk'], 'T', 'B');
    expect(r).toEqual({ successCount: 1, failureCount: 0 });
    expect(sendEachForMulticast).toHaveBeenCalledTimes(1);
    expect((await import('firebase-admin/messaging')).getMessaging).toHaveBeenCalledWith({ name: 'fcm-__global__' });
  });

  it('franquia com chave própria (White Label) usa o próprio projeto', async () => {
    const fcm = criar({ GLOBAL: CHAVE, 'tenant-A': { ...CHAVE, FCM_PROJECT_ID: 'app-wl' } });
    await fcm.sendToToken('tenant-A', 'tk', 'T', 'B');
    expect(send).toHaveBeenCalledTimes(1);
    expect((await import('firebase-admin/messaging')).getMessaging).toHaveBeenCalledWith({ name: 'fcm-tenant-A' });
    expect((await import('firebase-admin/messaging')).getMessaging).not.toHaveBeenCalledWith({ name: 'fcm-__global__' });
  });

  it('sem chave em lugar nenhum fica em dry-run e conta todos como falha', async () => {
    const fcm = criar({});
    const r = await fcm.sendToMultiple('tenant-A', ['a', 'b'], 'T', 'B');
    expect(r).toEqual({ successCount: 0, failureCount: 2 });
    expect(sendEachForMulticast).not.toHaveBeenCalled();
  });

  it('isConfigured da franquia continua refletindo só a configuração própria', async () => {
    const fcm = criar({ GLOBAL: CHAVE });
    expect(await fcm.isConfigured('tenant-A')).toBe(false);
    expect(await fcm.isConfigured(null)).toBe(true);
  });
});
