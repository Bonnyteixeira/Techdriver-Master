import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import {
  templateMotoristaAprovado,
  templateCorridaFinalizada,
  templateSaqueSolicitado,
  templateResetSenha,
  templateCredenciaisFuncionario,
} from './email.templates';

@Injectable()
export class EmailService {
  private readonly resend: Resend | null;
  private readonly from: string;
  private readonly logger = new Logger(EmailService.name);

  constructor(cfg: ConfigService) {
    const apiKey = cfg.get<string>('RESEND_API_KEY');
    this.from    = cfg.get<string>('EMAIL_FROM', 'TechDriver <noreply@techdriver.com.br>');

    if (!apiKey || apiKey === 'disabled') {
      this.resend = null;
      this.logger.warn('RESEND_API_KEY não configurada — envio de e-mails desativado');
    } else {
      this.resend = new Resend(apiKey);
    }
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    if (!this.resend) {
      this.logger.debug(`[DEV] E-mail não enviado para ${to} — "${subject}"`);
      return;
    }
    try {
      const { error } = await this.resend.emails.send({
        from: this.from,
        to,
        subject,
        html,
      });
      if (error) this.logger.error(`Falha ao enviar e-mail para ${to}: ${JSON.stringify(error)}`);
      else        this.logger.log(`E-mail enviado: "${subject}" → ${to}`);
    } catch (err) {
      this.logger.error(`Exceção ao enviar e-mail: ${err}`);
    }
  }

  async motoristaAprovado(to: string, nome: string): Promise<void> {
    await this.send(
      to,
      'Parabéns! Seu cadastro foi aprovado — TechDriver',
      templateMotoristaAprovado(nome),
    );
  }

  async corridaFinalizada(
    to: string,
    nome: string,
    valor: number,
    origem = 'Não informado',
    destino = 'Não informado',
    data = new Date(),
  ): Promise<void> {
    await this.send(
      to,
      `Corrida concluída — R$ ${valor.toFixed(2)} | TechDriver`,
      templateCorridaFinalizada(nome, valor, origem, destino, data),
    );
  }

  async saqueSolicitado(to: string, nome: string, valor: number, protocolo: string): Promise<void> {
    await this.send(
      to,
      `Solicitação de saque R$ ${valor.toFixed(2)} recebida — TechDriver`,
      templateSaqueSolicitado(nome, valor, protocolo),
    );
  }

  async resetSenha(to: string, nome: string, resetUrl: string): Promise<void> {
    await this.send(
      to,
      'Redefinição de senha — TechDriver',
      templateResetSenha(nome, resetUrl),
    );
  }

  async credenciaisFuncionario(to: string, nome: string, login: string, senha: string, loginUrl: string): Promise<void> {
    await this.send(
      to,
      'Bem-vindo à Plataforma TechDriver — suas credenciais de acesso',
      templateCredenciaisFuncionario(nome, login, senha, loginUrl),
    );
  }
}
