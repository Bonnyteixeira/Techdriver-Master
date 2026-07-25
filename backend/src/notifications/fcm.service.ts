import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SettingsService } from '../settings/settings.service';

@Injectable()
export class FcmService implements OnModuleInit {
  private readonly logger = new Logger(FcmService.name);
  private messaging: import('firebase-admin/messaging').Messaging | null = null;
  private dryRun = true;
  private projectId: string | null = null;

  constructor(
    private readonly config: ConfigService,
    private readonly settingsService: SettingsService,
  ) {}

  // Credenciais salvas via UI (tabela settings, tenant_id NULL — Central de
  // Notificações → Configurações, MASTER_ADMIN/SUPER_ADMIN) têm prioridade sobre o
  // .env, mesmo padrão de GOOGLE_MAPS_API_KEY: a tela substitui a variável de
  // ambiente, não o contrário — permite configurar em produção sem redeploy.
  async onModuleInit() {
    const settings = await this.settingsService.findAll(null);
    const projectId = settings.FCM_PROJECT_ID || this.config.get<string>('FCM_PROJECT_ID', '');
    const clientEmail = settings.FCM_CLIENT_EMAIL || this.config.get<string>('FCM_CLIENT_EMAIL', '');
    const privateKey = settings.FCM_PRIVATE_KEY || this.config.get<string>('FCM_PRIVATE_KEY', '');
    await this.initFirebase(projectId, clientEmail, privateKey);
  }

  private async initFirebase(projectId: string, clientEmail: string, privateKey: string): Promise<boolean> {
    this.dryRun = !projectId || !clientEmail || !privateKey;
    this.messaging = null;
    this.projectId = null;

    if (this.dryRun) {
      this.logger.warn('Credenciais do FCM não configuradas — push notifications em modo dry-run');
      return false;
    }

    try {
      const { initializeApp, getApps, deleteApp, cert } = await import('firebase-admin/app');
      const { getMessaging } = await import('firebase-admin/messaging');

      for (const app of getApps()) await deleteApp(app);
      initializeApp({
        credential: cert({ projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, '\n') }),
      });
      this.messaging = getMessaging();
      this.projectId = projectId;
      this.logger.log('Firebase Admin inicializado com sucesso');
      return true;
    } catch (err) {
      this.dryRun = true;
      this.messaging = null;
      this.projectId = null;
      this.logger.error('Falha ao inicializar Firebase Admin:', err.message);
      return false;
    }
  }

  // Chamado por POST /notifications/fcm-config (tela Configurações) — grava as
  // credenciais como settings globais via SettingsService (que já rejeita quem não é
  // MASTER_ADMIN/SUPER_ADMIN) e reinicializa o Firebase Admin em runtime, sem exigir
  // restart do servidor.
  async configureAndPersist(
    projectId: string,
    clientEmail: string,
    privateKey: string,
    userId: string | undefined,
    role: string | undefined,
  ): Promise<boolean> {
    await this.settingsService.upsertMany(
      null,
      { FCM_PROJECT_ID: projectId, FCM_CLIENT_EMAIL: clientEmail, FCM_PRIVATE_KEY: privateKey },
      userId,
      role,
    );
    return this.initFirebase(projectId, clientEmail, privateKey);
  }

  async sendToToken(token: string, title: string, body: string, data?: Record<string, string>): Promise<void> {
    if (this.dryRun || !this.messaging) {
      this.logger.log(`[DRY-RUN] FCM → ${token.substring(0, 12)}... | ${title}: ${body}`);
      return;
    }
    try {
      await this.messaging.send({ token, notification: { title, body }, data: data ?? {} });
    } catch (err) {
      this.logger.error(`FCM send error for token ${token.substring(0, 12)}: ${err.message}`);
    }
  }

  // Usado por GET /notifications/fcm-status — nunca expõe as credenciais, só se o
  // servidor foi de fato configurado com FCM_PROJECT_ID/CLIENT_EMAIL/PRIVATE_KEY.
  isConfigured(): boolean {
    return !this.dryRun && this.messaging !== null;
  }

  getProjectId(): string | null {
    return this.projectId;
  }

  async sendToMultiple(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<void> {
    if (!tokens.length) return;
    if (this.dryRun || !this.messaging) {
      this.logger.log(`[DRY-RUN] FCM multicast → ${tokens.length} tokens | ${title}`);
      return;
    }
    try {
      const response = await this.messaging.sendEachForMulticast({ tokens, notification: { title, body }, data: data ?? {} });
      if (response.failureCount > 0) {
        this.logger.warn(`FCM multicast: ${response.failureCount}/${tokens.length} tokens falharam`);
      }
    } catch (err) {
      this.logger.error(`FCM multicast error: ${err.message}`);
    }
  }
}
