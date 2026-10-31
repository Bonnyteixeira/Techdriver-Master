import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsService } from '../settings/settings.service';

interface FcmInstance {
  messaging: import('firebase-admin/messaging').Messaging | null;
  projectId: string | null;
}

const GLOBAL_SCOPE = '__global__';

@Injectable()
export class FcmService {
  private readonly logger = new Logger(FcmService.name);
  // Uma instância de Firebase Admin por escopo — Matriz (tenantId nulo, ecossistema
  // inteiro, configurada em Plataforma & Integrações) e uma por franquia (configurada
  // por ela mesma em Central de Notificações). São projetos Firebase independentes:
  // uma franquia salvando a própria chave nunca sobrescreve a da Matriz nem a de outra
  // franquia, mesmo rodando no mesmo processo Node.
  private readonly instances = new Map<string, FcmInstance>();
  private readonly pending = new Map<string, Promise<FcmInstance>>();

  constructor(
    private readonly config: ConfigService,
    private readonly settingsService: SettingsService,
  ) {}

  private scopeKey(tenantId: string | null | undefined): string {
    return tenantId || GLOBAL_SCOPE;
  }

  private async loadCredentials(tenantId: string | null | undefined): Promise<{ projectId: string; clientEmail: string; privateKey: string } | null> {
    // findOwn() lê só o escopo exato (nunca mistura com o global) — os 3 campos têm
    // que vir do mesmo lugar, nunca metade da franquia e metade da Matriz. O envio
    // de uma franquia sem chave própria cai inteiro no projeto da Matriz (ver
    // ensureForSend), nunca no de outra franquia.
    const isGlobal = !tenantId;
    const settings = await this.settingsService.findOwn(tenantId ?? null);
    const projectId = settings.FCM_PROJECT_ID || (isGlobal ? this.config.get<string>('FCM_PROJECT_ID', '') : '');
    const clientEmail = settings.FCM_CLIENT_EMAIL || (isGlobal ? this.config.get<string>('FCM_CLIENT_EMAIL', '') : '');
    const privateKey = settings.FCM_PRIVATE_KEY || (isGlobal ? this.config.get<string>('FCM_PRIVATE_KEY', '') : '');
    if (!projectId || !clientEmail || !privateKey) return null;
    return { projectId, clientEmail, privateKey };
  }

  private async initApp(key: string, creds: { projectId: string; clientEmail: string; privateKey: string } | null): Promise<FcmInstance> {
    if (!creds) return { messaging: null, projectId: null };
    try {
      const { initializeApp, getApps, deleteApp, cert } = await import('firebase-admin/app');
      const { getMessaging } = await import('firebase-admin/messaging');

      const name = `fcm-${key}`;
      const existing = getApps().find((a) => a.name === name);
      if (existing) await deleteApp(existing);

      const app = initializeApp(
        { credential: cert({ projectId: creds.projectId, clientEmail: creds.clientEmail, privateKey: creds.privateKey.replace(/\\n/g, '\n') }) },
        name,
      );
      this.logger.log(`Firebase Admin inicializado com sucesso (${key})`);
      return { messaging: getMessaging(app), projectId: creds.projectId };
    } catch (err) {
      this.logger.error(`Falha ao inicializar Firebase Admin (${key}):`, err.message);
      return { messaging: null, projectId: null };
    }
  }

  // Lazy: só inicializa o Firebase Admin de um escopo (Matriz ou franquia) no primeiro
  // uso, não no boot do servidor — evita inicializar N franquias que talvez nunca
  // configurem push. Deduplica inicializações concorrentes do mesmo escopo.
  private async ensure(tenantId: string | null | undefined): Promise<FcmInstance> {
    const key = this.scopeKey(tenantId);
    const cached = this.instances.get(key);
    if (cached) return cached;

    const inFlight = this.pending.get(key);
    if (inFlight) return inFlight;

    const promise = (async () => {
      const creds = await this.loadCredentials(tenantId);
      const instance = await this.initApp(key, creds);
      this.instances.set(key, instance);
      this.pending.delete(key);
      return instance;
    })();
    this.pending.set(key, promise);
    return promise;
  }

  // Instância usada para ENVIAR. Os aparelhos registram o token no projeto
  // Firebase do app (google-services.json) — um token só é entregue pela chave
  // desse mesmo projeto. Franquia com projeto próprio (White Label com app
  // próprio) envia pelo dela; franquia sem chave própria envia pelo projeto da
  // Matriz, que é o do app TechDriver. Antes ficava em dry-run e nenhum push de
  // franqueado chegava ao celular. isConfigured()/getProjectId() continuam
  // refletindo só a configuração própria do escopo.
  private async ensureForSend(tenantId: string | null | undefined): Promise<FcmInstance & { scope: string }> {
    const own = await this.ensure(tenantId);
    if (own.messaging || !tenantId) return { ...own, scope: this.scopeKey(tenantId) };
    return { ...(await this.ensure(null)), scope: `${this.scopeKey(tenantId)}→${GLOBAL_SCOPE}` };
  }

