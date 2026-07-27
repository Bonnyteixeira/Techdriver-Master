import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

// Licenças, Autorizações, Assinaturas, Documentos Jurídicos, Procurações e Termos &
// Políticas — 6 sub-telas homogêneas o bastante (arquivo + vigência + poucos campos
// próprios) pra compartilhar uma única entidade genérica em vez de 6 módulos NestJS
// quase idênticos. Campos específicos de cada tipo vivem em `metadata` (jsonb).
// "Contratos" continua em backend/src/contracts — não migrado pra cá (já tinha
// entidade própria bem mais rica antes desta leva).
export enum TipoJuridicoDocumento {
  LICENCA = 'LICENCA',
  AUTORIZACAO = 'AUTORIZACAO',
  ASSINATURA = 'ASSINATURA',
  DOCUMENTO = 'DOCUMENTO',
  PROCURACAO = 'PROCURACAO',
  TERMO = 'TERMO',
}

@Entity('juridico_documentos')
export class JuridicoDocumento {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id' })
  tenantId: string;

  @Column({ type: 'enum', enum: TipoJuridicoDocumento })
  tipo: TipoJuridicoDocumento;

  @Column()
  titulo: string;

  // Só usado por ASSINATURA (AGUARDANDO/ASSINADO/RECUSADO/CANCELADO).
  @Column({ nullable: true })
  status: string | null;

  // Só usado por TERMO — versão vigente do tipo (RN: só uma ativa por tipo/tenant).
  @Column({ default: true })
  ativo: boolean;

  @Column({ name: 'arquivo_base64', type: 'text', nullable: true })
  arquivoBase64: string | null;

  @Column({ name: 'arquivo_nome', nullable: true })
  arquivoNome: string | null;

  // Campos específicos de cada `tipo` (orgaoEmissor, outorgante, assinanteEmail,
  // versao, etc.) — ver frontend/src/services/juridico-documentos.service.ts para o shape exato por tipo.
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, unknown> | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
