import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';

export enum AccountingDocumentStatus { PENDENTE = 'PENDENTE', ENVIADO = 'ENVIADO', PROCESSADO = 'PROCESSADO' }

// Documentos fiscais/contábeis (notas, guias, impostos, folha etc). `arquivo` guarda
// um data URL base64 — mesmo padrão de ImageUploadArea/foto de HrEmployee, já que
// não existe object storage real (S3 ou equivalente) em lugar nenhum do backend
// hoje. `franquiaNome` é o único campo denormalizado do módulo (de propósito): é
// resolvido no cliente a partir do RedeVisaoContext no momento do upload (Toda a
// Rede vs uma franquia específica), não há lookup melhor a fazer server-side pra
// esse rótulo específico sem reconstruir a mesma lógica de escopo do frontend.
@Entity('accounting_documents')
export class AccountingDocument {
  @PrimaryGeneratedColumn('uuid') id: string;

  @Column({ name: 'tenant_id', type: 'uuid', nullable: true }) tenantId: string | null;

  @Column() nome: string;
  @Column() categoria: string;
  @Column({ type: 'text' }) arquivo: string;
  @Column({ name: 'tipo_arquivo' }) tipoArquivo: string;
  @Column({ name: 'tamanho_bytes', type: 'bigint' }) tamanhoBytes: number;
  @Column() autor: string;
  @Column({ name: 'franquia_nome' }) franquiaNome: string;
  @Column({ type: 'enum', enum: AccountingDocumentStatus, default: AccountingDocumentStatus.ENVIADO }) status: AccountingDocumentStatus;

  @CreateDateColumn({ name: 'created_at' }) criadoEm: Date;
}
