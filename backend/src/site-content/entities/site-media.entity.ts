import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn } from 'typeorm';
import { StorageProviderName } from '../../storage/storage-provider.interface';

// Biblioteca de Mídia do site institucional. O arquivo em si vai para o
// StorageService (provider ativo: local = data URL nesta linha; s3 = objeto
// externo). O site nunca recebe a data URL dentro do JSON de conteúdo — as
// seções guardam só `/api/v1/public/site-media/<id>`, servido por
// SiteContentPublicController com cache longo (o id é imutável: trocar a
// imagem = novo upload = novo id).
@Entity('site_media')
export class SiteMedia {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  nome: string;

  @Column({ type: 'varchar', length: 50 })
  mime: string;

  @Column({ type: 'int' })
  tamanho: number;

  /** local: data URL completa; s3: URL do objeto. Nunca exposta na listagem. */
  @Column({ type: 'text', select: false })
  url: string;

  @Column({ name: 'storage_key', type: 'text', nullable: true })
  storageKey: string | null;

  @Column({ type: 'varchar', length: 10 })
  provider: StorageProviderName;

  @Column({ name: 'enviado_por', type: 'varchar', length: 200, nullable: true })
  enviadoPor: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
