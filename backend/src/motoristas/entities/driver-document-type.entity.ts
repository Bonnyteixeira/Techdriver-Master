import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Catálogo de tipos de documento exigidos de motoristas (Tela "Documentos
// Obrigatórios") — configurável por tenant (cada franquia decide o que exige).
@Entity('driver_document_types')
export class DriverDocumentType {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column()
  nome: string;

  @Column({ nullable: true })
  descricao: string;

  @Column({ name: 'tipo_arquivo', default: 'PDF, JPG, PNG' })
  tipoArquivo: string;

  @Column({ name: 'quantidade_arquivos', default: 1 })
  quantidadeArquivos: number;

  @Column({ name: 'tamanho_maximo_mb', default: 5 })
  tamanhoMaximoMb: number;

  @Column({ default: 0 })
  ordem: number;

  @Column({ default: true })
  obrigatorio: boolean;

  @Column({ name: 'exigir_frente_verso', default: false })
  exigirFrenteVerso: boolean;

  @Column({ name: 'permitir_reenvio', default: true })
  permitirReenvio: boolean;

  @Column({ name: 'exigir_aprovacao_manual', default: true })
  exigirAprovacaoManual: boolean;

  @Column({ name: 'controlar_vencimento', default: false })
  controlarVencimento: boolean;

  @Column({ default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
