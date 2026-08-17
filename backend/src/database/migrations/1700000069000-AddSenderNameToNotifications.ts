import { MigrationInterface, QueryRunner } from 'typeorm';

// Reconstrução da Central de Notificações do app motorista: a tela de detalhe
// precisa mostrar "Remetente" (TechDriver Matriz / TechDriver <franquia> /
// Sistema TechDriver) sem a tela ter que adivinhar a origem. Nullable — linhas
// antigas e notificações de sistema (ride/pagamento/documento) ficam sem
// valor gravado e caem no fallback 'Sistema TechDriver' aplicado em
// NotificationsService; só o dispatch de campanha (notification-campaigns)
// grava um valor real, resolvido a partir do tenant do disparo.
export class AddSenderNameToNotifications1700000069000 implements MigrationInterface {
  name = 'AddSenderNameToNotifications1700000069000';

  async up(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE notifications
        ADD COLUMN IF NOT EXISTS sender_name VARCHAR(120);
    `);
  }

  async down(qr: QueryRunner): Promise<void> {
    await qr.query(`
      ALTER TABLE notifications
        DROP COLUMN IF EXISTS sender_name;
    `);
  }
}
