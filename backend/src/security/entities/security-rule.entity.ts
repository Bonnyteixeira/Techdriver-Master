import { Entity, Column, PrimaryGeneratedColumn } from 'typeorm';

// Regras de Segurança (uma linha por tenant) — módulo Segurança/Risco.
@Entity('security_rules')
export class SecurityRule {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', unique: true }) tenantId: string;
  @Column({ name: 'exigir_selfie_motorista', default: true }) exigirSelfieMotorista: boolean;
  @Column({ name: 'exigir_selfie_passageiro', default: false }) exigirSelfiePassageiro: boolean;
  @Column({ name: 'pin_embarque', default: true }) pinEmbarque: boolean;
  @Column({ name: 'pin_desembarque', default: false }) pinDesembarque: boolean;
  @Column({ name: 'codigo_seguranca', default: false }) codigoSeguranca: boolean;
  @Column({ name: 'limite_corridas_noturnas', default: false }) limiteCorridasNoturnas: boolean;
  @Column({ name: 'monitoramento_automatico', default: true }) monitoramentoAutomatico: boolean;
  @Column({ name: 'alerta_area_risco', default: true }) alertaAreaRisco: boolean;
  @Column({ name: 'bloqueio_automatico_fraude', default: false }) bloqueioAutomaticoFraude: boolean;

  // Central SOS (app motorista) — número/WhatsApp exibidos no card "Falar com
  // a Central" e limite de contatos de emergência que o motorista pode
  // cadastrar (BR-SOS: "máximo configurável pelo Painel Master").
  @Column({ name: 'sos_telefone_central', nullable: true }) sosTelefoneCentral: string | null;
  @Column({ name: 'sos_whatsapp_central', nullable: true }) sosWhatsappCentral: string | null;
  @Column({ name: 'sos_max_contatos_emergencia', default: 5 }) sosMaxContatosEmergencia: number;
}
