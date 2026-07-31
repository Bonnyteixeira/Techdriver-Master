import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm';
import { encryptedColumn } from '../../common/crypto/encrypted-column.transformer';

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

  // P7 (hardening): criptografado em repouso — esta tabela genérica key/value
  // guarda credenciais reais (WHATSAPP_API_KEY, AI_API_KEY,
  // PAYMENT_GATEWAY_API_KEY_*, GOOGLE_MAPS_API_KEY) junto de valores não
  // sensíveis; mais simples e mais seguro cifrar tudo do que manter uma lista
  // de "quais chaves são sensíveis" que precisaria ser atualizada a cada
  // integração nova.
  @Column({ type: 'text', nullable: true, transformer: encryptedColumn })
  value: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
