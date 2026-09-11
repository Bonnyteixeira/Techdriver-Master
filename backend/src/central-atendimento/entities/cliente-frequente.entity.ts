import {
  Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, DeleteDateColumn, Index, Unique,
} from 'typeorm';

// Cadastro de passageiros recorrentes que a Central atende — o mesmo público do
// `Passageiro` avulso (sem conta no app). Tenant-scoped, dedupe por telefone
// dentro do tenant (auditoria A-C2). PII: tratado como base sujeita à LGPD
// (soft delete + trilha de auditoria em toda mutação).
@Entity('clientes_frequentes')
@Index(['tenantId'])
@Unique('uq_cliente_frequente_tenant_telefone', ['tenantId', 'telefone'])
export class ClienteFrequente {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  tenantId: string;

  @Column()
  nome: string;

  // Sempre armazenado só com dígitos (normalizado no service) — a constraint de
  // unicidade por tenant depende disso.
  @Column()
  telefone: string;

  @Column({ nullable: true })
  whatsapp: string | null;

  @Column({ name: 'endereco_principal' })
  enderecoPrincipal: string;

  @Column({ name: 'endereco_secundario', nullable: true })
  enderecoSecundario: string | null;

  @Column({ type: 'text', nullable: true })
  observacoes: string | null;

  // Passageiro real vinculado (avulso ou com conta) — preenchido quando a
  // Central cria/reaproveita o passageiro no primeiro atendimento.
  @Column({ name: 'passageiro_id', type: 'uuid', nullable: true })
  passageiroId: string | null;

  @Column({ default: true })
  ativo: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt: Date | null;
}
