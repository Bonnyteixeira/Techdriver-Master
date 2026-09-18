import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Tipos realmente aceitos pelo upload (backend/src/common/validators/
// safe-file-base64.validator.ts — magic bytes, não string configurável).
// A configuração pode RESTRINGIR quais desses um tenant aceita, nunca
// ampliar pra além do que o validador real permite.
export const JURIDICO_UPLOAD_TIPOS_SUPORTADOS = ['PDF', 'JPG', 'PNG'] as const;
export const JURIDICO_UPLOAD_TAMANHO_MAXIMO_MB_ABSOLUTO = 10; // mesmo teto do validador real

@Entity('juridico_configuracoes')
export class JuridicoConfiguracao {
  @PrimaryGeneratedColumn('uuid') id: string;
  @Column({ name: 'tenant_id', unique: true }) tenantId: string;

  @Column({ name: 'alerta_90_dias', default: true }) alerta90Dias: boolean;
  @Column({ name: 'alerta_60_dias', default: true }) alerta60Dias: boolean;
  @Column({ name: 'alerta_30_dias', default: true }) alerta30Dias: boolean;
  @Column({ name: 'alerta_15_dias', default: true }) alerta15Dias: boolean;
  @Column({ name: 'alerta_7_dias', default: true }) alerta7Dias: boolean;

  @Column({ name: 'upload_tamanho_maximo_mb', type: 'int', default: 10 }) uploadTamanhoMaximoMb: number;
  @Column({ name: 'upload_tipos_permitidos', default: 'PDF, JPG, PNG' }) uploadTiposPermitidos: string;
  @Column({ name: 'retencao_arquivos_dias', type: 'int', default: 1825 }) retencaoArquivosDias: number;

  @CreateDateColumn({ name: 'created_at' }) createdAt: Date;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt: Date;
}
