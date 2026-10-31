import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

export type TipoBrandAsset = 'LOGO' | 'ICONE' | 'SPLASH';
export const TIPOS_BRAND_ASSET: TipoBrandAsset[] = ['LOGO', 'ICONE', 'SPLASH'];

/**
 * Imagem enviada pela Minha Marca (White Label): logo, ícone do app ou splash.
 * O arquivo fica no StorageService; o tenant passa a apontar para a rota
 * pública `/api/v1/public/brand-assets/:id` (caminho curto, aceito pela regra
 * de URL segura do branding), nunca para um data URL gigante no payload público.
 */
@Entity('brand_assets')
@Index('IDX_brand_assets_tenant', ['tenantId', 'createdAt'])
export class BrandAsset {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ type: 'varchar', length: 10 })
  tipo: TipoBrandAsset;

  @Column({ type: 'varchar', length: 200 })
  nome: string;

  @Column({ type: 'varchar', length: 20 })
  mime: string;

  @Column({ type: 'int' })
  tamanho: number;

  // URL interna do storage (data URL no provider local, https no s3) — nunca
  // sai numa resposta: a imagem é servida pela rota pública por id.
  @Column({ type: 'text', select: false })
  url: string;

  // null no provider local (o arquivo está embutido na própria url); chave do objeto no s3.
  @Column({ name: 'storage_key', type: 'text', nullable: true })
  storageKey: string | null;

  @Column({ type: 'varchar', length: 10 })
  provider: string;

  @Column({ name: 'enviado_por', type: 'uuid', nullable: true })
  enviadoPor: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
