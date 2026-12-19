import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Resend } from 'resend';
import { SettingsService } from '../settings/settings.service';
import {
  templateMotoristaAprovado,
  templateCorridaFinalizada,
  templateReciboCorrida,
  ReciboEmail,
  templateSaqueSolicitado,
  templateResetSenha,
  templateCredenciaisFuncionario,
  templateCredenciaisApp,
  templateFranquiaCriada,
  templateTesteConfiguracao,
  templateOtpVerificacao,
} from './email.templates';

@Injectable()
export class EmailService {
  private readonly resend: Resend | null;
  private readonly fallbackFrom: string;
  private readonly logger = new Logger(EmailService.name);

  constructor(cfg: ConfigService, private readonly settingsService: SettingsService) {
    const apiKey = cfg.get<string>('RESEND_API_KEY');
    this.fallbackFrom = cfg.get<string>('EMAIL_FROM', 'TechDriver <noreply@techdriver.com.br>');

    if (!apiKey || apiKey === 'disabled') {
      this.resend = null;
      this.logger.warn('RESEND_API_KEY não configurada — envio de e-mails desativado');
    } else {
      this.resend = new Resend(apiKey);
    }
  }

  // E-mail Corporativo (Plataforma & Integrações) — MASTER_ADMIN/SUPER_ADMIN podem
  // configurar o remetente pela UI (settings globais, tenant_id NULL) em vez de exigir
  // redeploy para trocar EMAIL_FROM; sem configuração, cai no valor do .env.
  private async resolveFrom(): Promise<string> {
    const globalSettings = await this.settingsService.findOwn(null);
    return globalSettings.EMAIL_FROM || this.fallbackFrom;
  }

  private async send(to: string, subject: string, html: string): Promise<void> {
    if (!this.resend) {
      this.logger.debug(`[DEV] E-mail não enviado para ${to} — "${subject}"`);
      return;
    }
    try {
      const from = await this.resolveFrom();
      const { error } = await this.resend.emails.send({
        from,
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

  // P1-08 / RN-069: recibo detalhado ao passageiro (composição montada no servidor).
  async reciboCorrida(to: string, recibo: ReciboEmail): Promise<void> {
    await this.send(
      to,
      `Recibo da sua corrida #${recibo.codigo} — R$ ${recibo.total.toFixed(2)} | TechDriver`,
      templateReciboCorrida(recibo),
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

  // "Meu Perfil" (app passageiro) — BR-PERFIL-004/005: código de confirmação
  // pra troca de telefone (enviado ao e-mail já cadastrado) ou de e-mail
  // (enviado ao e-mail novo, provando posse). Mesmo motor de envio de
  // resetSenha acima, só muda o template.
  async otpVerificacao(to: string, nome: string, codigo: string, motivo: string): Promise<void> {
    await this.send(
      to,
      'Código de confirmação — TechDriver',
      templateOtpVerificacao(nome, codigo, motivo),
    );
  }

  async credenciaisFuncionario(to: string, nome: string, login: string, senha: string, loginUrl: string): Promise<void> {
    await this.send(
      to,
      'Bem-vindo à Plataforma TechDriver — suas credenciais de acesso',
      templateCredenciaisFuncionario(nome, login, senha, loginUrl),
    );
  }

  async credenciaisApp(to: string, nome: string, perfil: 'MOTORISTA' | 'PASSAGEIRO', login: string, senha: string): Promise<void> {
    await this.send(
      to,
      'Seu acesso ao app TechDriver — login e senha temporária',
      templateCredenciaisApp(nome, perfil, login, senha),
    );
  }

  // Envio real está ligado? (RESEND_API_KEY configurada). O onboarding usa isso
  // pra dizer no Painel Master se o link do painel já saiu por e-mail pro
  // franqueado ou se a Matriz precisa repassar manualmente.
  get emailEnabled(): boolean {
    return !!this.resend;
  }

  // Boas-vindas ao franqueado logo após o cadastro da franquia pela Matriz —
  // entrega o endereço do painel + credenciais e orienta o próximo passo
  // (configurar a operação e depois solicitar homologação).
  async franquiaCriada(
    to: string, nomeAdmin: string, nomeFranquia: string,
    login: string, senha: string, painelUrl: string,
  ): Promise<void> {
    await this.send(
      to,
      `Sua franquia ${nomeFranquia} foi criada — acesse seu painel TechDriver`,
      templateFranquiaCriada(nomeAdmin, nomeFranquia, login, senha, painelUrl),
    );
  }

  // "Testar Conexão" de E-mail Corporativo (Plataforma & Integrações) — diferente de
  // send() (que nunca lança, só loga em dev), aqui o admin precisa de um resultado
  // explícito de sucesso/erro real, igual ao "Asaas respondeu 401" do gateway.
  async enviarTeste(to: string): Promise<{ sent: boolean; from: string; error?: string }> {
    const from = await this.resolveFrom();
    if (!this.resend) {
      return { sent: false, from, error: 'RESEND_API_KEY não está configurada no ambiente — e-mails ficam desativados independentemente do remetente configurado aqui.' };
    }
    try {
      const { error } = await this.resend.emails.send({
        from,
        to,
        subject: 'Teste de configuração de e-mail — TechDriver',
        html: templateTesteConfiguracao(from),
      });
      if (error) return { sent: false, from, error: JSON.stringify(error) };
      return { sent: true, from };
    } catch (err) {
      return { sent: false, from, error: String(err) };
    }
  }
}
