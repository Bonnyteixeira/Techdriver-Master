import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class FcmService implements OnModuleInit {
  private readonly logger = new Logger(FcmService.name);
  private messaging: any;
  private readonly dryRun: boolean;

  constructor(private readonly config: ConfigService) {
    const projectId = this.config.get<string>('FCM_PROJECT_ID', '');
    this.dryRun = !projectId;
    if (this.dryRun) {
      this.logger.warn('FCM_PROJECT_ID não configurado — push notifications em modo dry-run');
    }
  }

  async onModuleInit() {
    if (this.dryRun) return;
    try {
      const admin = await import('firebase-admin');
      if (!admin.default.apps.length) {
        admin.default.initializeApp({
          credential: admin.default.credential.cert({
            projectId: this.config.get('FCM_PROJECT_ID'),
            clientEmail: this.config.get('FCM_CLIENT_EMAIL'),
            privateKey: this.config.get<string>('FCM_PRIVATE_KEY', '').replace(/\\n/g, '\n'),
          }),
        });
      }
      this.messaging = admin.default.messaging();
      this.logger.log('Firebase Admin inicializado com sucesso');
    } catch (err) {
      this.logger.error('Falha ao inicializar Firebase Admin:', err.message);
    }
  }

  async sendToToken(token: string, title: string, body: string, data?: Record<string, string>): Promise<void> {
    if (this.dryRun || !this.messaging) {
      this.logger.log(`[DRY-RUN] FCM → ${token.substring(0, 12)}... | ${title}: ${body}`);
      return;
    }
    try {
      await this.messaging.send({ token, notification: { title, body }, data: data || {} });
    } catch (err) {
      this.logger.error(`FCM send error for token ${token.substring(0, 12)}: ${err.message}`);
    }
  }

  async sendToMultiple(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<void> {
    if (!tokens.length) return;
    if (this.dryRun || !this.messaging) {
      this.logger.log(`[DRY-RUN] FCM multicast → ${tokens.length} tokens | ${title}`);
      return;
    }
    try {
      const response = await this.messaging.sendEachForMulticast({ tokens, notification: { title, body }, data: data || {} });
      if (response.failureCount > 0) {
        this.logger.warn(`FCM multicast: ${response.failureCount}/${tokens.length} tokens falharam`);
      }
    } catch (err) {
      this.logger.error(`FCM multicast error: ${err.message}`);
    }
  }
}
