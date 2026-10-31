import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

export enum SiteLeadTipo {
  /** Formulário "Fale conosco" (Início, Soluções, Sistema, Funcionalidades, Contato, White-Label, Motorista). */
  CONTATO = 'CONTATO',
  /** Formulário "Quero ser franqueado" da página Franquias. */
  FRANQUIA = 'FRANQUIA',
}

export enum SiteLeadStatus {
  NOVO = 'NOVO',
  EM_CONTATO = 'EM_CONTATO',
  CONVERTIDO = 'CONVERTIDO',
  ARQUIVADO = 'ARQUIVADO',
}

// Contatos recebidos pelos formulários do site institucional. Antes deste
// módulo os dois formulários só simulavam o envio (setTimeout) e o contato se
// perdia. Visitante anônimo, sem conta: não há user_id nem tenant — o lead é
// da Matriz, que decide o destino (ex.: virar franquia). Exclusão a pedido do
// titular (LGPD art. 18, VI) é o DELETE do Painel.
@Entity('site_leads')
@Index('IDX_site_leads_status_created', ['status', 'createdAt'])
export class SiteLead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  tipo: SiteLeadTipo;

  @Column({ type: 'varchar', length: 150 })
  nome: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  telefone: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  cidade: string | null;

  @Column({ type: 'varchar', length: 2, nullable: true })
  estado: string | null;

  /** Interesse escolhido no formulário (ex.: "Quero abrir uma Franquia"). */
  @Column({ type: 'varchar', length: 120, nullable: true })
  interesse: string | null;

  @Column({ name: 'cidade_interesse', type: 'varchar', length: 120, nullable: true })
  cidadeInteresse: string | null;

  @Column({ name: 'estado_interesse', type: 'varchar', length: 2, nullable: true })
  estadoInteresse: string | null;

  @Column({ type: 'text', nullable: true })
  mensagem: string | null;

  /** Demais campos do formulário (CEP, endereço, capital, experiência…). */
  @Column({ type: 'jsonb', nullable: true })
  dados: Record<string, string> | null;

  /** Página do site onde o formulário foi enviado (ex.: "/franquias"). */
  @Column({ type: 'varchar', length: 60, nullable: true })
  pagina: string | null;

  @Column({ type: 'varchar', length: 20, default: SiteLeadStatus.NOVO })
  status: SiteLeadStatus;

  @Column({ type: 'boolean', default: false })
  lido: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
