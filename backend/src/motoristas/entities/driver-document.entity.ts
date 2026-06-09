import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum DriverDocumentType {
  CNH = 'CNH',
  RG = 'RG',
  CPF = 'CPF',
  CRLV = 'CRLV',
  COMPROVANTE_RESIDENCIA = 'COMPROVANTE_RESIDENCIA',
}

export enum DriverDocumentStatus {
  PENDENTE = 'PENDENTE',
  APROVADO = 'APROVADO',
  REJEITADO = 'REJEITADO',
}

@Entity('driver_documents')
export class DriverDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'driver_id' })
  driverId: string;

  @Column({ name: 'document_type', type: 'enum', enum: DriverDocumentType })
  documentType: DriverDocumentType;

  @Column({ name: 'file_url' })
  fileUrl: string;

  @Column({ type: 'enum', enum: DriverDocumentStatus, default: DriverDocumentStatus.PENDENTE })
  status: DriverDocumentStatus;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
