import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';

@Entity('settings')
export class Setting {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  // NULL = configuração global da plataforma (usada por MASTER_ADMIN/SUPER_ADMIN, que não
  // pertencem a nenhum tenant). Uma franquia com tenantId próprio pode sobrepor uma chave
  // global com seu próprio valor — ver SettingsService.findAll().
  @Column({ name: 'tenant_id', nullable: true })
  tenantId: string | null;

  @Column()
  key: string;

  @Column({ type: 'text', nullable: true })
  value: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
