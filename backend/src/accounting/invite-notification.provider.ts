import { Injectable, Logger } from '@nestjs/common';

// GATE 7.3 (R-4) — arquitetura de notificação de convite pronta, sem integrar
// serviço real agora. `criarConvite` chama `sendInvite`; hoje só registra no log
// (ConsoleInviteProvider). Trocar por SMTP / SendGrid / SES é implementar esta
// interface e registrar o provider no AccountingModule — nada mais muda.
export interface InvitePayload {
  email: string;
  franquiaNome: string | null;
  token: string;
  linkAceite: string;
  expiraEm: Date;
}

export abstract class InviteNotificationProvider {
  abstract sendInvite(payload: InvitePayload): Promise<void>;
}

@Injectable()
export class ConsoleInviteProvider extends InviteNotificationProvider {
  private readonly logger = new Logger('ConviteContábil');

  async sendInvite(p: InvitePayload): Promise<void> {
    // NÃO logar o token em produção real — aqui é o provider de desenvolvimento,
    // que existe justamente para tornar o convite testável sem e-mail.
    this.logger.log(
      `Convite para ${p.email} (franquia: ${p.franquiaNome ?? '—'}) · expira ${p.expiraEm.toISOString()} · link: ${p.linkAceite}`,
    );
  }
}