  // Chamado por POST /notifications/fcm-config — grava as credenciais como settings
  // (globais se tenantId nulo/ausente — só MASTER_ADMIN/SUPER_ADMIN, ver
  // SettingsService.upsertMany; do próprio tenant caso contrário) e reinicializa
  // só a instância desse escopo em runtime, sem afetar as demais nem exigir restart.
  async configureAndPersist(
    tenantId: string | null | undefined,
    projectId: string,
    clientEmail: string,
    privateKey: string,
    userId: string | undefined,
    role: string | undefined,
  ): Promise<boolean> {
    await this.settingsService.upsertMany(
      tenantId ?? null,
      { FCM_PROJECT_ID: projectId, FCM_CLIENT_EMAIL: clientEmail, FCM_PRIVATE_KEY: privateKey },
      userId,
      role,
    );
    const instance = await this.initApp(this.scopeKey(tenantId), { projectId, clientEmail, privateKey });
    this.instances.set(this.scopeKey(tenantId), instance);
    return instance.messaging !== null;
  }

  // Sem android.notification.channelId/priority e apns.payload.aps.sound, o FCM
  // entrega a notificação com prioridade/canal padrão do sistema — no Android isso
  // vira uma notificação silenciosa na gaveta (achado real: cliente reportou que a
  // notificação "chegava no app" mas não aparecia na tela com o celular bloqueado/no
  // bolso). channelId 'default' tem que bater com o canal criado no app
  // (ensureAndroidChannels em usePushNotifications.ts, importance MAX + som).
  //
  // `channelId`/`sound` permitem sobrepor o canal padrão — usado pra Nova
  // Corrida (BR-SOUND-003): cada som escolhível vira um canal Android próprio
  // (`ride_<soundId>`, Android trava o som de um canal depois de criado, não
  // dá pra só trocar o campo) e o nome do som (sem extensão) tem que bater
  // com o recurso nativo em android/app/src/main/res/raw/<sound>.wav. No iOS,
  // aps.sound usa o nome do arquivo COM extensão (som empacotado via
  // `sounds` do plugin expo-notifications, ver app.config.js).
  private androidAndApnsOverrides(channelId = 'default', sound = 'default'): { android: import('firebase-admin/messaging').AndroidConfig; apns: import('firebase-admin/messaging').ApnsConfig } {
    return {
      android: {
        priority: 'high',
        notification: { channelId, priority: 'max', sound, defaultVibrateTimings: sound === 'default' },
      },
      apns: {
        headers: { 'apns-priority': '10' },
        payload: { aps: { sound: sound === 'default' ? 'default' : `${sound}.wav`, 'content-available': 1 } },
      },
    };
  }

  async sendToToken(
    tenantId: string | null | undefined,
    token: string,
    title: string,
    body: string,
    data?: Record<string, string>,
    imageUrl?: string,
    overrides?: { channelId?: string; sound?: string },
  ): Promise<void> {
    const instance = await this.ensureForSend(tenantId);
    if (!instance.messaging) {
      this.logger.log(`[DRY-RUN] FCM(${instance.scope}) → ${token.substring(0, 12)}... | ${title}: ${body}`);
      return;
    }
    try {
      await instance.messaging.send({
        token,
        notification: { title, body, ...(imageUrl ? { imageUrl } : {}) },
        data: data ?? {},
        ...this.androidAndApnsOverrides(overrides?.channelId, overrides?.sound),
      });
    } catch (err) {
      this.logger.error(`FCM send error for token ${token.substring(0, 12)}: ${err.message}`);
    }
  }

  // Retorna contagens reais de sucesso/falha — usado por Central de Notificações
  // (backend/src/notification-campaigns) para gravar métricas de entrega
  // verdadeiras em vez de simuladas. Em dry-run (sem Firebase configurado) ou sem
  // nenhum token, todos os destinatários contam como falha — é a realidade hoje
  // (nenhum dispositivo real registrou token ainda, sem app mobile em produção).
  async sendToMultiple(
    tenantId: string | null | undefined,
    tokens: string[],
    title: string,
    body: string,
    data?: Record<string, string>,
    imageUrl?: string,
    overrides?: { channelId?: string; sound?: string },
  ): Promise<{ successCount: number; failureCount: number }> {
    if (!tokens.length) return { successCount: 0, failureCount: 0 };
    const instance = await this.ensureForSend(tenantId);
    if (!instance.messaging) {
      this.logger.log(`[DRY-RUN] FCM(${instance.scope}) multicast → ${tokens.length} tokens | ${title}`);
      return { successCount: 0, failureCount: tokens.length };
    }
    try {
      const response = await instance.messaging.sendEachForMulticast({
        tokens,
        notification: { title, body, ...(imageUrl ? { imageUrl } : {}) },
        data: data ?? {},
        ...this.androidAndApnsOverrides(overrides?.channelId, overrides?.sound),
      });
      if (response.failureCount > 0) {
        this.logger.warn(`FCM multicast: ${response.failureCount}/${tokens.length} tokens falharam`);
      }
      return { successCount: response.successCount, failureCount: response.failureCount };
    } catch (err) {
      this.logger.error(`FCM multicast error: ${err.message}`);
      return { successCount: 0, failureCount: tokens.length };
    }
  }

  // Usado por GET /notifications/fcm-status — nunca expõe as credenciais, só se o
  // escopo (Matriz ou a franquia do chamador) foi de fato configurado.
  async isConfigured(tenantId: string | null | undefined): Promise<boolean> {
    const instance = await this.ensure(tenantId);
    return instance.messaging !== null;
  }

  async getProjectId(tenantId: string | null | undefined): Promise<string | null> {
    const instance = await this.ensure(tenantId);
    return instance.projectId;
  }
}
