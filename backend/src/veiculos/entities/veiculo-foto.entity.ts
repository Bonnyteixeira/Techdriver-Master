import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

/**
 * Foto adicional do veículo — uma por posição. As posições (e portanto a
 * quantidade) vêm da configuração da plataforma em `fotos-posicoes.config.ts`;
 * a posição principal não fica aqui, é `veiculos.foto_url`. O arquivo fica no
 * StorageService e é servido por rota autenticada
 * (GET /veiculos/:id/fotos/:fotoId/arquivo), nunca embutido na listagem.
 */
@Entity('veiculo_fotos')
@Index('UQ_veiculo_fotos_veiculo_tipo', ['veiculoId', 'tipo'], { unique: true })
export class VeiculoFoto {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column({ name: 'veiculo_id', type: 'uuid' })
  veiculoId: string;

  // Código da posição (ex.: TRASEIRA) — validado contra a configuração no service.
  @Column({ type: 'varchar', length: 20 })
  tipo: string;

  @Column({ type: 'varchar', length: 200 })
  nome: string;

  @Column({ type: 'varchar', length: 20 })
  mime: string;

  @Column({ type: 'int' })
  tamanho: number;

  // URL interna do storage (data URL no provider local, https no s3) — nunca
  // sai numa resposta: a imagem é servida pela rota do arquivo.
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

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
