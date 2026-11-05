import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

export enum DriverDocumentStatus {
  PENDENTE = 'PENDENTE',
  APROVADO = 'APROVADO',
  REPROVADO = 'REPROVADO',
}

// Documento enviado por (ou em nome de) um motorista para análise — arquivo
// guardado inline em base64, mesmo padrão de JuridicoDocumento (sem storage
// de objeto/S3 configurado no projeto ainda). Reaproveita a tabela física
// `driver_documents` (existia desde a migration inicial com um shape fixo por
// enum — CNH/RG/CPF/CRLV/COMPROVANTE_RESIDENCIA — nunca consumido por nenhum
// service; migration 1700000034000 remodela pra referenciar o catálogo
// dinâmico de DriverDocumentType em vez de um enum fixo).
@Entity('driver_documents')
export class DriverDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ name: 'motorista_id' })
  motoristaId: string;

  @Column({ name: 'tipo_documento_id' })
  tipoDocumentoId: string;

  @Column({ name: 'arquivo_base64', type: 'text', nullable: true })
  arquivoBase64: string | null;

  @Column({ name: 'arquivo_nome', nullable: true })
  arquivoNome: string | null;

  @Column({ type: 'enum', enum: DriverDocumentStatus, default: DriverDocumentStatus.PENDENTE })
  status: DriverDocumentStatus;

  @Column({ name: 'motivo_reprovacao', nullable: true })
  motivoReprovacao: string | null;

  // Central de Documentação (app mobile, tela Informações do Veículo) —
  // preenchida pelo motorista no envio quando o tipo exige controle de
  // vencimento (DriverDocumentType.controlarVencimento).
  @Column({ type: 'date', nullable: true })
  validade: Date | null;

  // RN-071: menor marco de aviso de vencimento já enviado (30, 7, 1 ou 0 =
  // vencido). Evita repetir o mesmo aviso; migration 1700000274000.
  @Column({ name: 'aviso_vencimento_dias', type: 'smallint', nullable: true })
  avisoVencimentoDias: number | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
